-- ============================================================
-- Filtri del catalogo più veloci (catalog_facets).
--
-- In produzione /api/catalogo?facets=1 andava a volte in errore 500:
-- Postgres annullava la query dopo 8 s (statement_timeout del ruolo
-- authenticator, code 57014). Bastavano 3-4 calcoli dei filtri in
-- parallelo (per esempio subito dopo un deploy, a cache vuota, una
-- lingua/valuta per richiesta) e rallentava anche /api/veicoli.
--
-- Causa: dentro la funzione il planner stima 1000 righe per
-- catalog_base (ne restituisce ~10 000) e unisce i campi filtrabili
-- alle varianti con un nested loop: jsonb_each veniva eseguito
-- varianti × campi volte (~390 000) invece di una volta per variante.
--
-- Cosa cambia (stesso risultato, verificato su 8 combinazioni di
-- lingua, categoria, ricerca, veicolo e offerte):
--   1) i campi filtrabili si confrontano con un array calcolato una
--      volta sola, senza join;
--   2) i doppioni (stesso valore su più varianti dello stesso
--      prodotto) si tolgono prima di dividere gli elenchi;
--   3) il conteggio dei prodotti per valore usa due aggregazioni hash
--      al posto di count(distinct), che ordinava ~190 000 righe;
--   4) gli insiemi usati più volte sono materializzati.
-- In locale (9 700 prodotti, 48 700 varianti): da ~1,7 s a ~0,6 s
-- senza filtri, da ~0,9 s a ~0,35 s nei cerchi.
-- Firma e permessi invariati: resta eseguibile solo dalla service role.
-- ============================================================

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
$$;

revoke execute on function
  public.catalog_facets(text, text, text, text, text, bigint, boolean, text, numeric)
from public, anon, authenticated;

grant execute on function
  public.catalog_facets(text, text, text, text, text, bigint, boolean, text, numeric)
to service_role;
