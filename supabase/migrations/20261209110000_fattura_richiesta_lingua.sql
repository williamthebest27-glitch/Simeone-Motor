-- Fattura da una richiesta nella lingua del pannello (2026-12-09).
-- Il pannello ora si usa in italiano o in tedesco (interruttore in alto).
-- «Crea fattura» passa la lingua scelta (p_lang: 'it' o 'de', facoltativo,
-- predefinito 'it'): nota di riferimento della fattura, descrizione di riserva
-- delle righe («Prodotto»/«Produkt», «cod.»/«Art.-Nr.») e nota del cliente
-- nuovo sono scritte in quella lingua. Il resto è come prima
-- (20261208150000_fatture_da_richieste.sql).
-- Per tornare indietro: supabase/annulla/20261209110000_fattura_richiesta_lingua.sql

drop function public.create_invoice_from_request(uuid);

create function public.create_invoice_from_request(p_request_id uuid, p_lang text default 'it')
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
  v_de       boolean := p_lang = 'de';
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
            case when v_de then 'Aus der Anfrage ' || v_req.number || ' erstellt.'
                 else 'Creato dalla richiesta ' || v_req.number || '.' end)
    returning id into v_client;
  end if;

  -- righe: prodotto, misura e codice; prezzo netto = prezzo visto / (1 + IVA)
  select coalesce(jsonb_agg(jsonb_build_object(
           'description', left(coalesce(nullif(btrim(i.product_name), ''), case when v_de then 'Produkt' else 'Prodotto' end)
                               || coalesce(' — ' || nullif(btrim(i.variant_label), ''), '')
                               || coalesce(case when v_de then ' (Art.-Nr. ' else ' (cod. ' end || nullif(btrim(i.sku), '') || ')', ''), 500),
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
          case when v_de then 'Referenz: Anfrage ' || v_req.number || ' vom '
               else 'Riferimento: richiesta ' || v_req.number || ' del ' end
            || to_char(v_req.created_at at time zone 'Europe/Zurich', 'DD.MM.YYYY') || '.',
          v_req.id)
  returning id into v_id;

  return v_id;
end;
$$;
revoke execute on function public.create_invoice_from_request(uuid, text) from public, anon;
grant execute on function public.create_invoice_from_request(uuid, text) to authenticated, service_role;
