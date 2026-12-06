-- ============================================================
-- Catalogo precalcolato: le ricerche leggono poche tabelle compatte.
--
-- Il database online (piano gratuito, ~0,4 GB di RAM) tiene gran parte
-- della memoria su disco (swap). Ogni apertura del catalogo rileggeva
-- tutti i prodotti (37 MB, descrizioni in 4 lingue comprese) e tutte
-- le varianti (30 MB) solo per ricavarne nome, prezzo "da", marca e
-- filtri: dopo qualche minuto senza visite servivano 6-19 s, a volte
-- oltre il limite (errore 57014, "Catalogo non disponibile").
--
-- Cosa cambia:
--   1) cinque tabelle compatte, copie derivate (la fonte resta
--      products / product_variants / product_images / product_fitments:
--      nessun dato viene cancellato o modificato):
--        catalogo_prodotti  una riga per prodotto pubblicato
--        catalogo_varianti  varianti attive (servono ai filtri per misura)
--        catalogo_filtri    valori dei campi filtrabili, per prodotto
--        catalogo_testi     testo della ricerca libera, per lingua
--        catalogo_veicoli   prodotti pubblicati per veicolo e categoria
--   2) aggiornamento automatico: i trigger annotano soltanto cosa è
--      cambiato (le scritture restano veloci, anche negli import a
--      blocchi); ogni minuto pg_cron ricalcola i prodotti annotati e
--      riscrive solo le righe davvero cambiate. Un prodotto tolto dalla
--      pubblicazione o cancellato sparisce subito dal catalogo. Ogni
--      notte un ricalcolo completo fa da rete di sicurezza (se non è
--      cambiato nulla non scrive niente).
--   3) catalog_base, catalog_priced, catalog_facets, catalog_stats e
--      vehicle_* leggono le tabelle compatte: stessa firma, stessi
--      risultati; catalog_search non cambia. Il cambio CHF/EUR resta
--      calcolato a ogni richiesta.
-- Nulla è leggibile dal browser: RLS attiva e nessun permesso per
-- anon/authenticated; le funzioni che scrivono sono security definer
-- e non sono eseguibili da anon/authenticated.
-- ============================================================

-- ---------- tabelle compatte ----------

create table public.catalogo_prodotti (
  id            uuid primary key references public.products (id) on delete cascade,
  category_id   uuid not null,
  badge         text,
  brand         text not null,
  availability  text not null,
  price_visible boolean not null,
  price         numeric,
  currency      text not null,
  vmin          numeric,           -- prezzo più basso delle varianti attive
  nvar          int not null,      -- numero di varianti attive
  has_img       boolean not null,
  attributes    jsonb not null,    -- attributi del prodotto (filtri senza varianti)
  lname_it      text not null,     -- nome in minuscolo, per lingua
  lname_de      text not null,
  lname_fr      text not null,
  lname_en      text not null
);

create table public.catalogo_varianti (
  id          uuid primary key,
  product_id  uuid not null references public.catalogo_prodotti (id) on delete cascade,
  price       numeric,
  attributes  jsonb not null
);
create index catalogo_varianti_prodotto_idx on public.catalogo_varianti (product_id);

create table public.catalogo_filtri (
  product_id  uuid not null references public.catalogo_prodotti (id) on delete cascade,
  key         text not null,
  val         text not null,
  label_it    text,
  label_de    text,
  label_fr    text,
  label_en    text,
  primary key (product_id, key, val)
);
create index catalogo_filtri_valore_idx on public.catalogo_filtri (key, val);

create table public.catalogo_testi (
  product_id  uuid primary key references public.catalogo_prodotti (id) on delete cascade,
  comune      text not null,       -- nome, marca, codici, attributi, varianti
  it          text not null,       -- nome tradotto e descrizione breve
  de          text not null,
  fr          text not null,
  en          text not null
);

create table public.catalogo_veicoli (
  vehicle_id  bigint not null references public.vehicles (id) on delete cascade,
  category_id uuid not null,
  prodotti    int not null,        -- prodotti pubblicati compatibili
  primary key (vehicle_id, category_id)
);

-- cosa ricalcolare al prossimo giro (lo scrivono i trigger)
create table public.catalogo_coda (product_id uuid primary key);
create table public.catalogo_coda_veicoli (vehicle_id bigint primary key);

create table public.catalogo_stato (
  id              boolean primary key default true check (id),
  chiavi          text[] not null default '{}',  -- campi filtrabili presenti in catalogo_filtri
  da_ricostruire  boolean not null default false,
  ricostruito_il  timestamptz
);
insert into public.catalogo_stato default values;

do $$
declare t text;
begin
  foreach t in array array['catalogo_prodotti', 'catalogo_varianti', 'catalogo_filtri', 'catalogo_testi',
                           'catalogo_veicoli', 'catalogo_coda', 'catalogo_coda_veicoli', 'catalogo_stato'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
-- le API del sito (service role) leggono soltanto
grant select on public.catalogo_prodotti, public.catalogo_varianti, public.catalogo_filtri,
                public.catalogo_testi, public.catalogo_veicoli, public.catalogo_stato to service_role;

-- ---------- calcolo ----------

-- Campi filtrabili in almeno una categoria (attiva o no).
create or replace function public.catalogo_chiavi_filtrabili()
returns text[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct fld ->> 'key' order by fld ->> 'key'), '{}')
  from public.categories c, jsonb_array_elements(c.spec_fields) fld
  where coalesce((fld ->> 'filterable')::boolean, false) and fld ->> 'key' is not null;
$$;

-- Ricalcola le righe compatte di questi prodotti: toglie quelli non più
-- pubblicati, riscrive solo le righe cambiate. Stesse formule delle
-- vecchie catalog_base / catalog_priced / catalog_facets.
create or replace function public.catalogo_aggiorna_prodotti(p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  k text[] := coalesce((select s.chiavi from public.catalogo_stato s), '{}');
begin
  if p_ids is null or cardinality(p_ids) = 0 then return; end if;

  -- non più pubblicati: via (varianti, filtri e testi seguono con on delete cascade)
  delete from public.catalogo_prodotti c
  where c.id = any (p_ids)
    and not exists (select 1 from public.products p where p.id = c.id and p.status = 'published');

  insert into public.catalogo_prodotti as c
    (id, category_id, badge, brand, availability, price_visible, price, currency, vmin, nvar, has_img,
     attributes, lname_it, lname_de, lname_fr, lname_en)
  select p.id, p.category_id, p.badge, p.brand, p.availability::text, p.price_visible, p.price, p.currency,
         v.vmin, v.n::int,
         exists (select 1 from public.product_images i where i.product_id = p.id),
         p.attributes,
         lower(coalesce(nullif(p.translations -> 'it' ->> 'name', ''), p.name)),
         lower(coalesce(nullif(p.translations -> 'de' ->> 'name', ''), p.name)),
         lower(coalesce(nullif(p.translations -> 'fr' ->> 'name', ''), p.name)),
         lower(coalesce(nullif(p.translations -> 'en' ->> 'name', ''), p.name))
  from public.products p
  cross join lateral (
    select min(x.price) as vmin, count(*) as n
    from public.product_variants x where x.product_id = p.id and x.active
  ) v
  where p.id = any (p_ids) and p.status = 'published'
  on conflict (id) do update set
    category_id = excluded.category_id, badge = excluded.badge, brand = excluded.brand,
    availability = excluded.availability, price_visible = excluded.price_visible, price = excluded.price,
    currency = excluded.currency, vmin = excluded.vmin, nvar = excluded.nvar, has_img = excluded.has_img,
    attributes = excluded.attributes, lname_it = excluded.lname_it, lname_de = excluded.lname_de,
    lname_fr = excluded.lname_fr, lname_en = excluded.lname_en
  where (c.category_id, c.badge, c.brand, c.availability, c.price_visible, c.price, c.currency, c.vmin, c.nvar,
         c.has_img, c.attributes, c.lname_it, c.lname_de, c.lname_fr, c.lname_en)
        is distinct from
        (excluded.category_id, excluded.badge, excluded.brand, excluded.availability, excluded.price_visible,
         excluded.price, excluded.currency, excluded.vmin, excluded.nvar, excluded.has_img, excluded.attributes,
         excluded.lname_it, excluded.lname_de, excluded.lname_fr, excluded.lname_en);

  with nuove as (
    select x.id, x.product_id, x.price, x.attributes
    from public.product_variants x
    join public.catalogo_prodotti c on c.id = x.product_id
    where x.product_id = any (p_ids) and x.active
  ),
  via as (
    delete from public.catalogo_varianti v
    where v.product_id = any (p_ids) and not exists (select 1 from nuove n where n.id = v.id)
  )
  insert into public.catalogo_varianti as v (id, product_id, price, attributes)
  select id, product_id, price, attributes from nuove
  on conflict (id) do update set
    product_id = excluded.product_id, price = excluded.price, attributes = excluded.attributes
  where (v.product_id, v.price, v.attributes) is distinct from (excluded.product_id, excluded.price, excluded.attributes);

  -- ricerca libera: una parola (senza spazi) è nel testo completo se e
  -- solo se è nella parte comune o nella parte della lingua
  insert into public.catalogo_testi as t (product_id, comune, it, de, fr, en)
  select p.id,
         translate(lower(concat_ws(' ', p.name, p.brand, p.sku, p.attributes::text, vt.s)), '×', 'x'),
         translate(lower(concat_ws(' ', p.translations -> 'it' ->> 'name',
           coalesce(nullif(p.translations -> 'it' ->> 'short_description', ''), p.short_description))), '×', 'x'),
         translate(lower(concat_ws(' ', p.translations -> 'de' ->> 'name',
           coalesce(nullif(p.translations -> 'de' ->> 'short_description', ''), p.short_description))), '×', 'x'),
         translate(lower(concat_ws(' ', p.translations -> 'fr' ->> 'name',
           coalesce(nullif(p.translations -> 'fr' ->> 'short_description', ''), p.short_description))), '×', 'x'),
         translate(lower(concat_ws(' ', p.translations -> 'en' ->> 'name',
           coalesce(nullif(p.translations -> 'en' ->> 'short_description', ''), p.short_description))), '×', 'x')
  from public.products p
  join public.catalogo_prodotti c on c.id = p.id
  cross join lateral (
    select string_agg(concat_ws(' ', x.sku, x.label, x.attributes::text), ' ') as s
    from public.product_variants x where x.product_id = p.id and x.active
  ) vt
  where p.id = any (p_ids)
  on conflict (product_id) do update set
    comune = excluded.comune, it = excluded.it, de = excluded.de, fr = excluded.fr, en = excluded.en
  where (t.comune, t.it, t.de, t.fr, t.en) is distinct from (excluded.comune, excluded.it, excluded.de, excluded.fr, excluded.en);

  -- filtri: valori di prodotto e varianti attive, divisi come in
  -- catalog_facets, un valore per prodotto con l'etichetta per lingua
  with raw as (
    select p.id as pid, a.key, a.value #>> '{}' as val,
           p.translations -> 'it' -> 'attributes' ->> a.key as t_it,
           p.translations -> 'de' -> 'attributes' ->> a.key as t_de,
           p.translations -> 'fr' -> 'attributes' ->> a.key as t_fr,
           p.translations -> 'en' -> 'attributes' ->> a.key as t_en
    from public.products p
    join public.catalogo_prodotti c on c.id = p.id
    cross join lateral jsonb_each(p.attributes) a
    where p.id = any (p_ids) and a.key = any (k)
    union all
    select x.product_id, a.key, a.value #>> '{}',
           x.translations -> 'it' -> 'attributes' ->> a.key,
           x.translations -> 'de' -> 'attributes' ->> a.key,
           x.translations -> 'fr' -> 'attributes' ->> a.key,
           x.translations -> 'en' -> 'attributes' ->> a.key
    from public.product_variants x
    join public.catalogo_prodotti c on c.id = x.product_id
    cross join lateral jsonb_each(x.attributes) a
    where x.product_id = any (p_ids) and x.active and a.key = any (k)
  ),
  vals0 as (
    select distinct r.pid, r.key, r.val, l.lang,
           coalesce(case l.lang when 'it' then r.t_it when 'de' then r.t_de when 'fr' then r.t_fr else r.t_en end,
                    r.val) as label
    from raw r cross join (values ('it'), ('de'), ('fr'), ('en')) as l (lang)
  ),
  vals as (
    select v0.pid, v0.key, v0.lang, s.val, coalesce(s.lab, s.val) as label
    from vals0 v0
    cross join lateral unnest(
      case when v0.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale') then string_to_array(v0.val, ', ') else array[v0.val] end,
      case when v0.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale') then string_to_array(v0.label, ', ') else array[v0.label] end
    ) as s (val, lab)
  ),
  per_lingua as (
    select pid, key, val, lang, min(label) as label
    from vals where coalesce(val, '') <> '' group by pid, key, val, lang
  ),
  nuovi as (
    select pid, key, val,
           min(label) filter (where lang = 'it') as label_it, min(label) filter (where lang = 'de') as label_de,
           min(label) filter (where lang = 'fr') as label_fr, min(label) filter (where lang = 'en') as label_en
    from per_lingua group by pid, key, val
  ),
  via as (
    delete from public.catalogo_filtri f
    where f.product_id = any (p_ids)
      and not exists (select 1 from nuovi n where n.pid = f.product_id and n.key = f.key and n.val = f.val)
  )
  insert into public.catalogo_filtri as f (product_id, key, val, label_it, label_de, label_fr, label_en)
  select pid, key, val, label_it, label_de, label_fr, label_en from nuovi
  on conflict (product_id, key, val) do update set
    label_it = excluded.label_it, label_de = excluded.label_de,
    label_fr = excluded.label_fr, label_en = excluded.label_en
  where (f.label_it, f.label_de, f.label_fr, f.label_en)
        is distinct from (excluded.label_it, excluded.label_de, excluded.label_fr, excluded.label_en);
end;
$$;

-- Ricalcola i prodotti pubblicati compatibili con questi veicoli.
create or replace function public.catalogo_aggiorna_veicoli(p_ids bigint[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ids is null or cardinality(p_ids) = 0 then return; end if;
  with nuovi as (
    select f.vehicle_id, p.category_id, count(distinct f.product_id)::int as prodotti
    from public.product_fitments f
    join public.products p on p.id = f.product_id and p.status = 'published'
    where f.vehicle_id = any (p_ids)
    group by f.vehicle_id, p.category_id
  ),
  via as (
    delete from public.catalogo_veicoli e
    where e.vehicle_id = any (p_ids)
      and not exists (select 1 from nuovi n where n.vehicle_id = e.vehicle_id and n.category_id = e.category_id)
  )
  insert into public.catalogo_veicoli as e (vehicle_id, category_id, prodotti)
  select vehicle_id, category_id, prodotti from nuovi
  on conflict (vehicle_id, category_id) do update set prodotti = excluded.prodotti
  where e.prodotti is distinct from excluded.prodotti;
end;
$$;

-- Ricalcolo completo (ogni notte, e quando cambiano i campi filtrabili).
-- Riscrive solo ciò che è cambiato: chi visita il sito intanto vede i dati di prima.
create or replace function public.catalogo_ricostruisci()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('catalogo_precalcolato'));
  delete from public.catalogo_coda;
  delete from public.catalogo_coda_veicoli;
  update public.catalogo_stato set chiavi = public.catalogo_chiavi_filtrabili(), da_ricostruire = false;
  perform public.catalogo_aggiorna_prodotti(array(
    select p.id from public.products p where p.status = 'published'
    union select c.id from public.catalogo_prodotti c));
  perform public.catalogo_aggiorna_veicoli(array(
    select f.vehicle_id from public.product_fitments f
    union select e.vehicle_id from public.catalogo_veicoli e));
  update public.catalogo_stato set ricostruito_il = now();
end;
$$;

-- Ogni minuto: ricalcola ciò che i trigger hanno annotato.
create or replace function public.catalogo_elabora_coda()
returns void language plpgsql security definer set search_path = '' as $$
declare
  ids  uuid[];
  veic bigint[];
begin
  if (select s.da_ricostruire from public.catalogo_stato s) then
    perform public.catalogo_ricostruisci();
    return;
  end if;
  perform pg_advisory_xact_lock(hashtext('catalogo_precalcolato'));
  with d as (delete from public.catalogo_coda returning product_id)
  select array_agg(product_id) into ids from d;
  perform public.catalogo_aggiorna_prodotti(ids);
  with d as (delete from public.catalogo_coda_veicoli returning vehicle_id)
  select array_agg(vehicle_id) into veic from d;
  perform public.catalogo_aggiorna_veicoli(veic);
end;
$$;

-- ---------- trigger: annotano soltanto (scritture veloci) ----------

create or replace function public.catalogo_trg_prodotti()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.catalogo_coda (product_id) select distinct n.id from nuove n on conflict do nothing;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    insert into public.catalogo_coda (product_id) select distinct o.id from vecchie o on conflict do nothing;
  end if;
  if tg_op = 'UPDATE' then
    -- tolto dalla pubblicazione: sparisce subito dal catalogo
    delete from public.catalogo_prodotti c
    where c.id in (select n.id from nuove n where n.status <> 'published');
    -- pubblicazione o categoria cambiate: anche i conteggi per veicolo
    insert into public.catalogo_coda_veicoli (vehicle_id)
    select distinct f.vehicle_id from public.product_fitments f
    where f.product_id in (select n.id from nuove n join vecchie o on o.id = n.id
                           where n.status is distinct from o.status or n.category_id is distinct from o.category_id)
    on conflict do nothing;
  end if;
  return null;
end;
$$;

create or replace function public.catalogo_trg_varianti()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.catalogo_coda (product_id) select distinct n.product_id from nuove n on conflict do nothing;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    insert into public.catalogo_coda (product_id) select distinct o.product_id from vecchie o on conflict do nothing;
  end if;
  return null;
end;
$$;

create or replace function public.catalogo_trg_immagini()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.catalogo_coda (product_id) select distinct n.product_id from nuove n on conflict do nothing;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    insert into public.catalogo_coda (product_id) select distinct o.product_id from vecchie o on conflict do nothing;
  end if;
  return null;
end;
$$;

create or replace function public.catalogo_trg_compatibilita()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.catalogo_coda_veicoli (vehicle_id) select distinct n.vehicle_id from nuove n on conflict do nothing;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    insert into public.catalogo_coda_veicoli (vehicle_id) select distinct o.vehicle_id from vecchie o on conflict do nothing;
  end if;
  return null;
end;
$$;

-- campi filtrabili cambiati: ricalcolo completo al prossimo minuto
create or replace function public.catalogo_trg_categorie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.catalogo_chiavi_filtrabili() is distinct from (select s.chiavi from public.catalogo_stato s) then
    update public.catalogo_stato set da_ricostruire = true;
  end if;
  return null;
end;
$$;

-- un trigger per evento: le tabelle di transizione valgono per un solo evento
create trigger catalogo_ins after insert on public.products
  referencing new table as nuove for each statement execute function public.catalogo_trg_prodotti();
create trigger catalogo_upd after update on public.products
  referencing old table as vecchie new table as nuove for each statement execute function public.catalogo_trg_prodotti();
create trigger catalogo_del after delete on public.products
  referencing old table as vecchie for each statement execute function public.catalogo_trg_prodotti();

create trigger catalogo_ins after insert on public.product_variants
  referencing new table as nuove for each statement execute function public.catalogo_trg_varianti();
create trigger catalogo_upd after update on public.product_variants
  referencing old table as vecchie new table as nuove for each statement execute function public.catalogo_trg_varianti();
create trigger catalogo_del after delete on public.product_variants
  referencing old table as vecchie for each statement execute function public.catalogo_trg_varianti();

create trigger catalogo_ins after insert on public.product_images
  referencing new table as nuove for each statement execute function public.catalogo_trg_immagini();
create trigger catalogo_upd after update on public.product_images
  referencing old table as vecchie new table as nuove for each statement execute function public.catalogo_trg_immagini();
create trigger catalogo_del after delete on public.product_images
  referencing old table as vecchie for each statement execute function public.catalogo_trg_immagini();

create trigger catalogo_ins after insert on public.product_fitments
  referencing new table as nuove for each statement execute function public.catalogo_trg_compatibilita();
create trigger catalogo_upd after update on public.product_fitments
  referencing old table as vecchie new table as nuove for each statement execute function public.catalogo_trg_compatibilita();
create trigger catalogo_del after delete on public.product_fitments
  referencing old table as vecchie for each statement execute function public.catalogo_trg_compatibilita();

create trigger catalogo_campi after insert or update or delete on public.categories
  for each statement execute function public.catalogo_trg_categorie();

revoke execute on function
  public.catalogo_chiavi_filtrabili(),
  public.catalogo_aggiorna_prodotti(uuid[]),
  public.catalogo_aggiorna_veicoli(bigint[]),
  public.catalogo_ricostruisci(),
  public.catalogo_elabora_coda(),
  public.catalogo_trg_prodotti(),
  public.catalogo_trg_varianti(),
  public.catalogo_trg_immagini(),
  public.catalogo_trg_compatibilita(),
  public.catalogo_trg_categorie()
from public, anon, authenticated, service_role;

-- ---------- lettura: stesse funzioni, tabelle compatte ----------
-- rows 10000: il catalogo ha ~10 000 prodotti; con la stima di serie
-- (1000) Postgres sceglie cicli di ricerche ripetute invece di una lettura.

create or replace function public.catalog_base(
  p_lang text, p_category text, p_q text,
  p_make text, p_model text, p_vehicle bigint, p_sale boolean)
returns table (id uuid, category_slug text, parent_slug text, top_sort int, sub_sort int)
language sql stable rows 10000 set search_path = '' as $$
  with words as (
    select array(select w from unnest(regexp_split_to_array(translate(lower(trim(coalesce(p_q, ''))), '×', 'x'), '\s+')) w
                 where w <> '') as w
  ),
  fit as (
    select distinct f.product_id
    from public.product_fitments f
    where (p_vehicle is not null or p_make is not null)
      and f.vehicle_id in (
        select v.id from public.vehicles v
        where (p_vehicle is not null and v.id = p_vehicle)
           or (p_vehicle is null and v.make_slug = p_make and (p_model is null or v.model_slug = p_model)))
  ),
  found as (
    select t.product_id
    from public.catalogo_testi t, words
    where cardinality(words.w) > 0
      and not exists (
        select 1 from unnest(words.w) w
        where strpos(t.comune, w) = 0
          and strpos(case p_lang when 'de' then t.de when 'fr' then t.fr when 'en' then t.en else t.it end, w) = 0)
  )
  select p.id, c.slug, pc.slug,
         coalesce(pc.sort_order, c.sort_order), case when pc.id is null then 0 else c.sort_order end
  from public.catalogo_prodotti p
  join public.categories c on c.id = p.category_id and c.active
  left join public.categories pc on pc.id = c.parent_id
  cross join words
  where (pc.id is null or pc.active)
    and (p_category is null or c.slug = p_category or pc.slug = p_category)
    and (not coalesce(p_sale, false) or p.badge in ('sale', 'clearance'))
    and ((p_vehicle is null and p_make is null) or p.id in (select product_id from fit))
    and (cardinality(words.w) = 0 or p.id in (select product_id from found));
$$;

create or replace function public.catalog_priced(
  p_lang text, p_category text, p_q text, p_make text, p_model text, p_vehicle bigint, p_sale boolean,
  p_currency text, p_rate numeric, p_attrs jsonb)
returns table (id uuid, lname text, badge text, top_sort int, sub_sort int, has_img boolean,
               dprice numeric, brand text, availability text)
language sql stable rows 10000 set search_path = '' as $$
  with b as (
    select bb.*, p.price_visible, p.price, p.currency, p.attributes, p.badge, p.brand, p.availability,
           p.vmin, p.nvar, p.has_img,
           case p_lang when 'de' then p.lname_de when 'fr' then p.lname_fr when 'en' then p.lname_en
                       else p.lname_it end as lname
    from public.catalog_base(p_lang, p_category, p_q, p_make, p_model, p_vehicle, p_sale) bb
    join public.catalogo_prodotti p on p.id = bb.id
  ),
  nofilter as (select coalesce(p_attrs, '{}'::jsonb) = '{}'::jsonb as yes),
  -- campi del filtro con almeno un valore, preparati una volta sola: il
  -- controllo per variante più sotto è quello di public.attrs_match
  -- (stesse condizioni), senza rileggere il filtro a ogni variante
  filtro as materialized (
    select f.key, array(select pg_catalog.jsonb_array_elements_text(f.value)) as vals
    from pg_catalog.jsonb_each(coalesce(p_attrs, '{}'::jsonb)) f
    where pg_catalog.jsonb_typeof(f.value) = 'array' and pg_catalog.jsonb_array_length(f.value) > 0
  ),
  -- scrematura esatta: un prodotto con una variante che soddisfa il
  -- filtro ha in catalogo_filtri almeno un valore per ogni campo. Vale
  -- se tutti i campi sono filtrabili e nessun valore cercato è vuoto.
  scrematura as (
    select exists (select 1 from filtro)
           and not exists (select 1 from filtro x, public.catalogo_stato s
                           where not (x.key = any (s.chiavi)) or '' = any (x.vals)) as yes
  ),
  candidati as (
    select f.product_id
    from public.catalogo_filtri f join filtro x on x.key = f.key and f.val = any (x.vals)
    where (select yes from scrematura)
    group by f.product_id
    having count(distinct f.key) = (select count(*) from filtro)
  ),
  -- con filtri sugli attributi: prezzo "da" delle sole varianti che li soddisfano
  vp as (
    select v.product_id, min(v.price) as vmin, count(*) as nmatch
    from public.catalogo_varianti v
    join b on b.id = v.product_id
    where not (select yes from nofilter)
      and (not (select yes from scrematura) or v.product_id in (select product_id from candidati))
      and not exists (
        select 1 from filtro x
        where not (case when x.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale')
                        then string_to_array(coalesce(v.attributes ->> x.key, b.attributes ->> x.key, ''), ', ') && x.vals
                        else coalesce(v.attributes ->> x.key, b.attributes ->> x.key, '') = any (x.vals) end))
    group by v.product_id
  ),
  r as (
    select b.*, case when b.price_visible
                     then coalesce(case when (select yes from nofilter) then b.vmin else vp.vmin end, b.price)
                end as raw
    from b
    left join vp on vp.product_id = b.id
    where (select yes from nofilter)
       or vp.nmatch > 0
       or (b.nvar = 0
           and (not (select yes from scrematura) or b.id in (select product_id from candidati))
           and not exists (
             select 1 from filtro x
             where not (case when x.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale')
                             then string_to_array(coalesce(b.attributes ->> x.key, ''), ', ') && x.vals
                             else coalesce(b.attributes ->> x.key, '') = any (x.vals) end)))
  )
  select r.id, r.lname, r.badge, r.top_sort, r.sub_sort, r.has_img,
         case
           when r.raw is null then null
           when r.currency = p_currency or p_rate is null or p_rate <= 0 then r.raw
           when r.currency = 'EUR' and p_currency = 'CHF' then round(r.raw * p_rate * 20) / 20
           when r.currency = 'CHF' and p_currency = 'EUR' then round(r.raw / p_rate, 2)
           else r.raw
         end,
         r.brand, r.availability
  from r;
$$;

create or replace function public.catalog_facets(
  p_lang     text    default 'it',
  p_category text    default null,
  p_q        text    default null,
  p_make     text    default null,
  p_model    text    default null,
  p_vehicle  bigint  default null,
  p_sale     boolean default false,
  p_currency text    default 'CHF',
  p_rate     numeric default null)
returns jsonb language sql stable set search_path = '' set statement_timeout = '20s' as $$
  with allcat as materialized (
    select * from public.catalog_base(p_lang, null, p_q, p_make, p_model, p_vehicle, p_sale)
  ),
  b as materialized (
    select a.id from allcat a
    where p_category is null or a.category_slug = p_category or a.parent_slug = p_category
  ),
  sel as (select id, parent_id from public.categories where slug = p_category),
  keys as (
    select distinct fld ->> 'key' as key
    from public.categories c, jsonb_array_elements(c.spec_fields) fld
    where c.active and coalesce((fld ->> 'filterable')::boolean, false)
      and (p_category is null
           or c.id in (select id from sel) or c.id in (select parent_id from sel)
           or c.parent_id in (select id from sel))
  ),
  attr as (
    select f.key, f.val,
           min(case p_lang when 'de' then f.label_de when 'fr' then f.label_fr when 'en' then f.label_en
                           else f.label_it end) as label,
           count(*) as n
    from public.catalogo_filtri f
    join b on b.id = f.product_id
    where f.key = any (array(select key from keys))
    group by f.key, f.val
  ),
  cats as (
    select slug, sum(n) as n from (
      select category_slug as slug, count(*) as n from allcat group by 1
      union all
      select parent_slug, count(*) from allcat where parent_slug is not null group by 1
    ) x group by slug
  ),
  prods as materialized (select p.brand, p.availability, p.badge from b join public.catalogo_prodotti p on p.id = b.id)
  select jsonb_build_object(
    'total', (select count(*) from b),
    'categories', (select coalesce(jsonb_object_agg(slug, n), '{}'::jsonb) from cats),
    'brands', (select coalesce(jsonb_agg(jsonb_build_object('value', brand, 'count', n) order by brand), '[]'::jsonb)
               from (select brand, count(*) as n from prods where brand <> '' group by brand) x),
    'availability', (select coalesce(jsonb_object_agg(av, n), '{}'::jsonb)
                     from (select availability as av, count(*) as n from prods group by 1) x),
    'attributes', (select coalesce(jsonb_object_agg(key, list), '{}'::jsonb)
                   from (select key, jsonb_agg(jsonb_build_object('value', val, 'label', label, 'count', n)) as list
                         from attr group by key) y),
    'sale', (select count(*) from prods where badge in ('sale', 'clearance')),
    'price_max', (select max(dprice) from public.catalog_priced(p_lang, p_category, p_q, p_make, p_model, p_vehicle,
                                                                p_sale, p_currency, p_rate, '{}'::jsonb)));
$$;

-- Numeri della hero: i prodotti di catalog_base senza filtri, cioè i
-- pubblicati nelle categorie visibili (categoria attiva, madre attiva).
create or replace function public.catalog_stats()
returns jsonb language sql stable set search_path = '' set statement_timeout = '20s' as $$
  with b as materialized (
    select p.id, p.nvar, p.category_id
    from public.catalogo_prodotti p
    join public.categories c on c.id = p.category_id and c.active
    left join public.categories pc on pc.id = c.parent_id
    where pc.id is null or pc.active
  )
  select jsonb_build_object(
    'products', (select count(*) from b),
    'variants', (select coalesce(sum(nvar), 0) from b),
    'vehicles', (select count(distinct e.vehicle_id) from public.catalogo_veicoli e
                 where e.category_id in (select category_id from b)));
$$;

create or replace function public.vehicle_makes()
returns table (slug text, name text, models bigint)
language sql stable set search_path = '' as $$
  with ok as (select distinct e.vehicle_id from public.catalogo_veicoli e)
  select v.make_slug, min(v.make), count(distinct v.model_slug)
  from public.vehicles v join ok on ok.vehicle_id = v.id
  group by v.make_slug
  order by min(v.make);
$$;

create or replace function public.vehicle_models(p_make text)
returns table (slug text, name text, year_from smallint, year_to smallint, engines bigint)
language sql stable set search_path = '' as $$
  select v.model_slug, min(v.model), min(v.year_from), max(v.year_to), count(*)
  from public.vehicles v
  where v.make_slug = p_make
    and exists (select 1 from public.catalogo_veicoli e where e.vehicle_id = v.id)
  group by v.model_slug
  order by min(v.model);
$$;

create or replace function public.vehicle_engines(p_make text, p_model text)
returns table (id bigint, make text, model text, engine text, type_code text, years text,
               year_from smallint, year_to smallint, power_kw smallint, power_hp smallint, ccm int,
               body text, drive text, fuel text, engine_codes text, products bigint)
language sql stable set search_path = '' as $$
  select v.id, v.make, v.model, v.engine, v.type_code, v.years, v.year_from, v.year_to,
         v.power_kw, v.power_hp, v.ccm, v.body, v.drive, v.fuel, v.engine_codes, n.products
  from public.vehicles v
  join lateral (
    select sum(e.prodotti)::bigint as products from public.catalogo_veicoli e where e.vehicle_id = v.id
  ) n on n.products > 0
  where v.make_slug = p_make and v.model_slug = p_model
  order by v.engine, v.year_from nulls last, v.power_kw nulls last, v.body;
$$;

-- ---------- primo calcolo e compiti programmati ----------

-- online, a memoria fredda, il primo calcolo legge tutto il catalogo
set statement_timeout = '10min';
select public.catalogo_ricostruisci();
reset statement_timeout;

select cron.schedule('catalogo-coda', '* * * * *', 'select public.catalogo_elabora_coda()');
select cron.schedule('ricostruisci-catalogo', '40 2 * * *', 'select public.catalogo_ricostruisci()');
