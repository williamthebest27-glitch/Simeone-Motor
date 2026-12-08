-- ============================================================
-- Copia del catalogo per il sito pubblico (2026-12-08).
--
-- Il sito non interroga più il database a ogni visita: catalogo,
-- schede prodotto, "cerca veicolo" e sitemap leggono una copia in
-- file creata a ogni pubblicazione su Vercel (build). La copia si
-- rinnova ogni notte, se nel frattempo è cambiato qualcosa, oppure
-- subito con il pulsante "Aggiorna il sito" del pannello.
-- Le richieste d'acquisto e il pannello /admin usano il database
-- come prima.
--
-- Qui:
--   1) versioni: i trigger annotano quali prodotti sono cambiati
--      (prodotto, varianti, foto, compatibilità) e un contatore
--      globale; la build riscarica soltanto i prodotti cambiati, così
--      il traffico in uscita dal database (5 GB al mese sul piano
--      gratuito) resta minimo;
--   2) funzioni di sola lettura per la build, eseguibili solo con la
--      service role: copia_catalogo_stato, copia_catalogo_indice,
--      copia_catalogo_prodotti, copia_catalogo_compatibilita,
--      copia_catalogo_veicoli;
--   3) il compito 'scalda-catalogo' (una ricerca ogni 5 minuti per
--      tenere i dati in memoria) non serve più e viene tolto. Le
--      tabelle catalogo_* e le funzioni catalog_* restano: servono a
--      tornare indietro (supabase/annulla/20261208120000_copia_catalogo.sql).
-- Nulla è leggibile dal browser: RLS attiva e nessun permesso per
-- anon/authenticated.
-- ============================================================

-- ---------- versioni ----------

create sequence public.copia_versione_seq;

create table public.copia_versioni (
  product_id uuid primary key,          -- niente chiave esterna: resta anche dopo la cancellazione
  versione   bigint not null
);

create table public.copia_stato (
  id        boolean primary key default true check (id),
  epoca     uuid not null default gen_random_uuid(),  -- cambia solo se il database viene ricreato
  versione  bigint not null default 0,  -- ultimo cambiamento di qualunque dato mostrato dal sito
  veicoli   bigint not null default 0,
  testi     bigint not null default 0,
  categorie bigint not null default 0
);

do $$
declare v bigint := nextval('public.copia_versione_seq');
begin
  insert into public.copia_stato (versione, veicoli, testi, categorie) values (v, v, v, v);
  insert into public.copia_versioni (product_id, versione) select p.id, v from public.products p;
end $$;

alter table public.copia_versioni enable row level security;
alter table public.copia_stato    enable row level security;
revoke all on table public.copia_versioni, public.copia_stato from public, anon, authenticated, service_role;
-- la build legge le versioni con la service role (funzioni copia_catalogo_*); scrivono solo i trigger
grant select on table public.copia_versioni, public.copia_stato to service_role;
revoke all on sequence public.copia_versione_seq from public, anon, authenticated, service_role;

-- prodotti, varianti, foto e compatibilità: annotano i prodotti toccati
create or replace function public.copia_trg_prodotti()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v bigint := nextval('public.copia_versione_seq');
begin
  if tg_table_name = 'products' then
    if tg_op in ('INSERT', 'UPDATE') then
      insert into public.copia_versioni as c (product_id, versione)
      select distinct n.id, v from nuove n
      on conflict (product_id) do update set versione = excluded.versione;
    end if;
    if tg_op in ('UPDATE', 'DELETE') then
      insert into public.copia_versioni as c (product_id, versione)
      select distinct o.id, v from vecchie o
      on conflict (product_id) do update set versione = excluded.versione;
    end if;
  else
    if tg_op in ('INSERT', 'UPDATE') then
      insert into public.copia_versioni as c (product_id, versione)
      select distinct n.product_id, v from nuove n
      on conflict (product_id) do update set versione = excluded.versione;
    end if;
    if tg_op in ('UPDATE', 'DELETE') then
      insert into public.copia_versioni as c (product_id, versione)
      select distinct o.product_id, v from vecchie o
      on conflict (product_id) do update set versione = excluded.versione;
    end if;
  end if;
  update public.copia_stato set versione = v where id;  -- "where": pg_safeupdate rifiuta gli update senza filtro (pannello)
  return null;
end;
$$;

-- veicoli, testi delle compatibilità e categorie: un contatore ciascuno
create or replace function public.copia_trg_altro()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v bigint := nextval('public.copia_versione_seq');
begin
  if tg_table_name = 'vehicles' then
    update public.copia_stato set versione = v, veicoli = v where id;
  elsif tg_table_name = 'fitment_texts' then
    update public.copia_stato set versione = v, testi = v where id;
  else
    update public.copia_stato set versione = v, categorie = v where id;
  end if;
  return null;
end;
$$;

-- un trigger per evento: le tabelle di transizione valgono per un solo evento
do $$
declare t text;
begin
  foreach t in array array['products', 'product_variants', 'product_images', 'product_fitments'] loop
    execute format('create trigger copia_ins after insert on public.%I referencing new table as nuove '
                   'for each statement execute function public.copia_trg_prodotti()', t);
    execute format('create trigger copia_upd after update on public.%I referencing old table as vecchie new table as nuove '
                   'for each statement execute function public.copia_trg_prodotti()', t);
    execute format('create trigger copia_del after delete on public.%I referencing old table as vecchie '
                   'for each statement execute function public.copia_trg_prodotti()', t);
  end loop;
  foreach t in array array['vehicles', 'fitment_texts', 'categories'] loop
    execute format('create trigger copia_altro after insert or update or delete on public.%I '
                   'for each statement execute function public.copia_trg_altro()', t);
  end loop;
end $$;

revoke execute on function public.copia_trg_prodotti(), public.copia_trg_altro()
  from public, anon, authenticated, service_role;

-- ---------- lettura per la build (solo service role) ----------

-- A che punto è il catalogo: confrontato con quello della copia
-- pubblicata dice se ci sono modifiche non ancora sul sito.
create or replace function public.copia_catalogo_stato()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('epoca', s.epoca, 'versione', s.versione, 'veicoli', s.veicoli, 'testi', s.testi,
                            'categorie', s.categorie)
  from public.copia_stato s;
$$;

-- Prodotti pubblicati con la loro versione e la posizione del nome in
-- ordine alfabetico per lingua (ordinamento del database, lo stesso
-- delle vecchie funzioni catalog_*), e i marchi in ordine alfabetico.
-- [id, versione, posizione it, de, fr, en]
create or replace function public.copia_catalogo_indice()
returns jsonb language sql stable set search_path = '' set statement_timeout = '120s' as $$
  with p as materialized (
    select p.id, coalesce(c.versione, 0) as versione,
           lower(coalesce(nullif(p.translations -> 'it' ->> 'name', ''), p.name)) as l_it,
           lower(coalesce(nullif(p.translations -> 'de' ->> 'name', ''), p.name)) as l_de,
           lower(coalesce(nullif(p.translations -> 'fr' ->> 'name', ''), p.name)) as l_fr,
           lower(coalesce(nullif(p.translations -> 'en' ->> 'name', ''), p.name)) as l_en,
           p.brand
    from public.products p
    left join public.copia_versioni c on c.product_id = p.id
    where p.status = 'published'
  ),
  r as (
    select id, versione,
           dense_rank() over (order by l_it) as r_it, dense_rank() over (order by l_de) as r_de,
           dense_rank() over (order by l_fr) as r_fr, dense_rank() over (order by l_en) as r_en
    from p
  )
  select jsonb_build_object(
    'stato', public.copia_catalogo_stato(),
    'prodotti', coalesce((select jsonb_agg(jsonb_build_array(id, versione, r_it, r_de, r_fr, r_en) order by id) from r), '[]'::jsonb),
    'marche', coalesce((select jsonb_agg(brand order by brand) from (select distinct brand from p where brand <> '') b), '[]'::jsonb));
$$;

-- I dati pubblici di questi prodotti (solo pubblicati): varianti
-- attive e foto. Mai prezzo d'acquisto, fornitore o dati interni.
create or replace function public.copia_catalogo_prodotti(p_ids uuid[])
returns jsonb language sql stable set search_path = '' set statement_timeout = '60s' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'category_id', p.category_id, 'name', p.name, 'slug', p.slug, 'sku', p.sku, 'brand', p.brand,
    'short_description', p.short_description, 'description', p.description,
    'seo_title', p.seo_title, 'seo_description', p.seo_description,
    'price', p.price, 'currency', p.currency, 'price_visible', p.price_visible,
    'availability', p.availability, 'quantity', p.quantity, 'attributes', p.attributes, 'specs', p.specs,
    'badge', p.badge, 'updated_at', p.updated_at, 'translations', p.translations,
    'product_variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'sku', v.sku, 'label', v.label, 'attributes', v.attributes, 'price', v.price,
        'availability', v.availability, 'quantity', v.quantity, 'sort_order', v.sort_order,
        'translations', v.translations) order by v.sort_order, v.created_at, v.id)
      from public.product_variants v where v.product_id = p.id and v.active), '[]'::jsonb),
    'product_images', coalesce((
      select jsonb_agg(jsonb_build_object(
        'storage_path', i.storage_path, 'alt', i.alt, 'sort_order', i.sort_order, 'is_primary', i.is_primary,
        'width', i.width, 'height', i.height) order by i.sort_order, i.created_at, i.id)
      from public.product_images i where i.product_id = p.id), '[]'::jsonb)
  )), '[]'::jsonb)
  from public.products p
  where p.id = any (p_ids) and p.status = 'published';
$$;

-- Compatibilità di questi prodotti, compatte: per prodotto l'elenco
-- delle varianti (v) e le righe [indice variante, veicolo, ribassamento
-- ant., post., carico ant., post., testo info, note].
create or replace function public.copia_catalogo_compatibilita(p_ids uuid[])
returns jsonb language sql stable set search_path = '' set statement_timeout = '60s' as $$
  with f as (
    select f.*, dense_rank() over (partition by f.product_id order by f.variant_id) - 1 as vi
    from public.product_fitments f
    where f.product_id = any (p_ids)
  )
  select coalesce(jsonb_object_agg(x.product_id, jsonb_build_object('v', x.v, 'r', x.r)), '{}'::jsonb)
  from (
    select f.product_id,
           (select jsonb_agg(d.variant_id order by d.variant_id)
              from (select distinct g.variant_id from f g where g.product_id = f.product_id) d) as v,
           jsonb_agg(jsonb_build_array(f.vi, f.vehicle_id, f.lowering_front, f.lowering_rear,
                                       f.axle_load_front, f.axle_load_rear, f.info_id, f.note_ids)
                     order by f.vehicle_id, f.variant_id) as r
    from f
    group by f.product_id
  ) x;
$$;

-- Tutti i veicoli, nell'ordine del database (motorizzazioni come in
-- vehicle_engines), con la posizione in ordine alfabetico di marca e
-- modello (per ordinarli come vehicle_makes / vehicle_models), e i
-- testi delle note di montaggio. Il sito tiene solo i veicoli con
-- almeno un prodotto pubblicato.
-- [id, marca (slug), modello (slug), marca, modello, motore, tipo, anni,
--  anno da, anno a, kW, CV, cm³, carrozzeria, trazione, alimentazione,
--  codici motore, posizione marca, posizione modello]
create or replace function public.copia_catalogo_veicoli()
returns jsonb language sql stable set search_path = '' set statement_timeout = '60s' as $$
  with v as (
    select v.*, dense_rank() over (order by v.make) as r_make, dense_rank() over (order by v.model) as r_model
    from public.vehicles v
  )
  select jsonb_build_object(
    'veicoli', coalesce((
      select jsonb_agg(jsonb_build_array(v.id, v.make_slug, v.model_slug, v.make, v.model, v.engine, v.type_code,
                                         v.years, v.year_from, v.year_to, v.power_kw, v.power_hp, v.ccm,
                                         v.body, v.drive, v.fuel, v.engine_codes, v.r_make, v.r_model)
                       order by v.make_slug, v.model_slug, v.engine, v.year_from nulls last, v.power_kw nulls last, v.body, v.id)
      from v), '[]'::jsonb),
    'testi', coalesce((
      select jsonb_agg(jsonb_build_array(t.id, t.de, t.it, t.fr, t.en) order by t.id)
      from public.fitment_texts t), '[]'::jsonb));
$$;

revoke execute on function
  public.copia_catalogo_stato(),
  public.copia_catalogo_indice(),
  public.copia_catalogo_prodotti(uuid[]),
  public.copia_catalogo_compatibilita(uuid[]),
  public.copia_catalogo_veicoli()
from public, anon, authenticated;
grant execute on function
  public.copia_catalogo_stato(),
  public.copia_catalogo_indice(),
  public.copia_catalogo_prodotti(uuid[]),
  public.copia_catalogo_compatibilita(uuid[]),
  public.copia_catalogo_veicoli()
to service_role;

-- Il pannello (admin autenticati) vede se ci sono modifiche non ancora
-- sul sito: solo i numeri di versione, nessun dato.
create or replace function public.copia_catalogo_versione()
returns bigint language sql stable security definer set search_path = '' as $$
  select case when public.is_admin() then (select s.versione from public.copia_stato s) end;
$$;
revoke execute on function public.copia_catalogo_versione() from public, anon;
grant execute on function public.copia_catalogo_versione() to authenticated, service_role;

-- ---------- compiti programmati ----------
-- La ricerca ogni 5 minuti teneva in memoria il catalogo per il sito:
-- il sito ora legge la copia, non serve più.
select cron.unschedule('scalda-catalogo')
where exists (select 1 from cron.job where jobname = 'scalda-catalogo');

-- ---------- correzione: pg_safeupdate ----------
-- Le richieste del pannello passano da PostgREST, dove pg_safeupdate
-- rifiuta ogni UPDATE senza WHERE, anche dentro i trigger. Questo
-- trigger (tabelle catalogo_*, tenute per tornare indietro) faceva
-- fallire il salvataggio di una categoria quando cambiavano i suoi
-- campi filtrabili. Stessa logica, con il filtro sulla riga unica.
create or replace function public.catalogo_trg_categorie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.catalogo_chiavi_filtrabili() is distinct from (select s.chiavi from public.catalogo_stato s) then
    update public.catalogo_stato set da_ricostruire = true where id;
  end if;
  return null;
end;
$$;
