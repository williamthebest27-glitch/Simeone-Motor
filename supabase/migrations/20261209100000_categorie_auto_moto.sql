-- Auto o moto per categoria (2026-12-09).
-- Sul sito, nel catalogo, la scelta «Auto / Moto» del riquadro «Cerca per
-- veicolo» vale per tutto il catalogo: prodotti, reparti, marche e filtri
-- tecnici mostrano solo ciò che serve a quel tipo di veicolo.
-- Ogni categoria dice per quale tipo è:
--   'auto'  → solo con «Auto»   (predefinito: quasi tutto il catalogo)
--   'moto'  → solo con «Moto»   (es. Scarichi moto)
--   'tutti' → con entrambi      (es. Marmitte sportive, che contiene scarichi
--                                auto e moto)
-- Abbigliamento e gadget resta 'auto': sono articoli di marchi di cerchi
-- (JR Wheels, Concaver, MTS Technik), fuori posto tra le moto.
-- I prodotti seguono la loro categoria. Si cambia dal pannello
-- (Categorie → modifica). Se la copia del catalogo non ha ancora questo
-- dato, il sito tratta la categoria come 'tutti' (nessun prodotto sparisce).
-- Per tornare indietro: drop view public.category_overview; alter table public.categories
-- drop column vehicle_type; poi ricreare la vista come in 20261205120000_lingue_e_valuta.sql.

alter table public.categories
  add column vehicle_type text not null default 'auto' check (vehicle_type in ('auto', 'moto', 'tutti'));

update public.categories set vehicle_type = 'moto' where slug = 'scarichi-moto';
-- la categoria principale delle marmitte raccoglie sia scarichi auto sia moto
update public.categories set vehicle_type = 'tutti' where slug = 'marmitte';

-- la vista del pannello elenca le colonne di categories al momento della
-- creazione (c.*): va ricreata perché comprenda vehicle_type
drop view public.category_overview;
create view public.category_overview with (security_invoker = true) as
select
  c.*,
  (select count(*)::int from public.products p where p.category_id = c.id) as product_count,
  (select count(*)::int from public.products p where p.category_id = c.id and p.status = 'published') as published_count,
  (select count(*)::int from public.categories s where s.parent_id = c.id) as child_count
from public.categories c;
revoke all on public.category_overview from anon;
grant select on public.category_overview to authenticated;
