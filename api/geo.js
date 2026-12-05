// @ts-check
/* ============================================================
   GET /api/geo — lingua e valuta del visitatore (mai in cache).
     → { country, currency: 'CHF'|'EUR', lang }
   Paesi dell'euro → EUR, tutti gli altri (Svizzera compresa) → CHF;
   una scelta fatta a mano sul sito (cookie sm_valuta) ha la precedenza.

   GET /  (rewrite → /api/geo?home=1)
     reindirizza alla home nella lingua giusta: scelta salvata
     (cookie sm_lang), altrimenti lingua del browser, altrimenti inglese.
   ============================================================ */
import { handle, json } from './_lib/server.js';
import { LANGS, cookie, langFromAcceptLanguage, homePath } from './_lib/i18n.js';
import { visitorCountry, visitorCurrency } from './_lib/valuta.js';

const PRIVATE = { 'cache-control': 'private, no-store', vary: 'Cookie, Accept-Language' };

/** @param {Request} req */
function visitorLang(req) {
  const saved = cookie(req, 'sm_lang');
  if (LANGS.includes(/** @type {any} */ (saved))) return saved;
  return langFromAcceptLanguage(req.headers.get('accept-language')) || 'en';
}

export const GET = handle(async (req) => {
  const url = new URL(req.url);
  if (url.searchParams.get('home') === '1') {
    url.searchParams.delete('home');
    const qs = url.searchParams.toString();
    return new Response(null, {
      status: 302,
      headers: { location: homePath(visitorLang(req)) + (qs ? `?${qs}` : '') + url.hash, ...PRIVATE }
    });
  }
  return json({ country: visitorCountry(req) || null, currency: visitorCurrency(req), lang: visitorLang(req) }, 200, PRIVATE);
});
