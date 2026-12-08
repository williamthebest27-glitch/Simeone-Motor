-- ============================================================
-- Listini Aerotechnik (scarichi Remus per auto e per moto):
-- due sottocategorie di "Marmitte sportive" con i loro filtri.
--   tipo          cat-back, GPF-back, silenziatore, terminali…
--   materiale     acciaio inox, titanio, carbonio… (solo moto)
--   omologazione  omologato / solo uso in pista      (solo moto)
-- Nessuna categoria esistente cambia.
-- ============================================================

insert into public.categories (parent_id, name, slug, description, sort_order, spec_fields, translations)
select p.id, v.name, v.slug, v.description, v.sort_order, v.spec_fields::jsonb, v.translations::jsonb
from (values
  ('marmitte', 'Scarichi auto', 'scarichi-auto',
   'Impianti di scarico sportivi, cat-back, GPF-back, silenziatori e terminali per auto.', 10,
   '[{"key":"tipo","label":"Tipo","labels":{"de":"Typ","fr":"Type","en":"Type"},"unit":"","type":"text","scope":"product","filterable":true}]',
   '{"de":{"name":"Auspuffanlagen Auto","description":"Sportauspuffanlagen, Cat-Back, GPF-Back, Schalldämpfer und Endrohre für Autos."},"fr":{"name":"Échappements auto","description":"Lignes d''échappement sport, cat-back, GPF-back, silencieux et embouts pour voitures."},"en":{"name":"Car exhausts","description":"Sports exhaust systems, cat-back, GPF-back, silencers and tailpipes for cars."}}'),
  ('marmitte', 'Scarichi moto', 'scarichi-moto',
   'Silenziatori slip-on, impianti completi, collettori e raccordi per moto e scooter.', 20,
   '[{"key":"tipo","label":"Tipo","labels":{"de":"Typ","fr":"Type","en":"Type"},"unit":"","type":"text","scope":"product","filterable":true},{"key":"materiale","label":"Materiale","labels":{"de":"Material","fr":"Matériau","en":"Material"},"unit":"","type":"text","scope":"product","filterable":true},{"key":"omologazione","label":"Omologazione","labels":{"de":"Zulassung","fr":"Homologation","en":"Approval"},"unit":"","type":"text","scope":"product","filterable":true}]',
   '{"de":{"name":"Auspuffanlagen Motorrad","description":"Slip-on-Schalldämpfer, Komplettanlagen, Krümmer und Verbindungsrohre für Motorräder und Roller."},"fr":{"name":"Échappements moto","description":"Silencieux slip-on, lignes complètes, collecteurs et raccords pour motos et scooters."},"en":{"name":"Motorcycle exhausts","description":"Slip-on silencers, complete systems, headers and link pipes for motorcycles and scooters."}}')
) as v(parent_slug, name, slug, description, sort_order, spec_fields, translations)
join public.categories p on p.slug = v.parent_slug
on conflict (slug) do nothing;
