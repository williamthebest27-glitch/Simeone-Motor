-- Categorie con numero di prodotti e di sottocategorie, per il pannello.
create view public.category_overview with (security_invoker = true) as
select
  c.*,
  (select count(*)::int from public.products p where p.category_id = c.id) as product_count,
  (select count(*)::int from public.products p where p.category_id = c.id and p.status = 'published') as published_count,
  (select count(*)::int from public.categories s where s.parent_id = c.id) as child_count
from public.categories c;

revoke all on public.category_overview from anon;
grant select on public.category_overview to authenticated;
