-- ============================================================
-- Compatibilità prodotto ↔ veicolo (listini assetti MTS).
--   vehicles          un veicolo per marca/modello/motore/anni
--   fitment_texts     note di montaggio e info nelle 4 lingue
--   product_fitments  quale variante va su quale veicolo, con
--                     ribassamento e note specifiche
-- Lettura pubblica solo tramite le API del sito (service role);
-- il pannello legge con le RLS degli admin.
-- ============================================================

create table public.vehicles (
  id           bigint generated always as identity primary key,
  make         text not null check (char_length(make) between 1 and 60),
  model        text not null check (char_length(model) between 1 and 120),
  make_slug    text not null,
  model_slug   text not null,
  engine       text not null default '',
  type_code    text not null default '',
  years        text not null default '',           -- come nel listino: "11/94 - 09/01"
  year_from    smallint,
  year_to      smallint,
  power_kw     smallint,
  power_hp     smallint,
  ccm          integer,
  body         text not null default '',           -- chiave: hatchback, sedan, wagon…
  drive        text not null default '',           -- fwd, rwd, awd
  fuel         text not null default '',           -- petrol, diesel, hybrid_petrol…
  engine_codes text not null default '',
  key          text not null unique                -- chiave stabile per i reimport
);
create index vehicles_make_model_idx on public.vehicles (make_slug, model_slug);

create table public.fitment_texts (
  id    integer primary key,
  kind  text not null check (kind in ('note', 'info')),
  code  text not null default '',
  de    text not null,
  it    text not null default '',
  fr    text not null default '',
  en    text not null default '',
  unique (kind, de)
);

create table public.product_fitments (
  variant_id      uuid not null references public.product_variants (id) on delete cascade,
  vehicle_id      bigint not null references public.vehicles (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  lowering_front  text not null default '',
  lowering_rear   text not null default '',
  axle_load_front text not null default '',
  axle_load_rear  text not null default '',
  info_id         integer references public.fitment_texts (id),
  note_ids        integer[] not null default '{}',
  primary key (variant_id, vehicle_id)
);
create index product_fitments_vehicle_idx on public.product_fitments (vehicle_id, product_id);
create index product_fitments_product_idx on public.product_fitments (product_id);

alter table public.vehicles         enable row level security;
alter table public.fitment_texts    enable row level security;
alter table public.product_fitments enable row level security;

grant all on public.vehicles, public.fitment_texts, public.product_fitments to service_role;
grant usage, select on sequence public.vehicles_id_seq to service_role;
grant select on public.vehicles, public.fitment_texts, public.product_fitments to authenticated;
grant delete on public.product_fitments to authenticated;

create policy "admin legge veicoli" on public.vehicles
  for select to authenticated using (public.is_admin());
create policy "admin legge testi compatibilità" on public.fitment_texts
  for select to authenticated using (public.is_admin());
create policy "admin legge compatibilità" on public.product_fitments
  for select to authenticated using (public.is_admin());
create policy "admin elimina compatibilità" on public.product_fitments
  for delete to authenticated using (public.is_admin());
