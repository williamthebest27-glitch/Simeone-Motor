-- Annulla il catalogo precalcolato (migrazione 20261206160000).
-- Rimette le funzioni del catalogo come erano prima (definizioni salvate
-- il 2026-12-06 prima della modifica), toglie trigger, compiti programmati
-- e tabelle compatte. I dati del catalogo (prodotti, varianti, foto,
-- compatibilità) non vengono toccati.
--
-- Non è una migrazione (questa cartella non viene eseguita da Supabase).
-- Per usarlo online: copiarlo in supabase/migrations/<data>_annulla_catalogo_precalcolato.sql
-- e pubblicarlo con "npx supabase db push --linked". Provato in locale il 2026-12-06:
-- dopo l'annullamento le funzioni erano identiche, carattere per carattere, a quelle di prima.
begin;
set local check_function_bodies = off;
select cron.unschedule(jobid) from cron.job where jobname in ('catalogo-coda', 'ricostruisci-catalogo');
drop trigger if exists catalogo_ins on public.products;
drop trigger if exists catalogo_upd on public.products;
drop trigger if exists catalogo_del on public.products;
drop trigger if exists catalogo_ins on public.product_variants;
drop trigger if exists catalogo_upd on public.product_variants;
drop trigger if exists catalogo_del on public.product_variants;
drop trigger if exists catalogo_ins on public.product_images;
drop trigger if exists catalogo_upd on public.product_images;
drop trigger if exists catalogo_del on public.product_images;
drop trigger if exists catalogo_ins on public.product_fitments;
drop trigger if exists catalogo_upd on public.product_fitments;
drop trigger if exists catalogo_del on public.product_fitments;
drop trigger if exists catalogo_campi on public.categories;

-- funzioni del catalogo come erano
CREATE OR REPLACE FUNCTION public.catalog_base(p_lang text, p_category text, p_q text, p_make text, p_model text, p_vehicle bigint, p_sale boolean)
 RETURNS TABLE(id uuid, category_slug text, parent_slug text, top_sort integer, sub_sort integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with words as (
    select array(select w from unnest(regexp_split_to_array(translate(lower(trim(coalesce(p_q, ''))), '×', 'x'), '\s+')) w
                 where w <> '') as w
  ),
  -- testo delle varianti, solo se si cerca qualcosa
  vtext as (
    select v.product_id, string_agg(concat_ws(' ', v.sku, v.label, v.attributes::text), ' ') as s
    from public.product_variants v
    where v.active and cardinality((select w from words)) > 0
    group by v.product_id
  ),
  fit as (
    select distinct f.product_id
    from public.product_fitments f
    where (p_vehicle is not null or p_make is not null)
      and f.vehicle_id in (
        select v.id from public.vehicles v
        where (p_vehicle is not null and v.id = p_vehicle)
           or (p_vehicle is null and v.make_slug = p_make and (p_model is null or v.model_slug = p_model)))
  )
  select p.id, c.slug, pc.slug,
         coalesce(pc.sort_order, c.sort_order), case when pc.id is null then 0 else c.sort_order end
  from public.products p
  join public.categories c on c.id = p.category_id and c.active
  left join public.categories pc on pc.id = c.parent_id
  cross join words
  left join vtext vt on vt.product_id = p.id
  where p.status = 'published'
    and (pc.id is null or pc.active)
    and (p_category is null or c.slug = p_category or pc.slug = p_category)
    and (not coalesce(p_sale, false) or p.badge in ('sale', 'clearance'))
    and ((p_vehicle is null and p_make is null) or p.id in (select product_id from fit))
    and (cardinality(words.w) = 0 or not exists (
          select 1 from unnest(words.w) w
          where strpos(translate(lower(concat_ws(' ',
                  p.name, p.translations -> p_lang ->> 'name', p.brand, p.sku,
                  coalesce(nullif(p.translations -> p_lang ->> 'short_description', ''), p.short_description),
                  p.attributes::text, vt.s)), '×', 'x'), w) = 0));
$function$;

CREATE OR REPLACE FUNCTION public.catalog_facets(p_lang text DEFAULT 'it'::text, p_category text DEFAULT NULL::text, p_q text DEFAULT NULL::text, p_make text DEFAULT NULL::text, p_model text DEFAULT NULL::text, p_vehicle bigint DEFAULT NULL::bigint, p_sale boolean DEFAULT false, p_currency text DEFAULT 'CHF'::text, p_rate numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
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
  raw as (
    select a.key, a.value #>> '{}' as val, p.translations -> p_lang -> 'attributes' ->> a.key as tl, p.id as pid
    from b join public.products p on p.id = b.id
         cross join lateral jsonb_each(p.attributes) a
    where a.key = any (array(select key from keys))
    union all
    select a.key, a.value #>> '{}', v.translations -> p_lang -> 'attributes' ->> a.key, v.product_id
    from b join public.product_variants v on v.product_id = b.id and v.active
         cross join lateral jsonb_each(v.attributes) a
    where a.key = any (array(select key from keys))
  ),
  -- le varianti di un prodotto ripetono spesso lo stesso valore: si
  -- tolgono i doppioni prima di dividere gli elenchi e contare
  vals0 as (select distinct key, val, coalesce(tl, val) as label, pid from raw),
  vals as (
    select v0.key, s.val, coalesce(s.lab, s.val) as label, v0.pid
    from vals0 v0,
         lateral unnest(
           case when v0.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale') then string_to_array(v0.val, ', ') else array[v0.val] end,
           case when v0.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale') then string_to_array(v0.label, ', ') else array[v0.label] end
         ) as s(val, lab)
  ),
  -- un prodotto per valore, poi il conteggio: due aggregazioni hash
  -- al posto di count(distinct), che ordinava tutte le righe
  per_prod as (
    select key, val, min(label) as label
    from vals where coalesce(val, '') <> '' group by key, val, pid
  ),
  attr as (select key, val, min(label) as label, count(*) as n from per_prod group by key, val),
  cats as (
    select slug, sum(n) as n from (
      select category_slug as slug, count(*) as n from allcat group by 1
      union all
      select parent_slug, count(*) from allcat where parent_slug is not null group by 1
    ) x group by slug
  ),
  prods as materialized (select p.brand, p.availability, p.badge from b join public.products p on p.id = b.id)
  select jsonb_build_object(
    'total', (select count(*) from b),
    'categories', (select coalesce(jsonb_object_agg(slug, n), '{}'::jsonb) from cats),
    'brands', (select coalesce(jsonb_agg(jsonb_build_object('value', brand, 'count', n) order by brand), '[]'::jsonb)
               from (select brand, count(*) as n from prods where brand <> '' group by brand) x),
    'availability', (select coalesce(jsonb_object_agg(av, n), '{}'::jsonb)
                     from (select availability::text as av, count(*) as n from prods group by 1) x),
    'attributes', (select coalesce(jsonb_object_agg(key, list), '{}'::jsonb)
                   from (select key, jsonb_agg(jsonb_build_object('value', val, 'label', label, 'count', n)) as list
                         from attr group by key) y),
    'sale', (select count(*) from prods where badge in ('sale', 'clearance')),
    'price_max', (select max(dprice) from public.catalog_priced(p_lang, p_category, p_q, p_make, p_model, p_vehicle,
                                                                p_sale, p_currency, p_rate, '{}'::jsonb)));
$function$;

CREATE OR REPLACE FUNCTION public.catalog_priced(p_lang text, p_category text, p_q text, p_make text, p_model text, p_vehicle bigint, p_sale boolean, p_currency text, p_rate numeric, p_attrs jsonb)
 RETURNS TABLE(id uuid, lname text, badge text, top_sort integer, sub_sort integer, has_img boolean, dprice numeric, brand text, availability text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with b as (
    select bb.*, p.price_visible, p.price, p.currency, p.attributes, p.badge, p.brand,
           p.availability::text as availability,
           lower(coalesce(nullif(p.translations -> p_lang ->> 'name', ''), p.name)) as lname
    from public.catalog_base(p_lang, p_category, p_q, p_make, p_model, p_vehicle, p_sale) bb
    join public.products p on p.id = bb.id
  ),
  nofilter as (select coalesce(p_attrs, '{}'::jsonb) = '{}'::jsonb as yes),
  vp as (
    select v.product_id, min(v.price) as vmin, count(*) as nmatch
    from public.product_variants v
    join b on b.id = v.product_id
    where v.active and ((select yes from nofilter) or public.attrs_match(v.attributes, b.attributes, p_attrs))
    group by v.product_id
  ),
  hasvar as (
    select distinct v.product_id from public.product_variants v
    where v.active and not (select yes from nofilter)
  ),
  img as (select distinct i.product_id from public.product_images i),
  r as (
    select b.*, case when b.price_visible then coalesce(vp.vmin, b.price) end as raw,
           (img.product_id is not null) as has_img
    from b
    left join vp on vp.product_id = b.id
    left join img on img.product_id = b.id
    where (select yes from nofilter)
       or vp.nmatch > 0
       or (b.id not in (select product_id from hasvar) and public.attrs_match('{}'::jsonb, b.attributes, p_attrs))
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
$function$;

CREATE OR REPLACE FUNCTION public.catalog_search(p_lang text DEFAULT 'it'::text, p_category text DEFAULT NULL::text, p_q text DEFAULT NULL::text, p_make text DEFAULT NULL::text, p_model text DEFAULT NULL::text, p_vehicle bigint DEFAULT NULL::bigint, p_brands text[] DEFAULT NULL::text[], p_avail text[] DEFAULT NULL::text[], p_attrs jsonb DEFAULT '{}'::jsonb, p_sale boolean DEFAULT false, p_price_max numeric DEFAULT NULL::numeric, p_currency text DEFAULT 'CHF'::text, p_rate numeric DEFAULT NULL::numeric, p_sort text DEFAULT 'rel'::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
  with h as (
    select * from public.catalog_priced(p_lang, p_category, p_q, p_make, p_model, p_vehicle, p_sale,
                                        p_currency, p_rate, p_attrs) f
    where (coalesce(cardinality(p_brands), 0) = 0 or f.brand = any (p_brands))
      and (coalesce(cardinality(p_avail), 0) = 0 or f.availability = any (p_avail))
      and (p_price_max is null or f.dprice is null or f.dprice <= p_price_max)
  ),
  page as (
    select id, row_number() over (order by
      case when p_sort = 'asc'  then dprice end asc  nulls last,
      case when p_sort = 'desc' then dprice end desc nulls last,
      case when p_sort = 'rel' and coalesce(trim(p_q), '') <> ''
           then case when strpos(lname, lower(trim(p_q))) > 0 then 0 else 1 end end,
      case when p_sort = 'rel' then case when has_img then 0 else 1 end end,
      case when p_sort = 'rel' then case when badge is not null then 0 else 1 end end,
      case when p_sort = 'rel' then top_sort end,
      case when p_sort = 'rel' then sub_sort end,
      lname, id) as rn
    from h
  )
  select jsonb_build_object(
    'total', (select count(*) from h),
    'ids', coalesce((select jsonb_agg(id order by rn) from page
                     where rn > greatest(p_offset, 0) and rn <= greatest(p_offset, 0) + least(greatest(p_limit, 1), 96)),
                    '[]'::jsonb));
$function$;

CREATE OR REPLACE FUNCTION public.catalog_stats()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
  with b as (select id from public.catalog_base('it', null, null, null, null, null, false))
  select jsonb_build_object(
    'products', (select count(*) from b),
    'variants', (select count(*) from public.product_variants v where v.active and v.product_id in (select id from b)),
    'vehicles', (select count(distinct f.vehicle_id) from public.product_fitments f where f.product_id in (select id from b)));
$function$;

CREATE OR REPLACE FUNCTION public.vehicle_engines(p_make text, p_model text)
 RETURNS TABLE(id bigint, make text, model text, engine text, type_code text, years text, year_from smallint, year_to smallint, power_kw smallint, power_hp smallint, ccm integer, body text, drive text, fuel text, engine_codes text, products bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select v.id, v.make, v.model, v.engine, v.type_code, v.years, v.year_from, v.year_to,
         v.power_kw, v.power_hp, v.ccm, v.body, v.drive, v.fuel, v.engine_codes, n.products
  from public.vehicles v
  join lateral (
    select count(distinct f.product_id) as products from public.product_fitments f
    join public.products p on p.id = f.product_id and p.status = 'published'
    where f.vehicle_id = v.id
  ) n on n.products > 0
  where v.make_slug = p_make and v.model_slug = p_model
  order by v.engine, v.year_from nulls last, v.power_kw nulls last, v.body;
$function$;

CREATE OR REPLACE FUNCTION public.vehicle_makes()
 RETURNS TABLE(slug text, name text, models bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with ok as (
    select distinct f.vehicle_id from public.product_fitments f
    join public.products p on p.id = f.product_id and p.status = 'published'
  )
  select v.make_slug, min(v.make), count(distinct v.model_slug)
  from public.vehicles v join ok on ok.vehicle_id = v.id
  group by v.make_slug
  order by min(v.make);
$function$;

CREATE OR REPLACE FUNCTION public.vehicle_models(p_make text)
 RETURNS TABLE(slug text, name text, year_from smallint, year_to smallint, engines bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select v.model_slug, min(v.model), min(v.year_from), max(v.year_to), count(*)
  from public.vehicles v
  where v.make_slug = p_make
    and exists (select 1 from public.product_fitments f
                join public.products p on p.id = f.product_id and p.status = 'published'
                where f.vehicle_id = v.id)
  group by v.model_slug
  order by min(v.model);
$function$;

drop function if exists public.catalogo_trg_prodotti(), public.catalogo_trg_varianti(), public.catalogo_trg_immagini(),
  public.catalogo_trg_compatibilita(), public.catalogo_trg_categorie(), public.catalogo_elabora_coda(),
  public.catalogo_ricostruisci(), public.catalogo_aggiorna_veicoli(bigint[]), public.catalogo_aggiorna_prodotti(uuid[]),
  public.catalogo_chiavi_filtrabili();
drop table if exists public.catalogo_testi, public.catalogo_filtri, public.catalogo_varianti, public.catalogo_prodotti,
  public.catalogo_veicoli, public.catalogo_coda, public.catalogo_coda_veicoli, public.catalogo_stato;
commit;
