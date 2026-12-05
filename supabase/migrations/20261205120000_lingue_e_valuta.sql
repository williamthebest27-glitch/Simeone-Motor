-- ============================================================
-- Sito in quattro lingue (it, de, fr, en) e prezzi in CHF o EUR
-- secondo il paese del visitatore.
--   • translations: testi tradotti di categorie, prodotti e
--     varianti. L'italiano resta nelle colonne di sempre; le altre
--     lingue in { "de": {...}, "fr": {...}, "en": {...} }.
--     Una lingua mancante ricade sull'italiano.
--   • site_settings: cambio EUR→CHF (BCE) usato dal sito.
--   • richieste: lingua del cliente, valuta e cambio mostrati.
-- Nessun dato esistente viene cancellato.
-- ============================================================

-- ---------- traduzioni ----------
alter table public.categories
  add column translations jsonb not null default '{}'::jsonb
  check (jsonb_typeof(translations) = 'object');
alter table public.products
  add column translations jsonb not null default '{}'::jsonb
  check (jsonb_typeof(translations) = 'object');
alter table public.product_variants
  add column translations jsonb not null default '{}'::jsonb
  check (jsonb_typeof(translations) = 'object');

-- la vista del pannello espande c.* al momento della creazione:
-- va ricreata perché includa la nuova colonna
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

-- ---------- impostazioni del sito (cambio valuta) ----------
create table public.site_settings (
  key        text primary key check (key ~ '^[a-z0-9_]+$'),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
grant all on public.site_settings to service_role;
grant select on public.site_settings to authenticated;
create policy "admin legge impostazioni" on public.site_settings
  for select to authenticated using (public.is_admin());

-- ---------- richieste: lingua e valuta del cliente ----------
alter table public.requests
  add column locale text not null default 'it' check (locale in ('it', 'de', 'fr', 'en')),
  add column display_currency text check (display_currency in ('CHF', 'EUR')),
  add column exchange_rate numeric(12, 6) check (exchange_rate is null or exchange_rate > 0);
alter table public.request_items
  add column display_price numeric(12, 2) check (display_price is null or display_price >= 0),
  add column display_currency text check (display_currency in ('CHF', 'EUR'));

-- Conversione con gli stessi arrotondamenti del sito:
-- CHF ai 5 centesimi, EUR al centesimo. p_rate = CHF per 1 EUR.
create or replace function public.convert_price(p_price numeric, p_from text, p_to text, p_rate numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_price is null then null
    when p_from = p_to then p_price
    when p_rate is null or p_rate <= 0 then null
    when p_from = 'EUR' and p_to = 'CHF' then round(p_price * p_rate * 20) / 20
    when p_from = 'CHF' and p_to = 'EUR' then round(p_price / p_rate, 2)
    else null
  end;
$$;

-- create_request con lingua, valuta e cambio (decisi dal server).
drop function public.create_request(text, text, text, text, jsonb, text, text, text);
create function public.create_request(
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
            case when v_prod.price_visible and v_cur is not null
                 then public.convert_price(v_price, v_prod.currency, v_cur, p_rate) end,
            case when v_prod.price_visible then v_cur end);
  end loop;

  return query select v_req.id, v_req.number;
end;
$$;
revoke execute on function public.create_request(text, text, text, text, jsonb, text, text, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.create_request(text, text, text, text, jsonb, text, text, text, text, text, numeric) to service_role;
revoke execute on function public.convert_price(numeric, text, text, numeric) from public, anon;
grant execute on function public.convert_price(numeric, text, text, numeric) to authenticated, service_role;

-- ---------- traduzioni delle categorie esistenti ----------
update public.categories c set translations = t.tr::jsonb from (values
  ('cerchi', '{"de":{"name":"Leichtmetallfelgen","description":"Leichtmetallfelgen für Sport- und Serienfahrzeuge, in allen Größen und Lochkreisen."},"fr":{"name":"Jantes en alliage","description":"Jantes en alliage pour voitures sportives et de série, dans toutes les tailles et tous les entraxes."},"en":{"name":"Alloy wheels","description":"Alloy wheels for sports and standard cars, in every size and bolt pattern."}}'),
  ('marmitte', '{"de":{"name":"Sportauspuffanlagen","description":"Abgasanlagen, Cat-Back, Downpipes und Endrohre."},"fr":{"name":"Échappements sport","description":"Lignes d''échappement, cat-back, downpipes et embouts."},"en":{"name":"Sports exhausts","description":"Exhaust systems, cat-back, downpipes and tailpipes."}}'),
  ('chip', '{"de":{"name":"Chiptuning","description":"Steuergeräte-Optimierung und Zusatzmodule."},"fr":{"name":"Reprogrammation moteur","description":"Reprogrammation du calculateur et boîtiers additionnels."},"en":{"name":"Chip tuning","description":"ECU remapping and add-on modules."}}'),
  ('pneumatici', '{"de":{"name":"Reifen","description":"Sommer-, Winter- und Ganzjahresreifen."},"fr":{"name":"Pneus","description":"Pneus été, hiver et 4 saisons."},"en":{"name":"Tyres","description":"Summer, winter and all-season tyres."}}'),
  ('ricambi', '{"de":{"name":"Autoersatzteile","description":"OEM- und Aftermarket-Ersatzteile."},"fr":{"name":"Pièces auto","description":"Pièces d''origine et adaptables."},"en":{"name":"Car parts","description":"OEM and aftermarket parts."}}'),
  ('assetti', '{"de":{"name":"Sportfahrwerke","description":"Federn, Stoßdämpfer, Gewindefahrwerke und Fahrwerkszubehör."},"fr":{"name":"Suspensions sport","description":"Ressorts, amortisseurs, combinés filetés et accessoires de suspension."},"en":{"name":"Sports suspension","description":"Springs, shock absorbers, coilovers and suspension accessories."}}'),
  ('freni', '{"de":{"name":"Bremsen","description":"Bremsanlagen, Scheiben und Beläge."},"fr":{"name":"Freins","description":"Kits de freinage, disques et plaquettes."},"en":{"name":"Brakes","description":"Brake kits, discs and pads."}}'),
  ('carrozzeria', '{"de":{"name":"Karosserie","description":"Bodykits, Splitter, Spoiler und Seitenschweller."},"fr":{"name":"Carrosserie","description":"Kits carrosserie, lames, becquets et bas de caisse."},"en":{"name":"Bodywork","description":"Body kits, splitters, spoilers and side skirts."}}'),
  ('interni', '{"de":{"name":"Innenraum","description":"Sitze, Lenkräder, Pedalerien und Verkleidungen."},"fr":{"name":"Intérieur","description":"Sièges, volants, pédaliers et garnitures."},"en":{"name":"Interior","description":"Seats, steering wheels, pedals and trim."}}'),
  ('illuminazione', '{"de":{"name":"Beleuchtung","description":"Scheinwerfer, LED-Kits und Tagfahrlicht."},"fr":{"name":"Éclairage","description":"Phares, kits LED et feux de jour."},"en":{"name":"Lighting","description":"Headlights, LED kits and daytime running lights."}}'),
  ('accessori', '{"de":{"name":"Performance-Zubehör","description":"Lufteinlässe, Ladeluftkühler, Catch Tanks und Zubehör."},"fr":{"name":"Accessoires performance","description":"Prises d''air, intercoolers, catch tanks et accessoires."},"en":{"name":"Performance accessories","description":"Air intakes, intercoolers, catch tanks and accessories."}}')
) as t(slug, tr)
where c.slug = t.slug and c.translations = '{}'::jsonb;

-- etichette dei campi tecnici dei cerchi nelle altre lingue
update public.categories set spec_fields = '[
  {"key":"colore",        "label":"Colore",        "labels":{"de":"Farbe","fr":"Couleur","en":"Colour"},                "unit":"",   "type":"text",   "scope":"product", "filterable":true},
  {"key":"finitura",      "label":"Finitura",      "labels":{"de":"Oberfläche","fr":"Finition","en":"Finish"},          "unit":"",   "type":"text",   "scope":"product", "filterable":false},
  {"key":"diametro",      "label":"Diametro",      "labels":{"de":"Durchmesser","fr":"Diamètre","en":"Diameter"},       "unit":"\"", "type":"number", "scope":"variant", "filterable":true},
  {"key":"larghezza",     "label":"Canale",        "labels":{"de":"Breite","fr":"Largeur","en":"Width"},                "unit":"J",  "type":"number", "scope":"variant", "filterable":true},
  {"key":"foratura",      "label":"Foratura",      "labels":{"de":"Lochkreis","fr":"Entraxe","en":"Bolt pattern"},      "unit":"",   "type":"text",   "scope":"variant", "filterable":true},
  {"key":"et",            "label":"ET (offset)",   "labels":{"de":"ET (Einpresstiefe)","fr":"ET (déport)","en":"ET (offset)"}, "unit":"mm", "type":"number", "scope":"variant", "filterable":false},
  {"key":"foro_centrale", "label":"Foro centrale", "labels":{"de":"Mittenloch","fr":"Alésage central","en":"Centre bore"}, "unit":"mm", "type":"number", "scope":"variant", "filterable":false},
  {"key":"peso",          "label":"Peso",          "labels":{"de":"Gewicht","fr":"Poids","en":"Weight"},                "unit":"kg", "type":"number", "scope":"variant", "filterable":false},
  {"key":"carico",        "label":"Carico max",    "labels":{"de":"Traglast","fr":"Charge max.","en":"Max load"},       "unit":"kg", "type":"number", "scope":"variant", "filterable":false},
  {"key":"profilo",       "label":"Profilo",       "labels":{"de":"Profil","fr":"Profil","en":"Profile"},               "unit":"",   "type":"text",   "scope":"variant", "filterable":false}
]'::jsonb
where slug = 'cerchi';

-- ---------- nuove sottocategorie per i listini importati ----------
insert into public.categories (parent_id, name, slug, description, sort_order, spec_fields, translations)
select p.id, v.name, v.slug, v.description, v.sort_order, v.spec_fields::jsonb, v.translations::jsonb
from (values
  ('cerchi', 'Accessori per cerchi', 'accessori-cerchi',
   'Coprimozzi, tappi valvola e accessori originali dei produttori di cerchi.', 10, '[]',
   '{"de":{"name":"Felgenzubehör","description":"Nabendeckel, Ventilkappen und Originalzubehör der Felgenhersteller."},"fr":{"name":"Accessoires de jantes","description":"Caches-moyeux, bouchons de valve et accessoires d''origine des fabricants de jantes."},"en":{"name":"Wheel accessories","description":"Centre caps, valve caps and original accessories from wheel makers."}}'),
  ('assetti', 'Assetti a ghiera', 'assetti-ghiera',
   'Assetti a ghiera regolabili in altezza (Street, Stance, Comfort), con elenco dei veicoli compatibili.', 10,
   '[{"key":"serie","label":"Serie","labels":{"de":"Serie","fr":"Série","en":"Series"},"unit":"","type":"text","scope":"variant","filterable":true},
     {"key":"corpo","label":"Corpo ammortizzatore","labels":{"de":"Dämpfergehäuse","fr":"Corps d''amortisseur","en":"Damper body"},"unit":"","type":"text","scope":"variant","filterable":true}]',
   '{"de":{"name":"Gewindefahrwerke","description":"Höhenverstellbare Gewindefahrwerke (Street, Stance, Comfort) mit Liste der passenden Fahrzeuge."},"fr":{"name":"Combinés filetés","description":"Combinés filetés réglables en hauteur (Street, Stance, Comfort), avec liste des véhicules compatibles."},"en":{"name":"Coilovers","description":"Height-adjustable coilovers (Street, Stance, Comfort) with the list of compatible vehicles."}}'),
  ('assetti', 'Molle ribassate', 'molle-ribassate',
   'Set completi o singolo asse, con il ribassamento indicato per ogni veicolo.', 20,
   '[{"key":"asse","label":"Fornitura","labels":{"de":"Lieferumfang","fr":"Fourniture","en":"Supply"},"unit":"","type":"text","scope":"variant","filterable":true}]',
   '{"de":{"name":"Tieferlegungsfedern","description":"Komplettsätze oder einzelne Achse, mit der Tieferlegung je Fahrzeug."},"fr":{"name":"Ressorts courts","description":"Kits complets ou essieu seul, avec le rabaissement indiqué pour chaque véhicule."},"en":{"name":"Lowering springs","description":"Complete sets or single axle, with the lowering stated for each vehicle."}}'),
  ('assetti', 'Kit assetto sportivo', 'kit-assetto',
   'Ammortizzatori e molle ribassate in un unico kit.', 30, '[]',
   '{"de":{"name":"Sportfahrwerk-Sets","description":"Stoßdämpfer und Tieferlegungsfedern im Komplettsatz."},"fr":{"name":"Kits suspension sport","description":"Amortisseurs et ressorts courts en un seul kit."},"en":{"name":"Sports suspension kits","description":"Shock absorbers and lowering springs in one kit."}}'),
  ('assetti', 'Molle a ghiera', 'molle-ghiera',
   'Kit di molle regolabili in altezza da abbinare agli ammortizzatori di serie.', 40, '[]',
   '{"de":{"name":"Gewindefedern","description":"Höhenverstellbare Federsätze für Serienstoßdämpfer."},"fr":{"name":"Ressorts filetés","description":"Kits de ressorts réglables en hauteur pour amortisseurs d''origine."},"en":{"name":"Threaded spring kits","description":"Height-adjustable spring kits for standard shock absorbers."}}'),
  ('assetti', 'Piastre di campanatura', 'piastre-campanatura',
   'Supporti duomo regolabili per campanatura e incidenza.', 50, '[]',
   '{"de":{"name":"Sturzplatten","description":"Einstellbare Stützlager für Sturz und Nachlauf."},"fr":{"name":"Coupelles de carrossage","description":"Coupelles réglables pour le carrossage et la chasse."},"en":{"name":"Camber plates","description":"Adjustable top mounts for camber and caster."}}')
) as v(parent_slug, name, slug, description, sort_order, spec_fields, translations)
join public.categories p on p.slug = v.parent_slug
on conflict (slug) do nothing;
