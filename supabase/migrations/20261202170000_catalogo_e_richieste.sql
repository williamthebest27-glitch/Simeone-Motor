-- ============================================================
-- SIMEONE Motor — catalogo prodotti e richieste d'acquisto
--
-- Nessun carrello, nessun pagamento: il cliente consulta il
-- catalogo e invia una richiesta, che l'officina gestisce dal
-- pannello /admin.
--
-- Sicurezza:
--   * RLS attiva su tutte le tabelle.
--   * Il ruolo anon non ha NESSUN accesso diretto: il sito
--     pubblico legge e scrive solo attraverso le funzioni server
--     in /api, che usano la service role e selezionano colonne
--     esplicite (il prezzo d'acquisto non esce mai).
--   * Gli amministratori sono gli utenti presenti e attivi in
--     admin_users; ogni policy passa da public.is_admin().
-- ============================================================

-- ---------- Tipi ----------
create type public.product_status as enum ('draft', 'published', 'archived');
create type public.availability   as enum ('in_stock', 'on_order', 'unavailable');
create type public.request_status as enum ('new', 'in_progress', 'quote_sent', 'awaiting_reply', 'closed', 'cancelled');
create type public.admin_role     as enum ('owner', 'staff');

-- ---------- Funzioni di servizio ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================
-- UTENTI AMMINISTRATIVI
-- ============================================================
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text not null default '' check (char_length(full_name) <= 120),
  role       public.admin_role not null default 'staff',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger admin_users_updated_at before update on public.admin_users
  for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid()) and a.active
  );
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid()) and a.active and a.role = 'owner'
  );
$$;

-- Deve restare sempre almeno un titolare attivo.
create or replace function public.ensure_owner_exists()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.admin_users
    where role = 'owner' and active
  ) then
    raise exception 'Deve restare almeno un titolare attivo' using errcode = 'P0001', hint = 'last_owner';
  end if;
  return null;
end;
$$;
create constraint trigger admin_users_keep_owner
  after update or delete on public.admin_users
  deferrable initially deferred
  for each row execute function public.ensure_owner_exists();

-- ============================================================
-- CATEGORIE
-- ============================================================
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.categories (id) on delete restrict,
  name        text not null check (char_length(name) between 1 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  description text not null default '' check (char_length(description) <= 2000),
  image_path  text,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  -- Campi tecnici della categoria: [{key,label,unit,type,scope,filterable}]
  --   scope "product" = un valore per prodotto, "variant" = un valore per variante
  spec_fields jsonb not null default '[]'::jsonb check (jsonb_typeof(spec_fields) = 'array'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index categories_parent_idx on public.categories (parent_id);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

-- Due livelli: categoria principale e sottocategoria.
create or replace function public.categories_check_depth()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.parent_id is not null then
    if exists (select 1 from public.categories where id = new.parent_id and parent_id is not null) then
      raise exception 'Una sottocategoria non può contenere altre sottocategorie' using errcode = 'P0001', hint = 'depth';
    end if;
    if exists (select 1 from public.categories where parent_id = new.id) then
      raise exception 'Questa categoria ha già delle sottocategorie: non può diventare a sua volta una sottocategoria' using errcode = 'P0001', hint = 'depth';
    end if;
  end if;
  return new;
end;
$$;
create trigger categories_depth before insert or update of parent_id on public.categories
  for each row execute function public.categories_check_depth();

-- ============================================================
-- PRODOTTI
-- ============================================================
create table public.products (
  id                uuid primary key default gen_random_uuid(),
  category_id       uuid not null references public.categories (id) on delete restrict,
  name              text not null check (char_length(name) between 1 and 200),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 160),
  sku               text unique check (sku is null or char_length(sku) between 1 and 80),
  brand             text not null default '' check (char_length(brand) <= 80),
  short_description text not null default '' check (char_length(short_description) <= 500),
  description       text not null default '' check (char_length(description) <= 20000),
  price             numeric(12, 2) check (price is null or price >= 0),
  currency          text not null default 'CHF' check (currency in ('CHF', 'EUR')),
  price_visible     boolean not null default true,
  availability      public.availability not null default 'on_order',
  quantity          integer check (quantity is null or quantity >= 0),
  -- valori dei campi tecnici di categoria con scope "product"
  attributes        jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  -- caratteristiche aggiuntive libere: [{label,value}]
  specs             jsonb not null default '[]'::jsonb check (jsonb_typeof(specs) = 'array'),
  badge             text check (badge in ('new', 'sale', 'clearance')),
  seo_title         text not null default '' check (char_length(seo_title) <= 120),
  seo_description   text not null default '' check (char_length(seo_description) <= 320),
  status            public.product_status not null default 'draft',
  published_at      timestamptz,
  -- chiave stabile per i reimport dai listini fornitore
  import_key        text unique,
  source            jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid references auth.users (id) on delete set null,
  updated_by        uuid references auth.users (id) on delete set null
);
create index products_category_idx on public.products (category_id);
create index products_status_idx   on public.products (status);
create index products_updated_idx  on public.products (updated_at desc);

create or replace function public.products_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;
create trigger products_before_write before insert or update on public.products
  for each row execute function public.products_before_write();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_variants (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  sku          text not null unique check (char_length(sku) between 1 and 80),
  label        text not null default '' check (char_length(label) <= 200),
  attributes   jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  price        numeric(12, 2) check (price is null or price >= 0),
  -- prezzo d'acquisto: visibile solo nel pannello
  cost_price   numeric(12, 2) check (cost_price is null or cost_price >= 0),
  availability public.availability not null default 'on_order',
  quantity     integer check (quantity is null or quantity >= 0),
  active       boolean not null default true,
  sort_order   integer not null default 0,
  supplier_ref text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id, sort_order);
create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  storage_path text not null unique,
  alt          text not null default '' check (char_length(alt) <= 200),
  sort_order   integer not null default 0,
  is_primary   boolean not null default false,
  width        integer,
  height       integer,
  size_bytes   integer,
  mime_type    text,
  created_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);
create unique index product_images_one_primary on public.product_images (product_id) where is_primary;

-- ============================================================
-- RICHIESTE D'ACQUISTO
-- ============================================================
create sequence public.request_number_seq;

create table public.requests (
  id                 uuid primary key default gen_random_uuid(),
  number             text not null unique,
  customer_name      text not null check (char_length(customer_name) between 2 and 120),
  email              text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone              text check (phone is null or char_length(phone) <= 40),
  message            text not null default '' check (char_length(message) <= 5000),
  status             public.request_status not null default 'new',
  privacy_consent_at timestamptz not null,
  source_url         text check (source_url is null or char_length(source_url) <= 500),
  ip_hash            text,
  user_agent         text check (user_agent is null or char_length(user_agent) <= 400),
  closed_at          timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index requests_status_idx  on public.requests (status);
create index requests_created_idx on public.requests (created_at desc);
create index requests_email_idx   on public.requests (lower(email));

create or replace function public.requests_before_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.number := 'R-' || to_char(now() at time zone 'Europe/Zurich', 'YYYY') || '-'
             || lpad(nextval('public.request_number_seq')::text, 5, '0');
  return new;
end;
$$;
create trigger requests_before_insert before insert on public.requests
  for each row execute function public.requests_before_insert();
create trigger requests_updated_at before update on public.requests
  for each row execute function public.set_updated_at();

create or replace function public.requests_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- dati del cliente e numero non si modificano dal pannello
  if new.number <> old.number or new.created_at <> old.created_at then
    raise exception 'Numero e data della richiesta non sono modificabili' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status then
    if new.status in ('closed', 'cancelled') then
      new.closed_at := now();
    else
      new.closed_at := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger requests_before_update before update on public.requests
  for each row execute function public.requests_before_update();

create table public.request_items (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.requests (id) on delete cascade,
  product_id    uuid references public.products (id) on delete set null,
  variant_id    uuid references public.product_variants (id) on delete set null,
  -- fotografia del prodotto al momento della richiesta
  product_name  text not null,
  sku           text,
  variant_label text,
  unit_price    numeric(12, 2),
  currency      text,
  price_visible boolean,
  quantity      integer not null check (quantity between 1 and 99),
  created_at    timestamptz not null default now()
);
create index request_items_request_idx on public.request_items (request_id);
create index request_items_product_idx on public.request_items (product_id);

create table public.request_notes (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  author_id  uuid references auth.users (id) on delete set null default auth.uid(),
  body       text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index request_notes_request_idx on public.request_notes (request_id, created_at);

create table public.request_events (
  id         bigint generated always as identity primary key,
  request_id uuid not null references public.requests (id) on delete cascade,
  type       text not null check (type in (
               'created', 'status_changed', 'note_added', 'note_deleted',
               'notification_sent', 'confirmation_sent', 'email_sent',
               'email_failed', 'mailto_opened')),
  actor_id   uuid references auth.users (id) on delete set null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index request_events_request_idx on public.request_events (request_id, created_at);

-- limite invii dal modulo pubblico (IP salvato solo come hash)
create table public.request_rate_limits (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index request_rate_limits_idx on public.request_rate_limits (ip_hash, created_at);

-- ============================================================
-- ATTIVITÀ RECENTI (dashboard)
-- ============================================================
create table public.activity_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid references auth.users (id) on delete set null,
  entity     text not null check (entity in ('product', 'category', 'request', 'user')),
  entity_id  uuid,
  action     text not null,
  summary    text not null default '',
  created_at timestamptz not null default now()
);
create index activity_log_created_idx on public.activity_log (created_at desc);

create or replace function public.log_product_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_action text;
  v_summary text;
begin
  if tg_op = 'INSERT' then
    v_action := 'created';
    v_summary := 'Prodotto creato: ' || new.name;
  elsif tg_op = 'DELETE' then
    insert into public.activity_log (actor_id, entity, entity_id, action, summary)
    values (auth.uid(), 'product', old.id, 'deleted', 'Prodotto eliminato: ' || old.name);
    return old;
  elsif new.status is distinct from old.status then
    v_action := new.status::text;
    v_summary := case new.status
      when 'published' then 'Prodotto pubblicato: '
      when 'archived'  then 'Prodotto archiviato: '
      else 'Prodotto riportato in bozza: ' end || new.name;
  else
    v_action := 'updated';
    v_summary := 'Prodotto modificato: ' || new.name;
  end if;
  insert into public.activity_log (actor_id, entity, entity_id, action, summary)
  values (auth.uid(), 'product', new.id, v_action, v_summary);
  return new;
end;
$$;
create trigger products_activity after insert or update or delete on public.products
  for each row execute function public.log_product_activity();

create or replace function public.log_category_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.activity_log (actor_id, entity, entity_id, action, summary)
    values (auth.uid(), 'category', old.id, 'deleted', 'Categoria eliminata: ' || old.name);
    return old;
  end if;
  insert into public.activity_log (actor_id, entity, entity_id, action, summary)
  values (auth.uid(), 'category', new.id,
          case when tg_op = 'INSERT' then 'created' else 'updated' end,
          case when tg_op = 'INSERT' then 'Categoria creata: ' else 'Categoria modificata: ' end || new.name);
  return new;
end;
$$;
create trigger categories_activity after insert or update or delete on public.categories
  for each row execute function public.log_category_activity();

create or replace function public.request_status_label(s public.request_status)
returns text language sql immutable set search_path = '' as $$
  select case s
    when 'new'            then 'Nuova'
    when 'in_progress'    then 'In lavorazione'
    when 'quote_sent'     then 'Preventivo inviato'
    when 'awaiting_reply' then 'In attesa di risposta'
    when 'closed'         then 'Conclusa'
    when 'cancelled'      then 'Annullata'
  end;
$$;

create or replace function public.log_request_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.request_events (request_id, type, data)
    values (new.id, 'created', jsonb_build_object('status', new.status));
    insert into public.activity_log (actor_id, entity, entity_id, action, summary)
    values (null, 'request', new.id, 'created', 'Nuova richiesta ' || new.number || ' da ' || new.customer_name);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.request_events (request_id, type, actor_id, data)
    values (new.id, 'status_changed', auth.uid(), jsonb_build_object('from', old.status, 'to', new.status));
    insert into public.activity_log (actor_id, entity, entity_id, action, summary)
    values (auth.uid(), 'request', new.id, 'status_changed',
            'Richiesta ' || new.number || ': ' || public.request_status_label(old.status)
            || ' → ' || public.request_status_label(new.status));
  elsif tg_op = 'DELETE' then
    insert into public.activity_log (actor_id, entity, entity_id, action, summary)
    values (auth.uid(), 'request', old.id, 'deleted', 'Richiesta eliminata: ' || old.number);
    return old;
  end if;
  return new;
end;
$$;
create trigger requests_activity after insert or update or delete on public.requests
  for each row execute function public.log_request_activity();

create or replace function public.log_note_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.request_events (request_id, type, actor_id, data)
    values (new.request_id, 'note_added', auth.uid(), jsonb_build_object('note_id', new.id));
    return new;
  end if;
  insert into public.request_events (request_id, type, actor_id, data)
  values (old.request_id, 'note_deleted', auth.uid(), jsonb_build_object('note_id', old.id));
  return old;
end;
$$;
create trigger request_notes_event after insert or delete on public.request_notes
  for each row execute function public.log_note_event();

-- ============================================================
-- VISTE PER IL PANNELLO (security_invoker: valgono le RLS)
-- ============================================================
create view public.product_overview with (security_invoker = true) as
select
  p.id, p.name, p.slug, p.sku, p.brand, p.status, p.availability, p.badge,
  p.currency, p.price, p.price_visible, p.quantity, p.category_id,
  c.name as category_name, c.slug as category_slug,
  p.created_at, p.updated_at, p.published_at,
  img.storage_path as image_path,
  coalesce(v.variant_count, 0) as variant_count,
  v.price_min, v.price_max,
  coalesce(v.price_min, p.price) as display_price,
  lower(p.name || ' ' || coalesce(p.sku, '') || ' ' || p.brand || ' ' || coalesce(v.skus, '')) as search_text
from public.products p
join public.categories c on c.id = p.category_id
left join lateral (
  select i.storage_path from public.product_images i
  where i.product_id = p.id
  order by i.is_primary desc, i.sort_order, i.created_at
  limit 1
) img on true
left join lateral (
  select count(*)::int as variant_count, min(pv.price) as price_min, max(pv.price) as price_max,
         string_agg(pv.sku, ' ') as skus
  from public.product_variants pv
  where pv.product_id = p.id and pv.active
) v on true;

create view public.request_overview with (security_invoker = true) as
select
  r.id, r.number, r.customer_name, r.email, r.phone, r.status, r.created_at, r.updated_at, r.closed_at,
  coalesce(i.items_count, 0) as items_count,
  coalesce(i.total_quantity, 0) as total_quantity,
  coalesce(i.items_summary, '') as items_summary,
  lower(r.number || ' ' || r.customer_name || ' ' || r.email || ' ' || coalesce(r.phone, '') || ' ' || coalesce(i.items_summary, '')) as search_text
from public.requests r
left join lateral (
  select count(*)::int as items_count, sum(ri.quantity)::int as total_quantity,
         string_agg(ri.product_name || coalesce(' (' || ri.variant_label || ')', '') || ' ×' || ri.quantity, ' · ' order by ri.created_at) as items_summary
  from public.request_items ri where ri.request_id = r.id
) i on true;

-- ============================================================
-- FUNZIONI RPC
-- ============================================================

-- Statistiche della dashboard (invoker: un non-admin vede zeri)
create or replace function public.dashboard_stats()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'products_total',       (select count(*) from public.products),
    'products_published',   (select count(*) from public.products where status = 'published'),
    'products_draft',       (select count(*) from public.products where status = 'draft'),
    'products_archived',    (select count(*) from public.products where status = 'archived'),
    'products_unavailable', (select count(*) from public.products where availability = 'unavailable' and status <> 'archived'),
    'requests_total',       (select count(*) from public.requests),
    'requests_new',         (select count(*) from public.requests where status = 'new'),
    'requests_open',        (select count(*) from public.requests where status in ('in_progress', 'quote_sent', 'awaiting_reply')),
    'requests_closed',      (select count(*) from public.requests where status = 'closed'),
    'requests_cancelled',   (select count(*) from public.requests where status = 'cancelled'),
    'requests_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'count', d.n) order by d.day), '[]'::jsonb)
      from (
        select g.day::date as day,
               (select count(*) from public.requests r
                 where (r.created_at at time zone 'Europe/Zurich')::date = g.day::date) as n
        from generate_series((now() at time zone 'Europe/Zurich')::date - 29,
                             (now() at time zone 'Europe/Zurich')::date, interval '1 day') as g(day)
      ) d
    )
  );
$$;

-- Creazione atomica di una richiesta dal sito pubblico.
-- Eseguibile SOLO dalla service role (funzione /api/richieste):
-- prodotti e prezzi vengono riletti dal database, mai presi dal browser.
create or replace function public.create_request(
  p_customer_name text,
  p_email         text,
  p_phone         text,
  p_message       text,
  p_items         jsonb,
  p_source_url    text,
  p_ip_hash       text,
  p_user_agent    text
)
returns table (id uuid, number text)
language plpgsql security definer set search_path = '' as $$
declare
  v_req  public.requests;
  v_item jsonb;
  v_prod public.products;
  v_var  public.product_variants;
  v_qty  integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'items_invalid' using errcode = '22023';
  end if;

  insert into public.requests (customer_name, email, phone, message, privacy_consent_at, source_url, ip_hash, user_agent)
  values (btrim(p_customer_name), lower(btrim(p_email)), nullif(btrim(coalesce(p_phone, '')), ''),
          coalesce(btrim(p_message), ''), now(), p_source_url, p_ip_hash, left(p_user_agent, 400))
  returning * into v_req;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty not between 1 and 99 then
      raise exception 'quantity_invalid' using errcode = '22023';
    end if;

    select p.* into v_prod
    from public.products p
    join public.categories c on c.id = p.category_id
    left join public.categories cp on cp.id = c.parent_id
    where p.id = (v_item ->> 'product_id')::uuid
      and p.status = 'published' and c.active and coalesce(cp.active, true);
    if not found then
      raise exception 'product_not_available' using errcode = '22023';
    end if;

    v_var := null;
    if nullif(v_item ->> 'variant_id', '') is not null then
      select * into v_var from public.product_variants pv
      where pv.id = (v_item ->> 'variant_id')::uuid and pv.product_id = v_prod.id and pv.active;
      if not found then
        raise exception 'variant_not_available' using errcode = '22023';
      end if;
    end if;

    insert into public.request_items (request_id, product_id, variant_id, product_name, sku, variant_label,
                                      unit_price, currency, price_visible, quantity)
    values (v_req.id, v_prod.id, v_var.id, v_prod.name, coalesce(v_var.sku, v_prod.sku), v_var.label,
            coalesce(v_var.price, v_prod.price), v_prod.currency, v_prod.price_visible, v_qty);
  end loop;

  return query select v_req.id, v_req.number;
end;
$$;

-- Limite invii per IP (hash): true = invio consentito.
create or replace function public.check_rate_limit(p_ip_hash text, p_max integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  delete from public.request_rate_limits where created_at < now() - interval '1 day';
  select count(*) into v_count from public.request_rate_limits
  where ip_hash = p_ip_hash and created_at > now() - make_interval(secs => p_window_seconds);
  if v_count >= p_max then
    return false;
  end if;
  insert into public.request_rate_limits (ip_hash) values (p_ip_hash);
  return true;
end;
$$;

-- ============================================================
-- PERMESSI E ROW LEVEL SECURITY
-- ============================================================
alter table public.admin_users         enable row level security;
alter table public.categories          enable row level security;
alter table public.products            enable row level security;
alter table public.product_variants    enable row level security;
alter table public.product_images      enable row level security;
alter table public.requests            enable row level security;
alter table public.request_items       enable row level security;
alter table public.request_notes       enable row level security;
alter table public.request_events      enable row level security;
alter table public.request_rate_limits enable row level security;
alter table public.activity_log        enable row level security;

-- Il ruolo anonimo non tocca nulla direttamente.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon, public;

-- Le versioni recenti di Supabase non concedono più in automatico
-- SELECT/INSERT/UPDATE/DELETE sulle tabelle nuove: permessi espliciti,
-- poi le RLS decidono riga per riga.
grant usage on schema public to authenticated, service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select, insert, update, delete on public.categories, public.products,
  public.product_variants, public.product_images to authenticated;
grant select, update, delete on public.admin_users to authenticated;
grant select, delete         on public.requests to authenticated;
grant select                 on public.request_items to authenticated;
grant select, insert, delete on public.request_notes to authenticated;
grant select, insert         on public.request_events to authenticated;
grant select                 on public.activity_log to authenticated;
grant select on public.product_overview, public.request_overview to authenticated;
grant usage on sequence public.request_events_id_seq to authenticated;
revoke all on table public.request_rate_limits from authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_admin()         to authenticated;
grant execute on function public.is_owner()         to authenticated;
grant execute on function public.dashboard_stats()  to authenticated;
revoke execute on function public.create_request(text, text, text, text, jsonb, text, text, text) from authenticated;
revoke execute on function public.check_rate_limit(text, integer, integer) from authenticated;
grant execute on function public.create_request(text, text, text, text, jsonb, text, text, text) to service_role;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- admin_users: lettura per gli admin, scrittura solo dal titolare
create policy "admin legge utenti" on public.admin_users
  for select to authenticated using (public.is_admin());
create policy "titolare aggiorna utenti" on public.admin_users
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "titolare elimina utenti" on public.admin_users
  for delete to authenticated using (public.is_owner() and user_id <> (select auth.uid()));

-- catalogo: gestione completa per gli admin
create policy "admin gestisce categorie" on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin gestisce prodotti" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin gestisce varianti" on public.product_variants
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin gestisce immagini" on public.product_images
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- richieste: create solo dal server; gli admin leggono e aggiornano lo stato
create policy "admin legge richieste" on public.requests
  for select to authenticated using (public.is_admin());
create policy "admin aggiorna richieste" on public.requests
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "titolare elimina richieste" on public.requests
  for delete to authenticated using (public.is_owner());

-- dati del cliente: dal pannello si modifica solo lo stato
grant update (status) on public.requests to authenticated;

create policy "admin legge righe richiesta" on public.request_items
  for select to authenticated using (public.is_admin());

create policy "admin legge note" on public.request_notes
  for select to authenticated using (public.is_admin());
create policy "admin scrive note" on public.request_notes
  for insert to authenticated with check (public.is_admin() and author_id = (select auth.uid()));
create policy "autore elimina la propria nota" on public.request_notes
  for delete to authenticated using (public.is_admin() and author_id = (select auth.uid()));

create policy "admin legge cronologia" on public.request_events
  for select to authenticated using (public.is_admin());
create policy "admin registra apertura email" on public.request_events
  for insert to authenticated
  with check (public.is_admin() and type = 'mailto_opened' and actor_id = (select auth.uid()));

create policy "admin legge attività" on public.activity_log
  for select to authenticated using (public.is_admin());

-- ============================================================
-- STORAGE: immagini prodotti e categorie (lettura pubblica)
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images',  'product-images',  true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('category-images', 'category-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "admin carica immagini" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('product-images', 'category-images') and public.is_admin());
create policy "admin aggiorna immagini" on storage.objects
  for update to authenticated
  using (bucket_id in ('product-images', 'category-images') and public.is_admin());
create policy "admin elimina immagini" on storage.objects
  for delete to authenticated
  using (bucket_id in ('product-images', 'category-images') and public.is_admin());
create policy "admin elenca immagini" on storage.objects
  for select to authenticated
  using (bucket_id in ('product-images', 'category-images') and public.is_admin());
