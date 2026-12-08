-- Annulla gli sconti sulle fatture (migrazione 20261208160000_sconti_fatture.sql).
-- Rimette public.invoice_totals senza sconto (copiata da
-- 20261206120000_gestionale_fatture.sql).
--
-- ATTENZIONE: va usato solo se nessuna fattura ha righe con sconto,
-- altrimenti al primo salvataggio quelle righe perderebbero lo sconto e il
-- totale cambierebbe. Controllo prima di usarlo:
--   select id, number, status from public.invoices
--    where exists (select 1 from jsonb_array_elements(lines) e where e ? 'discount');
--
-- Prima va rimesso il pannello com'era (fatture.ts, InvoiceEditor.tsx,
-- InvoicePrint.tsx senza la colonna «Sconto»), poi questo file.
--
-- Non è una migrazione (questa cartella non viene eseguita da Supabase).
-- Per usarlo online: copiarlo in supabase/migrations/<data>_annulla_sconti_fatture.sql
-- e pubblicarlo con "npx supabase db push --linked".
begin;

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

commit;
