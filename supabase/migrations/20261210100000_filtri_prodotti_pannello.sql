-- ============================================================
-- Pannello, elenco prodotti: ricerca per filtri più completa.
--   1) product_overview: nuova colonna supplier (listino di origine,
--      products.source->>'supplier'), in fondo alla vista
--   2) admin_prodotti(): l'elenco prodotti con i filtri che PostgREST
--      da solo non sa esprimere (veicolo compatibile, misure e
--      caratteristiche di prodotto o varianti). Sopra il pannello
--      aggiunge i soliti filtri, l'ordinamento e la paginazione.
--   3) admin_filtri_prodotti(): i valori dei menu con il numero di
--      prodotti: marche, fornitori, marche e modelli di veicolo,
--      valori dei campi tecnici della categoria scelta.
-- Le due funzioni rispondono solo agli utenti del pannello (is_admin).
-- Annullare: supabase/annulla/20261210100000_filtri_prodotti_pannello.sql
-- ============================================================

-- ---------- 1) vista: + supplier ----------
create or replace view public.product_overview with (security_invoker = true) as
select
  p.id, p.name, p.slug, p.sku, p.brand, p.status, p.availability, p.badge,
  p.currency, p.price, p.price_visible, p.quantity, p.category_id,
  c.name as category_name, c.slug as category_slug,
  p.created_at, p.updated_at, p.published_at,
  img.storage_path as image_path,
  coalesce(v.variant_count, 0) as variant_count,
  v.price_min, v.price_max,
  coalesce(v.price_min, p.price) as display_price,
  lower(p.name || ' ' || coalesce(p.sku, '') || ' ' || p.brand || ' ' || coalesce(v.skus, '')) as search_text,
  p.source ->> 'supplier' as supplier
from public.products p
join public.categories c on c.id = p.category_id
left join lateral (
  select i.storage_path from public.product_images i
  where i.product_id = p.id
  order by i.is_primary desc, i.sort_order, i.created_at
  limit 1
) img on true
left join lateral (
  select count(*)::int as variant_count, min(pv.price) as price_min, max(pv.price) as price_max,
         string_agg(pv.sku, ' ') as skus
  from public.product_variants pv
  where pv.product_id = p.id and pv.active
) v on true;

-- ---------- 2) elenco con filtri per veicolo e caratteristiche ----------
-- p_attrs: { "diametro": ["20"], "foratura": ["5x112"] } — più valori
-- della stessa chiave = uno qualsiasi; chiavi diverse = tutte.
-- Le varianti contano anche se disattivate: nel pannello serve trovare
-- il prodotto, non solo ciò che è sul sito.
-- security definer + controllo is_admin() una volta sola: con le RLS
-- riga per riga (centinaia di migliaia di compatibilità e varianti)
-- la stessa ricerca impiegava secondi.
create or replace function public.admin_prodotti(p_make text default null, p_model text default null, p_attrs jsonb default null)
returns setof public.product_overview
language sql stable security definer
set search_path = ''
as $$
  select o.*
  from public.product_overview o
  where (select public.is_admin())
    and (p_make is null or exists (
          select 1
          from public.product_fitments f
          join public.vehicles v on v.id = f.vehicle_id
          where f.product_id = o.id
            and v.make_slug = p_make
            and (p_model is null or v.model_slug = p_model)))
    and (p_attrs is null or p_attrs = '{}'::jsonb or exists (
          select 1
          from public.products p
          where p.id = o.id
            and (exists (select 1 from public.product_variants pv
                         where pv.product_id = p.id
                           and public.attrs_match(pv.attributes, p.attributes, p_attrs))
                 or (not exists (select 1 from public.product_variants pv where pv.product_id = p.id)
                     and public.attrs_match('{}'::jsonb, p.attributes, p_attrs)))));
$$;
revoke all on function public.admin_prodotti(text, text, jsonb) from public, anon;
grant execute on function public.admin_prodotti(text, text, jsonb) to authenticated;

-- ---------- 3) valori dei menu dei filtri ----------
-- p_category: categoria scelta (con le sue sottocategorie); null = tutte.
-- p_make: marca di veicolo scelta, per l'elenco dei suoi modelli.
-- Risultato (null se chi chiama non è un admin):
--   { brands:[{v,n}], suppliers:[{v,n}], makes:[{v,label,n}],
--     models:[{v,label,n}], attrs:{ chiave:[{v,n}] } }
-- n = numero di prodotti. attrs solo con una categoria scelta: i suoi
-- campi tecnici (di prodotto o di variante, secondo il campo); gli
-- elenchi "5x108, 5x112" contano ogni valore.
create or replace function public.admin_filtri_prodotti(p_category uuid default null, p_make text default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with cats as (
    select c.id from public.categories c
    where p_category is null or c.id = p_category or c.parent_id = p_category
  ), prods as (
    select p.id, p.brand, p.source ->> 'supplier' as supplier, p.attributes
    from public.products p
    where p.category_id in (select id from cats)
  ), campi as (
    select f ->> 'key' as key, coalesce(f ->> 'scope', 'product') = 'variant' as per_variante
    from public.categories c
    cross join lateral pg_catalog.jsonb_array_elements(c.spec_fields) f
    where c.id = p_category and coalesce(f ->> 'key', '') <> ''
  ), grezzi as (
    select e.key, e.raw, p.id as product_id
    from prods p
    join public.product_variants pv on pv.product_id = p.id
    cross join lateral pg_catalog.jsonb_each_text(pv.attributes) as e(key, raw)
    where e.key in (select key from campi where per_variante)
    union all
    select e.key, e.raw, p.id
    from prods p
    cross join lateral pg_catalog.jsonb_each_text(p.attributes) as e(key, raw)
    where e.key in (select key from campi where not per_variante)
  ), valori as (
    select g.key, x.val, count(distinct g.product_id)::int as n
    from grezzi g
    cross join lateral pg_catalog.unnest(
      case when g.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale')
        then pg_catalog.string_to_array(g.raw, ', ') else array[g.raw] end
    ) as x(val)
    where coalesce(x.val, '') <> ''
    group by g.key, x.val
  ), veicoli as (
    select v.make_slug, v.make, v.model_slug, v.model, f.product_id
    from public.product_fitments f
    join public.vehicles v on v.id = f.vehicle_id
    where f.product_id in (select id from prods)
  )
  select case when not (select public.is_admin()) then null else pg_catalog.jsonb_build_object(
    'brands', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('v', b.brand, 'n', b.n) order by pg_catalog.lower(b.brand))
      from (select brand, count(*)::int as n from prods where brand <> '' group by brand) b), '[]'::jsonb),
    'suppliers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('v', s.supplier, 'n', s.n) order by pg_catalog.lower(s.supplier))
      from (select supplier, count(*)::int as n from prods where coalesce(supplier, '') <> '' group by supplier) s), '[]'::jsonb),
    'makes', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('v', m.make_slug, 'label', m.make, 'n', m.n) order by pg_catalog.lower(m.make))
      from (select make_slug, min(make) as make, count(distinct product_id)::int as n from veicoli group by make_slug) m), '[]'::jsonb),
    'models', case when p_make is null then '[]'::jsonb else coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('v', m.model_slug, 'label', m.model, 'n', m.n) order by pg_catalog.lower(m.model))
      from (select model_slug, min(model) as model, count(distinct product_id)::int as n
            from veicoli where make_slug = p_make group by model_slug) m), '[]'::jsonb) end,
    'attrs', coalesce((
      select pg_catalog.jsonb_object_agg(a.key, a.vals)
      from (select key, pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('v', val, 'n', n) order by val) as vals
            from valori group by key) a), '{}'::jsonb)
  ) end;
$$;
revoke all on function public.admin_filtri_prodotti(uuid, text) from public, anon;
grant execute on function public.admin_filtri_prodotti(uuid, text) to authenticated;
