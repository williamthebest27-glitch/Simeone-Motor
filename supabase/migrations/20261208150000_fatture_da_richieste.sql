-- Fatture collegate alle richieste d'acquisto (2026-12-08).
-- Nel pannello, dal dettaglio di una richiesta, «Crea fattura» prepara
-- una bozza con i dati del cliente e i prodotti richiesti:
--   - invoices.request_id: la richiesta da cui nasce la fattura. Se la
--     richiesta viene eliminata il collegamento si azzera, la fattura resta;
--   - create_invoice_from_request(): cerca il cliente in anagrafica per
--     email (se non c'è lo crea con nome, email e telefono della richiesta)
--     e scrive la bozza. Prezzi: quelli visti dal cliente sul sito (IVA
--     inclusa), con l'IVA predefinita scorporata, così il totale della
--     fattura torna con quello che il cliente ha visto. I prodotti «prezzo
--     su richiesta» entrano a 0, da completare prima di emettere;
--   - cronologia della richiesta: «Bozza di fattura creata».
-- La bozza si controlla, si modifica e si emette dall'editor delle fatture,
-- con le regole di sempre (trigger invoices_before_write).
-- Per tornare indietro: supabase/annulla/20261208150000_fatture_da_richieste.sql.

alter table public.invoices
  add column request_id uuid references public.requests (id) on delete set null;
create index invoices_request_idx on public.invoices (request_id) where request_id is not null;

-- cronologia della richiesta: nuovo tipo di evento
alter table public.request_events drop constraint request_events_type_check;
alter table public.request_events add constraint request_events_type_check check (type in (
  'created', 'status_changed', 'note_added', 'note_deleted',
  'notification_sent', 'confirmation_sent', 'email_sent',
  'email_failed', 'mailto_opened', 'invoice_created'));

-- Ogni fattura nata da una richiesta (anche duplicando un'altra fattura
-- collegata) lascia traccia nella cronologia della richiesta.
create or replace function public.log_invoice_from_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.request_events (request_id, type, actor_id, data)
  values (new.request_id, 'invoice_created', auth.uid(), jsonb_build_object('invoice_id', new.id, 'status', new.status));
  return new;
end;
$$;
create trigger invoices_request_event after insert on public.invoices
  for each row when (new.request_id is not null) execute function public.log_invoice_from_request();
revoke execute on function public.log_invoice_from_request() from public, anon, authenticated;

-- Security invoker: valgono le RLS di chi la chiama (un admin legge la
-- richiesta, crea il cliente e la fattura; gli altri non vedono nulla).
create or replace function public.create_invoice_from_request(p_request_id uuid)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_req      public.requests;
  v_settings jsonb;
  v_vat      numeric := 22;
  v_days     integer := 30;
  v_cur      text;
  v_email    text;
  v_client   uuid;
  v_lines    jsonb;
  v_today    date := (now() at time zone 'Europe/Zurich')::date;
  v_id       uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo gli utenti del pannello possono creare fatture' using errcode = '42501';
  end if;

  select * into v_req from public.requests r where r.id = p_request_id;
  if not found then
    raise exception 'Richiesta non trovata: potrebbe essere stata eliminata' using errcode = 'P0001';
  end if;

  -- IVA, scadenza e valuta dai dati di fatturazione (come l'editor)
  select s.data into v_settings from public.invoice_settings s where s.id;
  v_settings := coalesce(v_settings, '{}'::jsonb);
  if jsonb_typeof(v_settings -> 'iva_predefinita') = 'number'
     and (v_settings ->> 'iva_predefinita')::numeric between 0 and 100 then
    v_vat := (v_settings ->> 'iva_predefinita')::numeric;
  end if;
  if jsonb_typeof(v_settings -> 'scadenza_giorni') = 'number' then
    v_days := greatest(least((v_settings ->> 'scadenza_giorni')::numeric, 3650), 0)::integer;
  end if;
  -- la valuta in cui il cliente ha visto i prezzi
  v_cur := coalesce(v_req.display_currency, v_settings ->> 'valuta', 'CHF');
  if v_cur not in ('CHF', 'EUR') then
    v_cur := 'CHF';
  end if;

  -- cliente: lo stesso indirizzo email in anagrafica, altrimenti nuovo
  v_email := lower(btrim(v_req.email));
  select c.id into v_client
    from public.clients c
   where c.email <> '' and c.email = v_email
   order by c.updated_at desc
   limit 1;
  if v_client is null then
    insert into public.clients (name, email, phone, notes)
    values (left(coalesce(nullif(btrim(v_req.customer_name), ''), v_email), 160),
            case when char_length(v_email) <= 254 and v_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email else '' end,
            left(coalesce(btrim(v_req.phone), ''), 40),
            'Creato dalla richiesta ' || v_req.number || '.')
    returning id into v_client;
  end if;

  -- righe: prodotto, misura e codice; prezzo netto = prezzo visto / (1 + IVA)
  select coalesce(jsonb_agg(jsonb_build_object(
           'description', left(coalesce(nullif(btrim(i.product_name), ''), 'Prodotto')
                               || coalesce(' — ' || nullif(btrim(i.variant_label), ''), '')
                               || coalesce(' (cod. ' || nullif(btrim(i.sku), '') || ')', ''), 500),
           'quantity', i.quantity,
           'unit_price', case when i.display_price is not null and i.display_currency = v_cur
                              then round(i.display_price / (1 + v_vat / 100), 2) else 0 end,
           'vat_rate', v_vat
         ) order by i.created_at, i.id), '[]'::jsonb)
    into v_lines
    from public.request_items i
   where i.request_id = v_req.id;

  insert into public.invoices (client_id, currency, status, lines, issue_date, due_date, notes, request_id)
  values (v_client, v_cur, 'bozza', v_lines, v_today,
          case when v_days > 0 then v_today + v_days end,
          'Riferimento: richiesta ' || v_req.number || ' del '
            || to_char(v_req.created_at at time zone 'Europe/Zurich', 'DD.MM.YYYY') || '.',
          v_req.id)
  returning id into v_id;

  return v_id;
end;
$$;
revoke execute on function public.create_invoice_from_request(uuid) from public, anon;
grant execute on function public.create_invoice_from_request(uuid) to authenticated, service_role;
