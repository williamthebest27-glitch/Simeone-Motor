-- ============================================================
-- Catalogo pronto anche alla prima visita dopo una pausa.
--
-- Il 2026-12-06 alle 10:23 la prima apertura del catalogo è finita in
-- errore 500: Postgres ha annullato la ricerca dopo 8 s (code 57014,
-- statement_timeout del ruolo authenticator). Il "Riprova" subito dopo
-- è andato bene. Misure sul database online: catalog_search 3,2 s alla
-- prima esecuzione e 0,36 s alla seconda, con lo stesso lavoro e tutte
-- le pagine già nei buffer. Sul piano gratuito (0,5 GB di RAM) la
-- memoria del database inutilizzata per una ventina di minuti torna
-- lenta; dopo una notte la prima ricerca supera gli 8 s.
--
-- Cosa cambia (le funzioni del catalogo restano identiche):
--   1) ogni 5 minuti pg_cron esegue una ricerca, i filtri, i numeri
--      della hero e l'elenco marche dei veicoli: i dati restano pronti;
--   2) le funzioni del catalogo hanno un limite di 20 s invece degli
--      8 s del ruolo: PostgREST applica le impostazioni della funzione
--      alla transazione, così una prima ricerca lenta finisce invece
--      di restituire errore;
--   3) lo storico delle esecuzioni di pg_cron si tiene per 7 giorni.
-- ============================================================

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- La stessa ricerca che fa il sito alla prima apertura del catalogo.
create or replace function public.scalda_catalogo()
returns void language plpgsql set search_path = '' as $$
begin
  perform public.catalog_search('it', null, null, null, null, null, null, null, '{}'::jsonb, false, null, 'CHF', null, 'rel', 24, 0);
  perform public.catalog_facets('it', null, null, null, null, null, false, 'CHF', null);
  perform public.catalog_stats();
  perform count(*) from public.vehicle_makes();
end;
$$;

revoke execute on function public.scalda_catalogo() from public, anon, authenticated;

-- cron.schedule con un nome già esistente aggiorna il job (rilanciare la migrazione è sicuro)
select cron.schedule('scalda-catalogo', '*/5 * * * *', 'select public.scalda_catalogo()');
select cron.schedule('pulizia-storico-cron', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

-- Limite di tempo delle funzioni del catalogo chiamate dal sito.
alter function public.catalog_search(text, text, text, text, text, bigint, text[], text[], jsonb, boolean, numeric, text, numeric, text, int, int)
  set statement_timeout = '20s';
alter function public.catalog_facets(text, text, text, text, text, bigint, boolean, text, numeric)
  set statement_timeout = '20s';
alter function public.catalog_stats()
  set statement_timeout = '20s';
