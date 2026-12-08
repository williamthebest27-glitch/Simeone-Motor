-- ============================================================
-- Prezzo per il cliente: marchi Aerotechnik (2026-12-08).
--
-- Indicazione del negozio: i prezzi del listino cerchi Aerotechnik
-- (Barracuda, Corspeed, Sigma, Team82, WORK) sono già comprensivi di
-- IVA e si mostrano così come sono, senza il +22%.
-- Gli scarichi Remus no: il loro listino è "Listenpreis (exkl)", IVA
-- esclusa, quindi valgono listino + 22% come gli altri marchi.
-- Gli articoli con prezzo 0 nel listino sono importati con il prezzo
-- su richiesta (price_visible = false): richiesta normale dal sito.
--
-- Stessa regola in api/_lib/prezzi.js (MARCHI_PREZZO_LISTINO): se
-- cambiano i marchi o la percentuale, cambiarli in entrambi i posti.
-- Cambia solo l'elenco dei marchi; per tornare indietro basta
-- ripubblicare la funzione di 20261206180000_prezzo_cliente.sql.
-- ============================================================

-- Senza "set search_path" (come l'originale): ogni funzione è scritta
-- con lo schema (pg_catalog.*).
create or replace function public.prezzo_cliente(p_price numeric, p_brand text, p_currency text)
returns numeric language sql immutable parallel safe as $$
  select case
    when p_price is null then null
    when pg_catalog.translate(pg_catalog.lower(coalesce(p_brand, '')), ' -_./', '')
         in ('aversus', 'millemiglia', 'wpwheels', 'brock', 'rcdesign',
             'barracuda', 'corspeed', 'sigma', 'team82', 'work') then p_price
    when p_currency = 'CHF' then pg_catalog.round(p_price * 1.22 * 20) / 20
    else pg_catalog.round(p_price * 1.22, 2)
  end;
$$;
revoke execute on function public.prezzo_cliente(numeric, text, text) from public, anon, authenticated;
grant execute on function public.prezzo_cliente(numeric, text, text) to service_role;
