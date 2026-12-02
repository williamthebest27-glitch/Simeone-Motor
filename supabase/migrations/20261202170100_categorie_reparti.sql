-- ============================================================
-- Categorie iniziali: gli 11 reparti già presenti sul sito
-- (stessi slug dei pulsanti data-jump della sezione catalogo).
-- I reparti senza prodotti pubblicati non compaiono nei filtri
-- del catalogo pubblico.
--
-- "Cerchi in lega" ha i campi tecnici usati dal listino Aversus:
--   scope product → un valore per prodotto (colore, finitura)
--   scope variant → un valore per ogni misura (diametro, canale…)
-- ============================================================
insert into public.categories (name, slug, description, sort_order, spec_fields) values
  ('Cerchi in lega', 'cerchi', 'Cerchi in lega per auto sportive e di serie, in tutte le misure e forature.', 10,
   '[
      {"key":"colore",        "label":"Colore",        "unit":"",   "type":"text",   "scope":"product", "filterable":true},
      {"key":"finitura",      "label":"Finitura",      "unit":"",   "type":"text",   "scope":"product", "filterable":false},
      {"key":"diametro",      "label":"Diametro",      "unit":"\"", "type":"number", "scope":"variant", "filterable":true},
      {"key":"larghezza",     "label":"Canale",        "unit":"J",  "type":"number", "scope":"variant", "filterable":true},
      {"key":"foratura",      "label":"Foratura",      "unit":"",   "type":"text",   "scope":"variant", "filterable":true},
      {"key":"et",            "label":"ET (offset)",   "unit":"mm", "type":"number", "scope":"variant", "filterable":false},
      {"key":"foro_centrale", "label":"Foro centrale", "unit":"mm", "type":"number", "scope":"variant", "filterable":false},
      {"key":"peso",          "label":"Peso",          "unit":"kg", "type":"number", "scope":"variant", "filterable":false}
    ]'::jsonb),
  ('Marmitte sportive',     'marmitte',      'Impianti di scarico, cat-back, downpipe e terminali.', 20, '[]'::jsonb),
  ('Chip tuning',           'chip',          'Rimappature centralina e moduli aggiuntivi.', 30, '[]'::jsonb),
  ('Pneumatici',            'pneumatici',    'Pneumatici estivi, invernali e 4 stagioni.', 40, '[]'::jsonb),
  ('Ricambi auto',          'ricambi',       'Ricambi OEM e aftermarket.', 50, '[]'::jsonb),
  ('Assetti sportivi',      'assetti',       'Molle, ammortizzatori, assetti a ghiera e accessori per sospensioni.', 60, '[]'::jsonb),
  ('Freni',                 'freni',         'Kit freni, dischi e pastiglie.', 70, '[]'::jsonb),
  ('Carrozzeria',           'carrozzeria',   'Body kit, splitter, spoiler e minigonne.', 80, '[]'::jsonb),
  ('Interni',               'interni',       'Sedili, volanti, pedaliere e rivestimenti.', 90, '[]'::jsonb),
  ('Illuminazione',         'illuminazione', 'Fari, kit LED e luci diurne.', 100, '[]'::jsonb),
  ('Accessori performance', 'accessori',     'Prese d''aria, intercooler, catch tank e accessori.', 110, '[]'::jsonb)
on conflict (slug) do nothing;
