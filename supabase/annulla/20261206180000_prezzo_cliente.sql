-- Annulla il prezzo per il cliente (migrazione 20261206180000_prezzo_cliente.sql).
-- Rimette catalog_priced e create_request come erano (copiate dalle
-- migrazioni 20261206160000_catalogo_precalcolato.sql e
-- 20261205120000_lingue_e_valuta.sql) e toglie public.prezzo_cliente.
-- Dopo, il sito ordina e filtra di nuovo sul prezzo del listino; va tolta
-- anche la regola in api/_lib/prezzi.js (prezzoCliente).
--
-- Non è una migrazione (questa cartella non viene eseguita da Supabase).
-- Per usarlo online: copiarlo in supabase/migrations/<data>_annulla_prezzo_cliente.sql
-- e pubblicarlo con "npx supabase db push --linked".
begin;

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

create or replace function public.create_request(
  p_customer_name text,
  p_email         text,
  p_phone         text,
  p_message       text,
  p_items         jsonb,
  p_source_url    text,
  p_ip_hash       text,
  p_user_agent    text,
  p_locale        text default 'it',
  p_currency      text default null,
  p_rate          numeric default null
)
returns table (id uuid, number text)
language plpgsql security definer set search_path = '' as $$
declare
  v_req   public.requests;
  v_item  jsonb;
  v_prod  public.products;
  v_var   public.product_variants;
  v_qty   integer;
  v_price numeric;
  v_loc   text := case when p_locale in ('it', 'de', 'fr', 'en') then p_locale else 'it' end;
  v_cur   text := case when p_currency in ('CHF', 'EUR') then p_currency else null end;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'items_invalid' using errcode = '22023';
  end if;

  insert into public.requests (customer_name, email, phone, message, privacy_consent_at, source_url, ip_hash, user_agent,
                               locale, display_currency, exchange_rate)
  values (btrim(p_customer_name), lower(btrim(p_email)), nullif(btrim(coalesce(p_phone, '')), ''),
          coalesce(btrim(p_message), ''), now(), p_source_url, p_ip_hash, left(p_user_agent, 400),
          v_loc, v_cur, case when p_rate > 0 then p_rate else null end)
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

    v_price := coalesce(v_var.price, v_prod.price);
    insert into public.request_items (request_id, product_id, variant_id, product_name, sku, variant_label,
                                      unit_price, currency, price_visible, quantity, display_price, display_currency)
    values (v_req.id, v_prod.id, v_var.id, v_prod.name, coalesce(v_var.sku, v_prod.sku), v_var.label,
            v_price, v_prod.currency, v_prod.price_visible, v_qty,
            case when v_prod.price_visible and v_cur is not null
                 then public.convert_price(v_price, v_prod.currency, v_cur, p_rate) end,
            case when v_prod.price_visible then v_cur end);
  end loop;

  return query select v_req.id, v_req.number;
end;
$$;

drop function public.prezzo_cliente(numeric, text, text);

commit;
