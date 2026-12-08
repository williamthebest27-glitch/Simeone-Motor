-- Sconti sulle fatture (2026-12-08).
-- Ogni riga può avere uno sconto in percentuale (chiave "discount", da 0
-- a 100, due decimali):
--   importo riga = round(quantità × prezzo × (100 − sconto) / 100, 2)
-- L'IVA si calcola come prima sugli importi già scontati, per aliquota.
-- Uno sconto in importo fisso resta una riga con prezzo negativo.
--
-- Righe senza sconto: normalizzate esattamente come prima (la chiave
-- "discount" compare solo se lo sconto è maggiore di zero), così le
-- fatture già emesse o pagate non cambiano di un centesimo e il controllo
-- «righe di una fattura pagata» del trigger non scatta.
-- Unica differenza da 20261206120000_gestionale_fatture.sql: lo sconto.
-- Per tornare indietro: supabase/annulla/20261208160000_sconti_fatture.sql.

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
  v_d    numeric;
  v_obj  jsonb;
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
      v_d := coalesce((v_line ->> 'discount')::numeric, 0);
    exception when others then
      raise exception 'Riga %: quantità, prezzo, sconto e IVA devono essere numeri', v_i using errcode = 'P0001';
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
    v_d := round(v_d, 2);
    if v_d < 0 or v_d > 100 then
      raise exception 'Riga %: lo sconto va da 0 a 100%%', v_i using errcode = 'P0001';
    end if;
    v_obj := jsonb_build_object(
      'description', v_desc,
      'quantity', round(v_q, 3),
      'unit_price', round(v_p, 2),
      'vat_rate', round(v_r, 2)
    );
    if v_d > 0 then
      v_obj := v_obj || jsonb_build_object('discount', v_d);
    end if;
    v_out := v_out || jsonb_build_array(v_obj);
  end loop;

  lines := v_out;

  with l as (
    select round((e ->> 'quantity')::numeric * (e ->> 'unit_price')::numeric
                 * (100 - coalesce((e ->> 'discount')::numeric, 0)) / 100, 2) as amount,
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
