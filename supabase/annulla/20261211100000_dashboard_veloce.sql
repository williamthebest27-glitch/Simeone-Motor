-- Annulla 20261211100000_dashboard_veloce: torna alla dashboard_stats originale (permessi controllati riga per riga).
create or replace function public.dashboard_stats()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'products_total',       (select count(*) from public.products),
    'products_published',   (select count(*) from public.products where status = 'published'),
    'products_draft',       (select count(*) from public.products where status = 'draft'),
    'products_archived',    (select count(*) from public.products where status = 'archived'),
    'products_unavailable', (select count(*) from public.products where availability = 'unavailable' and status <> 'archived'),
    'requests_total',       (select count(*) from public.requests),
    'requests_new',         (select count(*) from public.requests where status = 'new'),
    'requests_open',        (select count(*) from public.requests where status in ('in_progress', 'quote_sent', 'awaiting_reply')),
    'requests_closed',      (select count(*) from public.requests where status = 'closed'),
    'requests_cancelled',   (select count(*) from public.requests where status = 'cancelled'),
    'requests_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'count', d.n) order by d.day), '[]'::jsonb)
      from (
        select g.day::date as day,
               (select count(*) from public.requests r
                 where (r.created_at at time zone 'Europe/Zurich')::date = g.day::date) as n
        from generate_series((now() at time zone 'Europe/Zurich')::date - 29,
                             (now() at time zone 'Europe/Zurich')::date, interval '1 day') as g(day)
      ) d
    )
  );
$$;

revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated;
