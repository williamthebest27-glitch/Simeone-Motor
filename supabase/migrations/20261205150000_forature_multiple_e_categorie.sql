-- ============================================================
-- Listini wheeltrade (JR Wheels, Concaver, Vesser), TWG (Bola,
-- Judd, 2Forge) e listino prezzi MTS:
--   1) nuove categorie: Abbigliamento e gadget, Ammortizzatori,
--      Ricambi per assetti (nessuna categoria esistente cambia)
--   2) filtri con valori multipli: un cerchio da forare ha più
--      forature ("5x108, 5x110, 5x112"), un set misto più diametri
--      o canali ("19, 20"). Il filtro "5x112" deve trovarlo e la
--      lista dei filtri deve mostrare ogni foratura separata.
-- Le funzioni restano eseguibili solo dalla service role.
-- ============================================================

-- ---------- 1) categorie ----------
insert into public.categories (parent_id, name, slug, description, sort_order, spec_fields, translations)
select p.id, v.name, v.slug, v.description, v.sort_order, v.spec_fields::jsonb, v.translations::jsonb
from (values
  ('assetti', 'Ammortizzatori', 'ammortizzatori',
   'Ammortizzatori sportivi e regolabili, in set completo o per singolo asse.', 60,
   '[{"key":"asse","label":"Fornitura","labels":{"de":"Lieferumfang","fr":"Fourniture","en":"Supply"},"unit":"","type":"text","scope":"variant","filterable":true}]',
   '{"de":{"name":"Stossdämpfer","description":"Sport- und einstellbare Stossdämpfer, als Komplettsatz oder für eine Achse."},"fr":{"name":"Amortisseurs","description":"Amortisseurs sport et réglables, en kit complet ou par essieu."},"en":{"name":"Shock absorbers","description":"Sports and adjustable shock absorbers, as a complete set or per axle."}}'),
  ('assetti', 'Ricambi per assetti', 'ricambi-assetti',
   'Molle, piattelli, regolatori di altezza, boccole, tamponi e altri ricambi per assetti MTS Technik.', 70, '[]',
   '{"de":{"name":"Fahrwerksersatzteile","description":"Federn, Federteller, Höhenverstellungen, Buchsen, Anschlagpuffer und weitere Ersatzteile für MTS Technik Fahrwerke."},"fr":{"name":"Pièces de suspension","description":"Ressorts, coupelles, réglages de hauteur, douilles, butées et autres pièces pour suspensions MTS Technik."},"en":{"name":"Suspension spare parts","description":"Springs, spring caps, ride height adjusters, sleeves, bump stops and other spare parts for MTS Technik suspensions."}}')
) as v(parent_slug, name, slug, description, sort_order, spec_fields, translations)
join public.categories p on p.slug = v.parent_slug
on conflict (slug) do nothing;

insert into public.categories (name, slug, description, sort_order, spec_fields, translations) values
  ('Abbigliamento e gadget', 'abbigliamento-gadget',
   'Abbigliamento, gadget e materiale promozionale ufficiale dei marchi.', 120,
   '[{"key":"taglia","label":"Taglia","labels":{"de":"Grösse","fr":"Taille","en":"Size"},"unit":"","type":"text","scope":"variant","filterable":true}]'::jsonb,
   '{"de":{"name":"Bekleidung & Merchandise","description":"Offizielle Bekleidung, Merchandise und Werbematerial der Marken."},"fr":{"name":"Vêtements et goodies","description":"Vêtements, goodies et matériel promotionnel officiels des marques."},"en":{"name":"Apparel & merchandise","description":"Official apparel, merchandise and promotional material from the brands."}}'::jsonb)
on conflict (slug) do nothing;

-- ---------- 2) filtri con valori multipli ----------
-- Attributi che possono contenere un elenco "a, b, c" (separatore ", ").
-- Gli altri (colore, serie, asse, taglia…) restano a confronto esatto:
-- una finitura come "Argento, frontale diamantato" non va divisa.
create or replace function public.attrs_match(p_variant jsonb, p_product jsonb, p_filter jsonb)
returns boolean language sql immutable as $$
  select not exists (
    select 1 from pg_catalog.jsonb_each(coalesce(p_filter, '{}'::jsonb)) f
    where pg_catalog.jsonb_typeof(f.value) = 'array' and pg_catalog.jsonb_array_length(f.value) > 0
      and not (
        case when f.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale')
          then pg_catalog.string_to_array(coalesce(p_variant ->> f.key, p_product ->> f.key, ''), ', ')
               operator(pg_catalog.&&) array(select pg_catalog.jsonb_array_elements_text(f.value))
          else coalesce(p_variant ->> f.key, p_product ->> f.key, '')
               in (select pg_catalog.jsonb_array_elements_text(f.value))
        end)
  );
$$;

create or replace function public.catalog_facets(
  p_lang     text    default 'it',
  p_category text    default null,
  p_q        text    default null,
  p_make     text    default null,
  p_model    text    default null,
  p_vehicle  bigint  default null,
  p_sale     boolean default false,
  p_currency text    default 'CHF',
  p_rate     numeric default null)
returns jsonb language sql stable set search_path = '' as $$
  with allcat as (
    select * from public.catalog_base(p_lang, null, p_q, p_make, p_model, p_vehicle, p_sale)
  ),
  b as (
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
  vals0 as (
    select a.key, a.value #>> '{}' as val,
           coalesce(p.translations -> p_lang -> 'attributes' ->> a.key, a.value #>> '{}') as label, p.id as pid
    from b join public.products p on p.id = b.id, jsonb_each(p.attributes) a
    where a.key in (select key from keys)
    union all
    select a.key, a.value #>> '{}',
           coalesce(v.translations -> p_lang -> 'attributes' ->> a.key, a.value #>> '{}'), v.product_id
    from b join public.product_variants v on v.product_id = b.id and v.active, jsonb_each(v.attributes) a
    where a.key in (select key from keys)
  ),
  -- un elenco "5x108, 5x110" conta come due valori distinti
  vals as (
    select v0.key, s.val, coalesce(s.lab, s.val) as label, v0.pid
    from vals0 v0,
         lateral unnest(
           case when v0.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale') then string_to_array(v0.val, ', ') else array[v0.val] end,
           case when v0.key in ('foratura', 'diametro', 'larghezza', 'foro_centrale') then string_to_array(v0.label, ', ') else array[v0.label] end
         ) as s(val, lab)
  ),
  attr as (
    select key, val, min(label) as label, count(distinct pid) as n
    from vals where coalesce(val, '') <> '' group by key, val
  ),
  cats as (
    select slug, sum(n) as n from (
      select category_slug as slug, count(*) as n from allcat group by 1
      union all
      select parent_slug, count(*) from allcat where parent_slug is not null group by 1
    ) x group by slug
  ),
  prods as (select p.brand, p.availability, p.badge from b join public.products p on p.id = b.id)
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
$$;

revoke execute on function
  public.attrs_match(jsonb, jsonb, jsonb),
  public.catalog_facets(text, text, text, text, text, bigint, boolean, text, numeric)
from public, anon, authenticated;

grant execute on function
  public.attrs_match(jsonb, jsonb, jsonb),
  public.catalog_facets(text, text, text, text, text, bigint, boolean, text, numeric)
to service_role;
