-- Prezzo per il cliente sul sito (indicazione del negozio, 2026-12-06).
-- Tutti i prezzi mostrati sul sito sono IVA inclusa:
--   - Aversus, Mille Miglia, WP Wheels: il prezzo del listino, com'è;
--   - Brock, RC Design: il listino ha già l'IVA svizzera, com'è;
--   - tutti gli altri marchi (MTS Technik e Wheelforce compresi):
--     prezzo del listino (UVP brutto) + 22%.
-- Arrotondamento: CHF a 0.05, EUR al centesimo; poi il cambio CHF/EUR
-- come sempre (stesse formule di convert_price).
--
-- Cambia solo ciò che vede il cliente:
--   - catalog_priced: ordinamento e filtro per prezzo del catalogo e
--     prezzo massimo dei filtri (catalog_search e catalog_facets la usano);
--   - create_request: il prezzo "visto" salvato in ogni riga della
--     richiesta (display_price, quello delle email).
-- Prezzi del listino, prezzi d'acquisto e pannello /admin restano come
-- sono: products, product_variants, catalogo_* e request_items.unit_price
-- non cambiano. Le due funzioni sono copiate dalle migrazioni
-- 20261206160000_catalogo_precalcolato.sql e 20261205120000_lingue_e_valuta.sql,
-- con il solo calcolo del prezzo cambiato.
--
-- La stessa regola è in api/_lib/prezzi.js (schede e catalogo del sito):
-- se cambiano i marchi o la percentuale, cambiarli in entrambi i posti.
-- Per tornare indietro: supabase/annulla/20261206180000_prezzo_cliente.sql.

-- Senza "set search_path" perché Postgres la possa incorporare nella query
-- che legge tutto il catalogo (catalog_priced): per questo ogni funzione è
-- scritta con lo schema (pg_catalog.*).
create or replace function public.prezzo_cliente(p_price numeric, p_brand text, p_currency text)
returns numeric language sql immutable parallel safe as $$
  select case
    when p_price is null then null
    when pg_catalog.translate(pg_catalog.lower(coalesce(p_brand, '')), ' -_./', '')
         in ('aversus', 'millemiglia', 'wpwheels', 'brock', 'rcdesign') then p_price
    when p_currency = 'CHF' then pg_catalog.round(p_price * 1.22 * 20) / 20
    else pg_catalog.round(p_price * 1.22, 2)
  end;
$$;
revoke execute on function public.prezzo_cliente(numeric, text, text) from public, anon, authenticated;
grant execute on function public.prezzo_cliente(numeric, text, text) to service_role;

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
  ),
  -- prezzo per il cliente: quello del listino o listino + 22%, secondo la marca
  c as (
    select r.*, public.prezzo_cliente(r.raw, r.brand, r.currency) as cliente from r
  )
  select c.id, c.lname, c.badge, c.top_sort, c.sub_sort, c.has_img,
         case
           when c.cliente is null then null
           when c.currency = p_currency or p_rate is null or p_rate <= 0 then c.cliente
           when c.currency = 'EUR' and p_currency = 'CHF' then round(c.cliente * p_rate * 20) / 20
           when c.currency = 'CHF' and p_currency = 'EUR' then round(c.cliente / p_rate, 2)
           else c.cliente
         end,
         c.brand, c.availability
  from c;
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
            -- prezzo visto dal cliente: listino o listino + 22% secondo la marca, poi il cambio
            case when v_prod.price_visible and v_cur is not null
                 then public.convert_price(public.prezzo_cliente(v_price, v_prod.brand, v_prod.currency),
                                           v_prod.currency, v_cur, p_rate) end,
            case when v_prod.price_visible then v_cur end);
  end loop;

  return query select v_req.id, v_req.number;
end;
$$;
