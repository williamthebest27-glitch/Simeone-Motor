-- ============================================================
-- Dashboard del pannello più veloce.
--
-- dashboard_stats contava prodotti e richieste con i permessi (RLS)
-- controllati riga per riga: is_admin() veniva chiamata per ognuno
-- dei ~14'600 prodotti, cinque volte (≈ 0,5 s in locale, di più
-- online). Ora la funzione controlla una volta sola che chi chiama
-- sia un utente attivo del pannello e conta ogni tabella in un solo
-- passaggio. Stessi valori di prima; per chi non è del pannello
-- restituisce null.
-- Annullamento: supabase/annulla/20261211100000_dashboard_veloce.sql
-- ============================================================
create or replace function public.dashboard_stats()
returns jsonb language sql stable security definer set search_path = '' as $$
  with p as (
    select count(*) as totale,
           count(*) filter (where status = 'published') as pubblicati,
           count(*) filter (where status = 'draft') as bozze,
           count(*) filter (where status = 'archived') as archiviati,
           count(*) filter (where availability = 'unavailable' and status <> 'archived') as non_disponibili
    from public.products
  ),
  r as (
    select count(*) as totale,
           count(*) filter (where status = 'new') as nuove,
           count(*) filter (where status in ('in_progress', 'quote_sent', 'awaiting_reply')) as aperte,
           count(*) filter (where status = 'closed') as concluse,
           count(*) filter (where status = 'cancelled') as annullate
    from public.requests
  ),
  oggi as (
    select (now() at time zone 'Europe/Zurich')::date as d
  ),
  per_giorno as (
    select (q.created_at at time zone 'Europe/Zurich')::date as giorno, count(*) as n
    from public.requests q, oggi
    where q.created_at >= ((oggi.d - 29)::timestamp at time zone 'Europe/Zurich')
    group by 1
  )
  select jsonb_build_object(
    'products_total',       p.totale,
    'products_published',   p.pubblicati,
    'products_draft',       p.bozze,
    'products_archived',    p.archiviati,
    'products_unavailable', p.non_disponibili,
    'requests_total',       r.totale,
    'requests_new',         r.nuove,
    'requests_open',        r.aperte,
    'requests_closed',      r.concluse,
    'requests_cancelled',   r.annullate,
    'requests_by_day', (
      select jsonb_agg(jsonb_build_object('day', g.day::date, 'count', coalesce(x.n, 0)) order by g.day)
      from oggi
      cross join lateral generate_series(oggi.d - 29, oggi.d, interval '1 day') as g(day)
      left join per_giorno x on x.giorno = g.day::date
    )
  )
  from p, r
  where (select public.is_admin());
$$;

revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated;
