-- Annulla la copia del catalogo (migrazione 20261208120000_copia_catalogo.sql).
-- Toglie trigger, tabelle e funzioni della copia e rimette il compito
-- 'scalda-catalogo' (da 20261206140000_catalogo_sempre_pronto.sql).
-- Le tabelle precalcolate catalogo_* non sono mai state tolte e i loro
-- trigger e compiti ('catalogo-coda', 'ricostruisci-catalogo') hanno
-- continuato a girare: sono già aggiornate. La correzione di
-- catalogo_trg_categorie (filtro per pg_safeupdate) resta: è solo più
-- sicura.
--
-- Prima va rimesso il codice che legge il database (api/_lib/catalogo.js,
-- ricerca.js, veicoli.js, sitemap.js, la build e vercel.json come prima
-- di questa modifica), poi questo file.
--
-- Non è una migrazione (questa cartella non viene eseguita da Supabase).
-- Per usarlo online: copiarlo in supabase/migrations/<data>_annulla_copia_catalogo.sql
-- e pubblicarlo con "npx supabase db push --linked".
begin;

do $$
declare t text;
begin
  foreach t in array array['products', 'product_variants', 'product_images', 'product_fitments'] loop
    execute format('drop trigger if exists copia_ins on public.%I', t);
    execute format('drop trigger if exists copia_upd on public.%I', t);
    execute format('drop trigger if exists copia_del on public.%I', t);
  end loop;
  foreach t in array array['vehicles', 'fitment_texts', 'categories'] loop
    execute format('drop trigger if exists copia_altro on public.%I', t);
  end loop;
end $$;

drop function if exists public.copia_trg_prodotti();
drop function if exists public.copia_trg_altro();
drop function if exists public.copia_catalogo_stato();
drop function if exists public.copia_catalogo_indice();
drop function if exists public.copia_catalogo_prodotti(uuid[]);
drop function if exists public.copia_catalogo_compatibilita(uuid[]);
drop function if exists public.copia_catalogo_veicoli();
drop function if exists public.copia_catalogo_versione();
drop table if exists public.copia_versioni;
drop table if exists public.copia_stato;
drop sequence if exists public.copia_versione_seq;

select cron.schedule('scalda-catalogo', '*/5 * * * *', 'select public.scalda_catalogo()');

commit;
