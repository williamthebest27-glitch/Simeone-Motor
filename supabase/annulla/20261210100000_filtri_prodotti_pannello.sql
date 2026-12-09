-- Annulla 20261210100000_filtri_prodotti_pannello.sql:
-- toglie le funzioni dei filtri e la colonna supplier dalla vista.
-- Dopo, il pannello va riportato alla versione precedente.

drop function if exists public.admin_filtri_prodotti(uuid, text);
drop function if exists public.admin_prodotti(text, text, jsonb);

-- una vista non perde colonne con "create or replace": va ricreata
drop view if exists public.product_overview;
create view public.product_overview with (security_invoker = true) as
select
  p.id, p.name, p.slug, p.sku, p.brand, p.status, p.availability, p.badge,
  p.currency, p.price, p.price_visible, p.quantity, p.category_id,
  c.name as category_name, c.slug as category_slug,
  p.created_at, p.updated_at, p.published_at,
  img.storage_path as image_path,
  coalesce(v.variant_count, 0) as variant_count,
  v.price_min, v.price_max,
  coalesce(v.price_min, p.price) as display_price,
  lower(p.name || ' ' || coalesce(p.sku, '') || ' ' || p.brand || ' ' || coalesce(v.skus, '')) as search_text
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
revoke all on public.product_overview from anon;
grant select on public.product_overview to authenticated;
