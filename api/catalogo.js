// @ts-check
/* GET /api/catalogo — catalogo pubblico in JSON (cache CDN 60 s).
   Le modifiche fatte dal pannello compaiono sul sito entro un minuto,
   senza nuovo deploy. */
import { handle, json, env } from './_lib/server.js';
import { loadCatalog } from './_lib/catalogo.js';

export const GET = handle(async () => {
  const catalog = await loadCatalog();
  return json(
    { ...catalog, config: { turnstileSiteKey: env('TURNSTILE_SITE_KEY') || null } },
    200,
    { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' }
  );
});
