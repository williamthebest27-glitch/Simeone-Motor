-- ============================================================
-- Imperial Performance — gestionale: resi e garanzie
--
-- Una PRATICA (tabella returns) per ogni richiesta del cliente:
-- un reso (prodotto non voluto, sbagliato, arrivato rotto) o una
-- garanzia (difetto comparso dopo l'acquisto).
--
--   * Il NUMERO «RMA-2026-0001» lo assegna il database alla
--     creazione, con un lucchetto per anno: niente doppioni.
--   * Prodotti resi: jsonb [{description, code, quantity,
--     defect}], almeno uno, normalizzati dal trigger. Si possono
--     ricopiare dalle righe della fattura collegata.
--   * Garanzia: data d'acquisto + mesi di garanzia; la vista
--     return_overview dice se la richiesta è arrivata entro la
--     scadenza. La data d'acquisto, se manca, è quella della
--     fattura collegata.
--   * Stati: aperta → in verifica → approvata → chiusa, oppure
--     rifiutata (con il motivo). Per chiudere serve l'esito
--     eseguito: rimborso pagato, sostituto o prodotto riparato
--     spedito, buono emesso.
--   * Rimborso: mai più di quanto incassato sulla fattura
--     collegata, sommando gli altri rimborsi della stessa
--     fattura; stessa valuta della fattura.
--   * Storico: ogni passaggio (apertura, stato, esito, rimborso,
--     spedizione) lo scrive un trigger in return_events; gli admin
--     aggiungono note. Lo storico non si modifica.
--
-- Sicurezza: RLS, solo admin attivi; eliminare una pratica è del
-- titolare e non si può se il rimborso è già stato pagato.
-- ============================================================

create table public.returns (
  id                 uuid primary key default gen_random_uuid(),
  -- assegnati dal trigger alla creazione
  number             text not null unique,
  year               integer not null,
  seq                integer not null,
  kind               text not null default 'reso' check (kind in ('reso', 'garanzia')),
  status             text not null default 'aperta' check (status in ('aperta', 'in_verifica', 'approvata', 'rifiutata', 'chiusa')),
  client_id          uuid not null references public.clients (id) on delete restrict,
  invoice_id         uuid references public.invoices (id) on delete set null,
  -- giorno in cui è arrivata la richiesta
  opened_on          date not null,
  reason             text not null default 'difettoso' check (reason in (
                       'difettoso', 'danneggiato_trasporto', 'non_conforme', 'articolo_errato',
                       'non_compatibile', 'ripensamento', 'altro')),
  reason_details     text not null default '' check (char_length(reason_details) <= 2000),
  -- [{description, code, quantity, defect}]
  items              jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  -- garanzia
  purchase_date      date,
  warranty_months    integer check (warranty_months between 0 and 120),
  -- esito
  resolution         text not null default '' check (resolution in ('', 'rimborso', 'sostituzione', 'riparazione', 'buono')),
  resolution_details text not null default '' check (char_length(resolution_details) <= 2000),
  -- esito della verifica o motivo del rifiuto
  decision_notes     text not null default '' check (char_length(decision_notes) <= 2000),
  -- sostituto o prodotto riparato spedito/consegnato al cliente
  shipped_on         date,
  tracking           text not null default '' check (char_length(tracking) <= 120),
  -- rimborso al cliente
  refund_amount      numeric(12, 2) check (refund_amount > 0 and refund_amount <= 1000000),
  refund_currency    text check (refund_currency in ('CHF', 'EUR')),
  refund_method      text check (refund_method in ('bonifico', 'contanti', 'carta', 'twint', 'paypal', 'altro')),
  refunded_on        date,
  notes              text not null default '' check (char_length(notes) <= 5000),
  closed_at          timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by         uuid references auth.users (id) on delete set null,
  unique (year, seq)
);
create index returns_client_idx on public.returns (client_id);
create index returns_invoice_idx on public.returns (invoice_id) where invoice_id is not null;
create index returns_status_idx on public.returns (status, opened_on desc);
create trigger returns_updated_at before update on public.returns
  for each row execute function public.set_updated_at();

-- Prodotti resi puliti e validati (descrizione obbligatoria,
-- quantità intera 1–9999, al massimo 50 righe).
create or replace function public.return_items(p_items jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_el  jsonb;
  v_n   integer := 0;
  v_desc text; v_code text; v_defect text; v_qty numeric;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Prodotti resi non validi' using errcode = 'P0001';
  end if;
  for v_el in select e from jsonb_array_elements(p_items) e loop
    v_n := v_n + 1;
    if jsonb_typeof(v_el) <> 'object' then
      raise exception 'Prodotto % non valido', v_n using errcode = 'P0001';
    end if;
    v_desc := btrim(coalesce(v_el ->> 'description', ''));
    v_code := btrim(coalesce(v_el ->> 'code', ''));
    v_defect := btrim(coalesce(v_el ->> 'defect', ''));
    if v_desc = '' then
      raise exception 'Prodotto %: la descrizione è obbligatoria', v_n using errcode = 'P0001';
    end if;
    if char_length(v_desc) > 300 or char_length(v_code) > 60 or char_length(v_defect) > 1000 then
      raise exception 'Prodotto %: testo troppo lungo', v_n using errcode = 'P0001';
    end if;
    begin
      v_qty := (v_el ->> 'quantity')::numeric;
    exception when others then
      raise exception 'Prodotto %: quantità non valida', v_n using errcode = 'P0001';
    end;
    if v_qty is null or v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 9999 then
      raise exception 'Prodotto %: la quantità è un numero intero da 1 a 9999', v_n using errcode = 'P0001';
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'description', v_desc, 'code', v_code, 'quantity', v_qty::integer, 'defect', v_defect));
  end loop;
  if v_n = 0 then
    raise exception 'Indica almeno un prodotto reso' using errcode = 'P0001';
  end if;
  if v_n > 50 then
    raise exception 'Al massimo 50 prodotti per pratica' using errcode = 'P0001';
  end if;
  return v_out;
end;
$$;

-- ============================================================
-- REGOLE DELLA PRATICA
-- ============================================================
create or replace function public.returns_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Europe/Zurich')::date;
  v_inv   public.invoices;
  v_paid  numeric;
  v_other numeric;
begin
  -- testi
  new.reason_details := btrim(new.reason_details);
  new.resolution_details := btrim(new.resolution_details);
  new.decision_notes := btrim(new.decision_notes);
  new.tracking := btrim(new.tracking);
  new.notes := btrim(new.notes);
  new.items := public.return_items(new.items);

  if tg_op = 'INSERT' then
    new.opened_on := coalesce(new.opened_on, v_today);
    new.created_by := auth.uid();
    new.created_at := now();
    -- numero progressivo per anno della richiesta
    new.year := extract(year from new.opened_on)::integer;
    perform pg_advisory_xact_lock(hashtext('public.returns'), new.year);
    select coalesce(max(r.seq), 0) + 1 into new.seq from public.returns r where r.year = new.year;
    new.number := 'RMA-' || new.year || '-' || lpad(new.seq::text, 4, '0');
  else
    -- numero, anno e autore non cambiano più
    new.number := old.number;
    new.year := old.year;
    new.seq := old.seq;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if new.opened_on is distinct from old.opened_on and extract(year from new.opened_on)::integer <> old.year then
      raise exception 'La data della richiesta resta nell''anno del numero %', old.number using errcode = 'P0001';
    end if;
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);

  if new.opened_on > v_today then
    raise exception 'La data della richiesta non può essere nel futuro' using errcode = 'P0001';
  end if;
  if new.purchase_date is not null and new.purchase_date > new.opened_on then
    raise exception 'La data d''acquisto è dopo la data della richiesta' using errcode = 'P0001';
  end if;

  -- fattura collegata: dello stesso cliente ed emessa
  if new.invoice_id is not null then
    select * into v_inv from public.invoices i where i.id = new.invoice_id for update;
    if not found then
      raise exception 'Fattura collegata non trovata' using errcode = 'P0001';
    end if;
    if v_inv.client_id <> new.client_id then
      raise exception 'La fattura % è di un altro cliente', v_inv.number using errcode = 'P0001';
    end if;
    if v_inv.status not in ('emessa', 'pagata')
       and (tg_op = 'INSERT' or new.invoice_id is distinct from old.invoice_id) then
      raise exception 'Si collega solo una fattura emessa' using errcode = 'P0001';
    end if;
    if new.purchase_date is null then
      new.purchase_date := v_inv.issue_date;
    end if;
  end if;

  -- esito: i dati del rimborso solo con il rimborso
  if new.resolution <> 'rimborso' then
    if new.refund_amount is not null or new.refunded_on is not null then
      raise exception 'Il rimborso si registra solo con l''esito «Rimborso»' using errcode = 'P0001';
    end if;
    new.refund_currency := null;
    new.refund_method := null;
  else
    if new.refunded_on is not null and new.refund_amount is null then
      raise exception 'Indica l''importo rimborsato' using errcode = 'P0001';
    end if;
    if new.refunded_on is not null and new.refunded_on > v_today then
      raise exception 'La data del rimborso non può essere nel futuro' using errcode = 'P0001';
    end if;
    if new.refunded_on is not null and new.refunded_on < new.opened_on then
      raise exception 'Il rimborso è prima della richiesta' using errcode = 'P0001';
    end if;
    if new.refund_amount is not null then
      if new.invoice_id is not null then
        new.refund_currency := v_inv.currency;
        -- non più di quanto incassato, contando gli altri rimborsi
        select coalesce(sum(p.amount), 0) into v_paid from public.payments p where p.invoice_id = new.invoice_id;
        select coalesce(sum(r.refund_amount), 0) into v_other
          from public.returns r
         where r.invoice_id = new.invoice_id and r.id <> new.id and r.status <> 'rifiutata';
        if v_other + new.refund_amount > v_paid then
          raise exception 'Il rimborso supera quanto incassato sulla fattura %: si possono rimborsare al massimo % %',
            v_inv.number, greatest(v_paid - v_other, 0), v_inv.currency using errcode = 'P0001';
        end if;
      else
        new.refund_currency := coalesce(new.refund_currency, 'CHF');
      end if;
      new.refund_method := coalesce(new.refund_method, 'bonifico');
    end if;
  end if;

  if new.shipped_on is not null and new.resolution not in ('sostituzione', 'riparazione') then
    raise exception 'La spedizione al cliente si registra con l''esito «Sostituzione» o «Riparazione»' using errcode = 'P0001';
  end if;
  if new.shipped_on is not null and new.shipped_on > v_today then
    raise exception 'La data di spedizione non può essere nel futuro' using errcode = 'P0001';
  end if;

  -- stati
  if new.status in ('approvata', 'chiusa') and new.resolution = '' then
    raise exception 'Scegli l''esito (rimborso, sostituzione, riparazione o buono) prima di approvare o chiudere' using errcode = 'P0001';
  end if;
  if new.status = 'rifiutata' then
    if new.decision_notes = '' then
      raise exception 'Scrivi il motivo del rifiuto: il cliente deve saperlo' using errcode = 'P0001';
    end if;
    if new.refunded_on is not null then
      raise exception 'Una pratica con rimborso pagato non si rifiuta' using errcode = 'P0001';
    end if;
  end if;
  if new.status = 'chiusa' then
    if new.resolution = 'rimborso' and new.refunded_on is null then
      raise exception 'Per chiudere registra il rimborso pagato (importo e data)' using errcode = 'P0001';
    end if;
    if new.resolution in ('sostituzione', 'riparazione') and new.shipped_on is null then
      raise exception 'Per chiudere indica quando il prodotto è stato spedito o consegnato al cliente' using errcode = 'P0001';
    end if;
    if new.resolution = 'buono' and new.resolution_details = '' then
      raise exception 'Per chiudere indica il buono emesso (codice e valore) nei dettagli dell''esito' using errcode = 'P0001';
    end if;
  end if;

  if new.status in ('chiusa', 'rifiutata') then
    new.closed_at := case when tg_op = 'UPDATE' and old.status = new.status then old.closed_at else now() end;
  else
    new.closed_at := null;
  end if;
  return new;
end;
$$;
create trigger returns_before_write before insert or update on public.returns
  for each row execute function public.returns_before_write();

-- Si elimina una pratica senza rimborso pagato (resta traccia
-- dei soldi usciti). Eccezione: service role (test locali).
create or replace function public.returns_before_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.refunded_on is not null and current_user <> 'service_role' then
    raise exception 'La pratica % ha un rimborso pagato: non si elimina, si chiude', old.number using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger returns_before_delete before delete on public.returns
  for each row execute function public.returns_before_delete();

-- ============================================================
-- STORICO DELLA PRATICA
-- ============================================================
create table public.return_events (
  id         uuid primary key default gen_random_uuid(),
  return_id  uuid not null references public.returns (id) on delete cascade,
  at         timestamptz not null default now(),
  actor      uuid references auth.users (id) on delete set null default auth.uid(),
  -- creata, stato, esito, rimborso, spedizione, nota
  kind       text not null check (kind in ('creata', 'stato', 'esito', 'rimborso', 'spedizione', 'nota')),
  text       text not null check (char_length(btrim(text)) between 1 and 2000)
);
create index return_events_return_idx on public.return_events (return_id, at);

-- Le note scritte dagli admin: autore e ora li mette il database.
create or replace function public.return_events_before_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.text := btrim(new.text);
  -- ora esatta, non quella della transazione: l'ordine dello storico è certo
  new.at := clock_timestamp();
  new.actor := auth.uid();
  return new;
end;
$$;
create trigger return_events_before_insert before insert on public.return_events
  for each row execute function public.return_events_before_insert();

-- Etichette italiane per lo storico
create or replace function public.return_label(p_kind text, p_value text)
returns text language sql immutable set search_path = '' as $$
  select case p_kind
    when 'status' then case p_value
      when 'aperta' then 'Aperta' when 'in_verifica' then 'In verifica' when 'approvata' then 'Approvata'
      when 'rifiutata' then 'Rifiutata' when 'chiusa' then 'Chiusa' else p_value end
    when 'resolution' then case p_value
      when 'rimborso' then 'Rimborso' when 'sostituzione' then 'Sostituzione' when 'riparazione' then 'Riparazione'
      when 'buono' then 'Buono' when '' then 'nessuno' else p_value end
    else p_value end;
$$;

-- Scrive i passaggi della pratica. security definer: lo storico
-- automatico non è scrivibile dal pannello (solo le note lo sono).
create or replace function public.returns_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := case when new.kind = 'garanzia' then 'Richiesta di garanzia' else 'Richiesta di reso' end;
begin
  if tg_op = 'INSERT' then
    insert into public.return_events (return_id, kind, text)
    values (new.id, 'creata', v_kind || ' aperta');
    if new.status <> 'aperta' then
      insert into public.return_events (return_id, kind, text)
      values (new.id, 'stato', 'Stato: ' || public.return_label('status', new.status));
    end if;
    return null;
  end if;

  if new.resolution is distinct from old.resolution then
    insert into public.return_events (return_id, kind, text)
    values (new.id, 'esito', 'Esito: ' || public.return_label('resolution', new.resolution));
  end if;
  if new.refunded_on is not null and (old.refunded_on is null or new.refund_amount is distinct from old.refund_amount or new.refunded_on <> old.refunded_on) then
    insert into public.return_events (return_id, kind, text)
    values (new.id, 'rimborso', 'Rimborso pagato: ' || new.refund_currency || ' ' || to_char(new.refund_amount, 'FM999999990.00')
      || ' il ' || to_char(new.refunded_on, 'DD.MM.YYYY'));
  elsif new.refunded_on is null and old.refunded_on is not null then
    insert into public.return_events (return_id, kind, text)
    values (new.id, 'rimborso', 'Rimborso tolto');
  end if;
  if new.shipped_on is not null and (old.shipped_on is null or new.shipped_on <> old.shipped_on) then
    insert into public.return_events (return_id, kind, text)
    values (new.id, 'spedizione', 'Spedito/consegnato al cliente il ' || to_char(new.shipped_on, 'DD.MM.YYYY')
      || case when new.tracking <> '' then ' · spedizione ' || new.tracking else '' end);
  end if;
  -- lo stato per ultimo: prima cosa è stato fatto, poi il passaggio
  if new.status is distinct from old.status then
    insert into public.return_events (return_id, kind, text)
    values (new.id, 'stato', 'Stato: ' || public.return_label('status', old.status) || ' → ' || public.return_label('status', new.status)
      || case when new.status = 'rifiutata' then E'\n' || new.decision_notes else '' end);
  end if;
  return null;
end;
$$;
create trigger returns_after_write after insert or update on public.returns
  for each row execute function public.returns_after_write();

-- ============================================================
-- VISTE PER IL PANNELLO (security_invoker: valgono le RLS)
-- ============================================================
create view public.return_overview with (security_invoker = true) as
select
  r.id, r.number, r.year, r.seq, r.kind, r.status, r.client_id, r.invoice_id,
  r.opened_on, r.reason, r.reason_details, r.items, r.purchase_date, r.warranty_months,
  r.resolution, r.resolution_details, r.decision_notes, r.shipped_on, r.tracking,
  r.refund_amount, r.refund_currency, r.refund_method, r.refunded_on, r.notes,
  r.closed_at, r.created_at, r.updated_at, r.created_by, r.updated_by,
  c.name as client_name,
  i.number as invoice_number,
  i.currency as invoice_currency,
  (select coalesce(sum((e ->> 'quantity')::integer), 0) from jsonb_array_elements(r.items) e)::int as items_count,
  w.until as warranty_until,
  case when w.until is null then null when r.opened_on <= w.until then 'in' else 'out' end as warranty_status,
  lower(r.number || ' ' || c.name || ' ' || coalesce(i.number, '') || ' ' || r.reason_details || ' ' || r.notes || ' '
        || coalesce((select string_agg((e ->> 'description') || ' ' || (e ->> 'code'), ' ') from jsonb_array_elements(r.items) e), '')) as search_text
from public.returns r
join public.clients c on c.id = r.client_id
left join public.invoices i on i.id = r.invoice_id
left join lateral (
  select case when r.purchase_date is not null and r.warranty_months is not null
              then (r.purchase_date + make_interval(months => r.warranty_months))::date end as until
) w on true;

-- Un prodotto reso per riga: per la pagina «Prodotti difettosi»
create view public.return_item_overview with (security_invoker = true) as
select
  r.id as return_id, r.number, r.kind, r.status, r.reason, r.resolution, r.opened_on, r.client_id,
  c.name as client_name,
  e.ord::int as position,
  e.item ->> 'description' as description,
  e.item ->> 'code' as code,
  (e.item ->> 'quantity')::int as quantity,
  e.item ->> 'defect' as defect
from public.returns r
join public.clients c on c.id = r.client_id
cross join lateral jsonb_array_elements(r.items) with ordinality as e(item, ord);

-- Numeri della pagina Resi (invoker: un non-admin vede zeri)
create or replace function public.return_stats()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with r as (select * from public.returns),
  oggi as (select (now() at time zone 'Europe/Zurich')::date as d)
  select jsonb_build_object(
    'open',            (select count(*) from r where status in ('aperta', 'in_verifica', 'approvata')),
    'new',             (select count(*) from r where status = 'aperta'),
    'warranty_open',   (select count(*) from r where kind = 'garanzia' and status in ('aperta', 'in_verifica', 'approvata')),
    'refunds_pending', (select count(*) from r where resolution = 'rimborso' and refunded_on is null and status not in ('rifiutata')),
    'closed_year',     (select count(*) from r, oggi where status in ('chiusa', 'rifiutata') and to_char(r.closed_at at time zone 'Europe/Zurich', 'YYYY') = to_char(oggi.d, 'YYYY')),
    'refunded_year',   coalesce((select jsonb_object_agg(x.refund_currency, x.s) from (
        select refund_currency, sum(refund_amount) s from r, oggi
        where refunded_on is not null and to_char(refunded_on, 'YYYY') = to_char(oggi.d, 'YYYY') group by refund_currency) x), '{}'::jsonb)
  );
$$;

-- ============================================================
-- PERMESSI E ROW LEVEL SECURITY
-- ============================================================
alter table public.returns       enable row level security;
alter table public.return_events enable row level security;

revoke all on public.returns, public.return_events, public.return_overview, public.return_item_overview from anon, public;
grant all on public.returns, public.return_events to service_role;
grant select on public.return_overview, public.return_item_overview to service_role;

grant select, insert, update, delete on public.returns to authenticated;
grant select, insert on public.return_events to authenticated;
grant select on public.return_overview, public.return_item_overview to authenticated;

revoke execute on function public.return_items(jsonb) from public, anon;
revoke execute on function public.return_label(text, text) from public, anon;
revoke execute on function public.return_stats() from public, anon;
revoke execute on function public.returns_after_write() from public, anon, authenticated;
grant execute on function public.return_items(jsonb) to authenticated, service_role;
grant execute on function public.return_label(text, text) to authenticated, service_role;
grant execute on function public.return_stats() to authenticated, service_role;

-- pratiche: gli admin gestiscono, il titolare elimina
create policy "admin legge resi" on public.returns
  for select to authenticated using (public.is_admin());
create policy "admin apre resi" on public.returns
  for insert to authenticated with check (public.is_admin());
create policy "admin aggiorna resi" on public.returns
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "titolare elimina resi" on public.returns
  for delete to authenticated using (public.is_owner());

-- storico: gli admin leggono e aggiungono note; nessuno lo modifica
create policy "admin legge storico resi" on public.return_events
  for select to authenticated using (public.is_admin());
create policy "admin aggiunge note ai resi" on public.return_events
  for insert to authenticated with check (public.is_admin() and kind = 'nota');

notify pgrst, 'reload schema';
