-- ============================================================
-- Imperial Performance — gestionale: clienti, fatture,
-- pagamenti e calendario
--
-- Modello preso dal gestionale LyamFlow (fatture.sql,
-- pagamenti_lyamflow.sql) e adattato al pannello:
--
--   * Il NUMERO della fattura lo assegna il database, mai il
--     browser: un trigger, con un lucchetto per anno, nello
--     stesso momento in cui la fattura viene emessa. Formato
--     «2026-001», con un prefisso facoltativo dai dati di
--     fatturazione («IP-2026-001»).
--   * La BOZZA non ha numero. Si può modificare ed eliminare
--     liberamente; il numero arriva solo all'emissione, così
--     una bozza buttata non lascia buchi nella numerazione.
--   * Una fattura EMESSA non si elimina: si annulla e resta in
--     elenco con il suo numero. Numero, data, cliente e valuta
--     non cambiano più; dati del cliente e dell'emittente sono
--     COPIATI dentro la fattura al momento dell'emissione (la
--     fattura di marzo dice dove stava il cliente a marzo).
--   * «PAGATA» non si imposta a mano: la calcola il database
--     dalla somma dei pagamenti registrati, parziali compresi.
--   * «SCADUTA» non è uno stato salvato: è una fattura emessa,
--     non saldata, con la scadenza passata. La calcola la vista
--     invoice_overview al momento della lettura, senza lavori
--     notturni che cambiano righe da soli.
--   * Righe e totali: le righe stanno in un jsonb (si salvano
--     in un colpo solo dal browser, senza transazioni a metà) e
--     i totali li calcola il trigger, per aliquota IVA. Il
--     browser mostra un'anteprima con gli stessi arrotondamenti.
--
-- Sicurezza: RLS su tutte le tabelle, solo admin attivi
-- (public.is_admin()); il ruolo anon non ha accesso. Le
-- operazioni distruttive (eliminare clienti e pagamenti,
-- cambiare i dati di fatturazione) sono del titolare.
-- ============================================================

-- ============================================================
-- CLIENTI (anagrafica)
-- ============================================================
create table public.clients (
  id             uuid primary key default gen_random_uuid(),
  -- nome e cognome o ragione sociale
  name           text not null check (char_length(btrim(name)) between 1 and 160),
  -- alla cortese attenzione di
  contact_person text not null default '' check (char_length(contact_person) <= 120),
  email          text not null default '' check (email = '' or (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone          text not null default '' check (char_length(phone) <= 40),
  address        text not null default '' check (char_length(address) <= 200),
  postal_code    text not null default '' check (char_length(postal_code) <= 12),
  city           text not null default '' check (char_length(city) <= 100),
  country        text not null default '' check (char_length(country) <= 60),
  -- partita IVA, UID / IDE svizzero, codice fiscale
  vat_number     text not null default '' check (char_length(vat_number) <= 40),
  notes          text not null default '' check (char_length(notes) <= 5000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by     uuid references auth.users (id) on delete set null
);
create index clients_name_idx on public.clients (lower(name));
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

create or replace function public.clients_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.name := btrim(new.name);
  new.email := lower(btrim(new.email));
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;
create trigger clients_before_write before insert or update on public.clients
  for each row execute function public.clients_before_write();

-- ============================================================
-- DATI DI FATTURAZIONE (chi emette) — una riga sola
-- ============================================================
-- Chiavi usate dal pannello: ragione_sociale, indirizzo, cap,
-- citta, paese, email, telefono, sito, partita_iva,
-- codice_fiscale, iban, banca, intestatario, bic, prefisso,
-- valuta, iva_predefinita, nota_iva, scadenza_giorni, note_piede.
-- Una preferenza e non un documento: jsonb, così un campo nuovo
-- nel modulo non chiede una migrazione. Ogni fattura emessa se
-- ne porta dietro una copia in invoices.issuer.
create table public.invoice_settings (
  id         boolean primary key default true check (id),
  data       jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 10000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null default auth.uid()
);
create trigger invoice_settings_updated_at before update on public.invoice_settings
  for each row execute function public.set_updated_at();

create or replace function public.invoice_settings_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.id := true;
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger invoice_settings_before_update before update on public.invoice_settings
  for each row execute function public.invoice_settings_before_update();
-- la riga c'è da subito, vuota: i dati li scrive il titolare dal pannello
insert into public.invoice_settings (id) values (true) on conflict (id) do nothing;

-- ============================================================
-- FATTURE
-- ============================================================
create table public.invoices (
  id            uuid primary key default gen_random_uuid(),
  -- assegnati dal trigger all'emissione; nulli finché è bozza
  number        text unique,
  year          integer,
  seq           integer,
  status        text not null default 'bozza' check (status in ('bozza', 'emessa', 'pagata', 'annullata')),
  client_id     uuid not null references public.clients (id) on delete restrict,
  -- copie (non riferimenti) di destinatario ed emittente
  customer      jsonb not null default '{}'::jsonb check (jsonb_typeof(customer) = 'object'),
  issuer        jsonb not null default '{}'::jsonb check (jsonb_typeof(issuer) = 'object'),
  -- [{description, quantity, unit_price, vat_rate}], normalizzate dal trigger
  lines         jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  currency      text not null default 'CHF' check (currency in ('CHF', 'EUR')),
  issue_date    date,
  due_date      date,
  notes         text not null default '' check (char_length(notes) <= 2000),
  -- calcolati dal trigger dalle righe
  net_amount    numeric(12, 2) not null default 0,
  vat_amount    numeric(12, 2) not null default 0,
  total_amount  numeric(12, 2) not null default 0 check (total_amount >= 0),
  -- [{rate, net, vat}] una voce per aliquota
  vat_breakdown jsonb not null default '[]'::jsonb check (jsonb_typeof(vat_breakdown) = 'array'),
  issued_at     timestamptz,
  -- data dell'ultimo pagamento che ha saldato la fattura
  paid_at       date,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by    uuid references auth.users (id) on delete set null,
  -- un progressivo per anno, un numero che non si ripete
  constraint invoices_seq_unica unique (year, seq),
  -- numero presente se e solo se la fattura non è una bozza
  constraint invoices_numero_se_emessa check ((status = 'bozza') = (number is null)),
  constraint invoices_data_se_emessa check (status = 'bozza' or issue_date is not null),
  constraint invoices_scadenza_dopo_emissione check (due_date is null or issue_date is null or due_date >= issue_date)
);
create index invoices_client_idx  on public.invoices (client_id);
create index invoices_status_idx  on public.invoices (status);
create index invoices_issue_idx   on public.invoices (issue_date desc nulls first);
create index invoices_due_idx     on public.invoices (due_date) where status = 'emessa';
create trigger invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

-- ============================================================
-- PAGAMENTI
-- ============================================================
create table public.payments (
  id         uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  paid_on    date not null default ((now() at time zone 'Europe/Zurich')::date),
  -- nella valuta della fattura
  amount     numeric(12, 2) not null check (amount > 0),
  method     text not null default 'bonifico' check (method in ('bonifico', 'contanti', 'carta', 'twint', 'paypal', 'altro')),
  notes      text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid()
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_date_idx    on public.payments (paid_on desc);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- ============================================================
-- CALENDARIO (eventi e promemoria liberi)
-- ============================================================
create table public.calendar_events (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  kind       text not null default 'evento' check (kind in ('evento', 'promemoria')),
  starts_at  timestamptz not null,
  ends_at    timestamptz,
  all_day    boolean not null default false,
  -- promemoria spuntato
  done       boolean not null default false,
  notes      text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  check (ends_at is null or ends_at >= starts_at)
);
create index calendar_events_start_idx on public.calendar_events (starts_at);
create trigger calendar_events_updated_at before update on public.calendar_events
  for each row execute function public.set_updated_at();

create or replace function public.calendar_events_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.title := btrim(new.title);
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
create trigger calendar_events_before_write before insert or update on public.calendar_events
  for each row execute function public.calendar_events_before_write();

-- ============================================================
-- CALCOLO DELLE RIGHE
-- ============================================================
-- Righe validate e normalizzate, e i totali.
--   importo riga = round(quantità × prezzo, 2)
--   IVA          = per aliquota, round(somma imponibile × aliquota / 100, 2)
--   totale       = imponibile + IVA (somma di numeri già arrotondati)
-- Si arrotonda una volta per riga e una per aliquota, mai sul
-- totale: così il centesimo torna sempre fra colonna e riquadro.
-- Il pannello rifà lo stesso conto (admin/src/lib/fatture.ts).
create or replace function public.invoice_totals(
  p_lines jsonb,
  out lines jsonb, out net numeric, out vat numeric, out total numeric, out breakdown jsonb
)
language plpgsql immutable set search_path = '' as $$
declare
  v_line jsonb;
  v_i    integer := 0;
  v_desc text;
  v_q    numeric;
  v_p    numeric;
  v_r    numeric;
  v_out  jsonb := '[]'::jsonb;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Righe della fattura non valide' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_lines) > 100 then
    raise exception 'Una fattura può avere al massimo 100 righe' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_i := v_i + 1;
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'Riga % non valida', v_i using errcode = 'P0001';
    end if;
    v_desc := btrim(coalesce(v_line ->> 'description', ''));
    begin
      v_q := (v_line ->> 'quantity')::numeric;
      v_p := (v_line ->> 'unit_price')::numeric;
      v_r := coalesce((v_line ->> 'vat_rate')::numeric, 0);
    exception when others then
      raise exception 'Riga %: quantità, prezzo e IVA devono essere numeri', v_i using errcode = 'P0001';
    end;
    if char_length(v_desc) not between 1 and 500 then
      raise exception 'Riga %: la descrizione è obbligatoria (massimo 500 caratteri)', v_i using errcode = 'P0001';
    end if;
    if v_q is null or v_q <= 0 or v_q > 999999 then
      raise exception 'Riga %: la quantità deve essere maggiore di zero', v_i using errcode = 'P0001';
    end if;
    if v_p is null or abs(v_p) > 9999999 then
      raise exception 'Riga %: prezzo non valido', v_i using errcode = 'P0001';
    end if;
    if v_r < 0 or v_r > 100 then
      raise exception 'Riga %: l''aliquota IVA va da 0 a 100', v_i using errcode = 'P0001';
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'description', v_desc,
      'quantity', round(v_q, 3),
      'unit_price', round(v_p, 2),
      'vat_rate', round(v_r, 2)
    ));
  end loop;

  lines := v_out;

  with l as (
    select round((e ->> 'quantity')::numeric * (e ->> 'unit_price')::numeric, 2) as amount,
           (e ->> 'vat_rate')::numeric as rate
    from jsonb_array_elements(v_out) e
  ), g as (
    select rate, sum(amount) as g_net, round(sum(amount) * rate / 100, 2) as g_vat
    from l group by rate
  )
  select coalesce(sum(g_net), 0), coalesce(sum(g_vat), 0),
         coalesce(jsonb_agg(jsonb_build_object('rate', rate, 'net', g_net, 'vat', g_vat) order by rate desc), '[]'::jsonb)
    into net, vat, breakdown
  from g;

  total := net + vat;
end;
$$;

-- ============================================================
-- REGOLE DELLA FATTURA (stati, numero, copie, totali)
-- ============================================================
create or replace function public.invoices_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_tot      record;
  v_client   public.clients;
  v_paid     numeric;
  v_lastpaid date;
  v_last     date;
  v_settings jsonb;
  v_today    date := (now() at time zone 'Europe/Zurich')::date;
  v_emit     boolean;
begin
  -- ---------- righe e totali (sempre ricalcolati qui) ----------
  select * into v_tot from public.invoice_totals(new.lines);
  new.lines         := v_tot.lines;
  new.net_amount    := v_tot.net;
  new.vat_amount    := v_tot.vat;
  new.total_amount  := v_tot.total;
  new.vat_breakdown := v_tot.breakdown;
  if new.total_amount < 0 then
    raise exception 'Il totale della fattura non può essere negativo' using errcode = 'P0001';
  end if;

  -- ---------- cosa si può cambiare, secondo lo stato ----------
  if tg_op = 'INSERT' then
    if new.status not in ('bozza', 'emessa') then
      raise exception 'Una fattura nuova nasce come bozza o viene emessa subito' using errcode = 'P0001';
    end if;
    new.number := null; new.year := null; new.seq := null;
    new.issued_at := null; new.paid_at := null; new.cancelled_at := null;
    new.issuer := '{}'::jsonb;
    new.created_by := auth.uid();
    v_emit := new.status = 'emessa';
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.cancelled_at := old.cancelled_at;

    if old.status = 'annullata' then
      if new.status <> 'annullata' or new.lines is distinct from old.lines or new.notes is distinct from old.notes
         or new.due_date is distinct from old.due_date or new.client_id is distinct from old.client_id
         or new.issue_date is distinct from old.issue_date or new.currency is distinct from old.currency then
        raise exception 'Una fattura annullata non si modifica più' using errcode = 'P0001';
      end if;
    end if;

    if old.status = 'bozza' then
      new.number := null; new.year := null; new.seq := null;
      new.issued_at := null; new.issuer := '{}'::jsonb;
      if new.status not in ('bozza', 'emessa') then
        raise exception 'Una bozza si può solo emettere o eliminare' using errcode = 'P0001';
      end if;
      v_emit := new.status = 'emessa';
    else
      if new.status = 'bozza' then
        raise exception 'Una fattura emessa non torna in bozza: se è sbagliata, annullala e duplicala' using errcode = 'P0001';
      end if;
      if new.number is distinct from old.number or new.year is distinct from old.year or new.seq is distinct from old.seq
         or new.issue_date is distinct from old.issue_date or new.client_id is distinct from old.client_id
         or new.currency is distinct from old.currency then
        raise exception 'Numero, data di emissione, cliente e valuta di una fattura emessa non si modificano' using errcode = 'P0001';
      end if;
      if old.status = 'pagata' and new.lines is distinct from old.lines then
        raise exception 'La fattura è pagata: per cambiarne le righe elimina prima i pagamenti' using errcode = 'P0001';
      end if;
      new.customer  := old.customer;
      new.issuer    := old.issuer;
      new.issued_at := old.issued_at;
      v_emit := false;
    end if;
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);

  -- ---------- finché è bozza i dati del cliente seguono l'anagrafica ----------
  if tg_op = 'INSERT' or old.status = 'bozza' then
    select * into v_client from public.clients c where c.id = new.client_id;
    if not found then
      raise exception 'Cliente non trovato' using errcode = 'P0001';
    end if;
    new.customer := jsonb_build_object(
      'name', v_client.name, 'contact_person', v_client.contact_person,
      'address', v_client.address, 'postal_code', v_client.postal_code,
      'city', v_client.city, 'country', v_client.country,
      'email', v_client.email, 'phone', v_client.phone, 'vat_number', v_client.vat_number
    );
  end if;

  -- ---------- emissione: numero, data, copia dell'emittente ----------
  if v_emit then
    if jsonb_array_length(new.lines) = 0 or new.total_amount <= 0 then
      raise exception 'Per emettere la fattura servono almeno una riga e un totale maggiore di zero' using errcode = 'P0001';
    end if;
    new.issue_date := coalesce(new.issue_date, v_today);
    -- una data futura bloccherebbe la numerazione fino a quel giorno
    if new.issue_date > v_today then
      raise exception 'La data di emissione non può essere nel futuro' using errcode = 'P0001';
    end if;
    if new.due_date is not null and new.due_date < new.issue_date then
      raise exception 'La scadenza non può essere prima della data di emissione' using errcode = 'P0001';
    end if;
    new.year := extract(year from new.issue_date)::integer;

    -- In fila gli emittenti dello stesso anno: il secondo legge il
    -- progressivo appena scritto dal primo (ogni istruzione PL/pgSQL
    -- prende una fotografia nuova, scattata dopo il lucchetto).
    perform pg_advisory_xact_lock(hashtext('public.invoices'), new.year);

    select max(i.issue_date), coalesce(max(i.seq), 0) + 1
      into v_last, new.seq
      from public.invoices i
     where i.year = new.year and i.seq is not null;

    -- numerazione e date devono andare nello stesso verso
    if v_last is not null and new.issue_date < v_last then
      raise exception 'La data di emissione (%) è precedente a quella dell''ultima fattura emessa del % (%)',
        to_char(new.issue_date, 'DD.MM.YYYY'), new.year, to_char(v_last, 'DD.MM.YYYY') using errcode = 'P0001';
    end if;

    select s.data into v_settings from public.invoice_settings s where s.id;
    v_settings := coalesce(v_settings, '{}'::jsonb);
    new.number := btrim(coalesce(v_settings ->> 'prefisso', '')) || new.year::text || '-' || lpad(new.seq::text, 3, '0');
    new.issuer := v_settings;
    new.issued_at := now();
  end if;

  -- ---------- annullamento ----------
  if tg_op = 'UPDATE' and new.status = 'annullata' and old.status <> 'annullata' then
    if exists (select 1 from public.payments p where p.invoice_id = new.id) then
      raise exception 'La fattura ha pagamenti registrati: eliminali prima di annullarla' using errcode = 'P0001';
    end if;
    new.cancelled_at := now();
  end if;

  -- ---------- emessa o pagata lo dicono i pagamenti ----------
  if new.status in ('emessa', 'pagata') then
    select coalesce(sum(p.amount), 0), max(p.paid_on)
      into v_paid, v_lastpaid
      from public.payments p
     where p.invoice_id = new.id;
    if v_paid > new.total_amount then
      raise exception 'Il nuovo totale (% %) è inferiore ai pagamenti già registrati (% %)',
        new.total_amount, new.currency, v_paid, new.currency using errcode = 'P0001';
    end if;
    if v_paid >= new.total_amount and new.total_amount > 0 then
      new.status := 'pagata';
      new.paid_at := v_lastpaid;
    else
      new.status := 'emessa';
      new.paid_at := null;
    end if;
  else
    new.paid_at := null;
  end if;

  return new;
end;
$$;
create trigger invoices_before_write before insert or update on public.invoices
  for each row execute function public.invoices_before_write();

-- Si eliminano solo le bozze: una fattura emessa si annulla, e la
-- numerazione resta senza buchi. Eccezione: la service role
-- (manutenzione e test automatici su Supabase locale).
create or replace function public.invoices_before_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'bozza' and current_user <> 'service_role' then
    raise exception 'Si eliminano solo le bozze: una fattura emessa si annulla, così la numerazione resta senza buchi' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger invoices_before_delete before delete on public.invoices
  for each row execute function public.invoices_before_delete();

-- ============================================================
-- REGOLE DEI PAGAMENTI
-- ============================================================
create or replace function public.payments_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_inv   public.invoices;
  v_other numeric;
begin
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'Un pagamento non si sposta su un''altra fattura: eliminalo e registralo di nuovo' using errcode = 'P0001';
  end if;

  -- la riga della fattura resta bloccata fino alla fine: due
  -- pagamenti in contemporanea non superano insieme il saldo
  select * into v_inv from public.invoices i where i.id = new.invoice_id for update;
  if not found then
    raise exception 'Fattura non trovata' using errcode = 'P0001';
  end if;
  if v_inv.status not in ('emessa', 'pagata') then
    raise exception 'Si registrano pagamenti solo sulle fatture emesse' using errcode = 'P0001';
  end if;

  select coalesce(sum(p.amount), 0) into v_other
    from public.payments p
   where p.invoice_id = new.invoice_id and p.id <> new.id;
  if v_other + new.amount > v_inv.total_amount then
    raise exception 'L''importo supera il saldo della fattura %: restano da pagare % %',
      v_inv.number, v_inv.total_amount - v_other, v_inv.currency using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
create trigger payments_before_write before insert or update on public.payments
  for each row execute function public.payments_before_write();

-- Dopo ogni pagamento la fattura si ricalcola (emessa ↔ pagata).
create or replace function public.payments_after_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.invoices set updated_at = now()
   where id = case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  return null;
end;
$$;
create trigger payments_after_write after insert or update or delete on public.payments
  for each row execute function public.payments_after_write();

-- ============================================================
-- VISTE PER IL PANNELLO (security_invoker: valgono le RLS)
-- ============================================================
create view public.invoice_overview with (security_invoker = true) as
select
  i.id, i.number, i.year, i.seq, i.status,
  case when i.status = 'emessa' and i.due_date < (now() at time zone 'Europe/Zurich')::date
       then 'scaduta' else i.status end as display_status,
  i.client_id,
  coalesce(nullif(i.customer ->> 'name', ''), c.name) as client_name,
  i.currency, i.issue_date, i.due_date,
  i.net_amount, i.vat_amount, i.total_amount,
  coalesce(p.paid, 0)::numeric(12, 2) as paid_amount,
  case when i.status in ('emessa', 'pagata') then i.total_amount - coalesce(p.paid, 0) else 0 end::numeric(12, 2) as balance,
  coalesce(p.payments_count, 0) as payments_count,
  i.paid_at, i.issued_at, i.created_at, i.updated_at,
  lower(coalesce(i.number, '') || ' ' || c.name || ' ' || coalesce(i.customer ->> 'name', '') || ' ' || i.notes || ' '
        || coalesce((select string_agg(e ->> 'description', ' ') from jsonb_array_elements(i.lines) e), '')) as search_text
from public.invoices i
join public.clients c on c.id = i.client_id
left join lateral (
  select sum(pp.amount) as paid, count(*)::int as payments_count
  from public.payments pp where pp.invoice_id = i.id
) p on true;

create view public.payment_overview with (security_invoker = true) as
select
  p.id, p.invoice_id, p.paid_on, p.amount, p.method, p.notes, p.created_at, p.created_by,
  i.number as invoice_number, i.status as invoice_status, i.currency, i.client_id,
  coalesce(nullif(i.customer ->> 'name', ''), c.name) as client_name,
  lower(coalesce(i.number, '') || ' ' || c.name || ' ' || p.method || ' ' || p.notes) as search_text
from public.payments p
join public.invoices i on i.id = p.invoice_id
join public.clients c on c.id = i.client_id;

-- importi separati per valuta: CHF ed EUR non si sommano
create view public.client_overview with (security_invoker = true) as
select
  c.*,
  coalesce(s.invoices_count, 0) as invoices_count,
  coalesce(s.drafts_count, 0) as drafts_count,
  coalesce(s.invoiced_chf, 0)::numeric(12, 2) as invoiced_chf,
  coalesce(s.invoiced_eur, 0)::numeric(12, 2) as invoiced_eur,
  coalesce(s.balance_chf, 0)::numeric(12, 2) as balance_chf,
  coalesce(s.balance_eur, 0)::numeric(12, 2) as balance_eur,
  s.last_issue_date,
  lower(c.name || ' ' || c.contact_person || ' ' || c.email || ' ' || c.phone || ' ' || c.city || ' ' || c.vat_number) as search_text
from public.clients c
left join lateral (
  select
    count(*) filter (where o.status <> 'bozza')::int as invoices_count,
    count(*) filter (where o.status = 'bozza')::int as drafts_count,
    sum(o.total_amount) filter (where o.status in ('emessa', 'pagata') and o.currency = 'CHF') as invoiced_chf,
    sum(o.total_amount) filter (where o.status in ('emessa', 'pagata') and o.currency = 'EUR') as invoiced_eur,
    sum(o.balance) filter (where o.currency = 'CHF') as balance_chf,
    sum(o.balance) filter (where o.currency = 'EUR') as balance_eur,
    max(o.issue_date) as last_issue_date
  from public.invoice_overview o where o.client_id = c.id
) s on true;

-- Numeri della pagina Fatture (invoker: un non-admin vede zeri)
create or replace function public.invoice_stats()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with o as (select * from public.invoice_overview),
  oggi as (select (now() at time zone 'Europe/Zurich')::date as d)
  select jsonb_build_object(
    'drafts',        (select count(*) from o where status = 'bozza'),
    'open_count',    (select count(*) from o where status = 'emessa'),
    'overdue_count', (select count(*) from o where display_status = 'scaduta'),
    'open',    coalesce((select jsonb_object_agg(x.currency, x.s) from (select currency, sum(balance) s from o where status = 'emessa' group by currency) x), '{}'::jsonb),
    'overdue', coalesce((select jsonb_object_agg(x.currency, x.s) from (select currency, sum(balance) s from o where display_status = 'scaduta' group by currency) x), '{}'::jsonb),
    'paid_year', coalesce((select jsonb_object_agg(x.currency, x.s) from (
        select i.currency, sum(p.amount) s from public.payments p join public.invoices i on i.id = p.invoice_id, oggi
        where to_char(p.paid_on, 'YYYY') = to_char(oggi.d, 'YYYY') group by i.currency) x), '{}'::jsonb),
    'paid_month', coalesce((select jsonb_object_agg(x.currency, x.s) from (
        select i.currency, sum(p.amount) s from public.payments p join public.invoices i on i.id = p.invoice_id, oggi
        where to_char(p.paid_on, 'YYYY-MM') = to_char(oggi.d, 'YYYY-MM') group by i.currency) x), '{}'::jsonb)
  );
$$;

-- ============================================================
-- PERMESSI E ROW LEVEL SECURITY
-- ============================================================
alter table public.clients          enable row level security;
alter table public.invoice_settings enable row level security;
alter table public.invoices         enable row level security;
alter table public.payments         enable row level security;
alter table public.calendar_events  enable row level security;

revoke all on public.clients, public.invoice_settings, public.invoices, public.payments, public.calendar_events,
  public.invoice_overview, public.payment_overview, public.client_overview from anon, public;

grant all on public.clients, public.invoice_settings, public.invoices, public.payments, public.calendar_events to service_role;
grant select on public.invoice_overview, public.payment_overview, public.client_overview to service_role;

grant select, insert, update, delete on public.clients, public.invoices, public.payments, public.calendar_events to authenticated;
grant select, update on public.invoice_settings to authenticated;
grant select on public.invoice_overview, public.payment_overview, public.client_overview to authenticated;

-- invoice_totals viene chiamata dal trigger con i diritti di chi scrive
revoke execute on function public.invoice_totals(jsonb) from public, anon;
revoke execute on function public.invoice_stats() from public, anon;
grant execute on function public.invoice_totals(jsonb) to authenticated, service_role;
grant execute on function public.invoice_stats() to authenticated, service_role;

-- clienti: gli admin gestiscono, il titolare elimina
create policy "admin legge clienti" on public.clients
  for select to authenticated using (public.is_admin());
create policy "admin crea clienti" on public.clients
  for insert to authenticated with check (public.is_admin());
create policy "admin aggiorna clienti" on public.clients
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "titolare elimina clienti" on public.clients
  for delete to authenticated using (public.is_owner());

-- dati di fatturazione: tutti gli admin li leggono, il titolare li cambia
create policy "admin legge dati fatturazione" on public.invoice_settings
  for select to authenticated using (public.is_admin());
create policy "titolare aggiorna dati fatturazione" on public.invoice_settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- fatture: gli admin gestiscono; il trigger lascia eliminare solo le bozze
create policy "admin gestisce fatture" on public.invoices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- pagamenti: gli admin registrano e correggono, il titolare elimina
create policy "admin legge pagamenti" on public.payments
  for select to authenticated using (public.is_admin());
create policy "admin registra pagamenti" on public.payments
  for insert to authenticated with check (public.is_admin());
create policy "admin corregge pagamenti" on public.payments
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "titolare elimina pagamenti" on public.payments
  for delete to authenticated using (public.is_owner());

-- calendario: condiviso fra gli admin
create policy "admin gestisce calendario" on public.calendar_events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

notify pgrst, 'reload schema';
