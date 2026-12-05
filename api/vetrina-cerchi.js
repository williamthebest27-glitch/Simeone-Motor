// @ts-check
/* ============================================================
   GET /api/vetrina-cerchi — i cerchi delle card in home, sezione
   "Ingegneria che si vede" (fino a 8, un modello per card).

   Parametri: lang=it|de|fr|en, valuta=CHF|EUR

   Solo prodotti con la foto su fondo trasparente (vedi
   _lib/vetrina.js): sulle card scure non compare mai un riquadro
   bianco. Prima i modelli con più misure.

   Cache CDN 5 minuti; dopo, la CDN serve la copia precedente fino
   a un giorno mentre la rinnova in background. Se qualche foto non
   ha risposto, la copia vale solo 30 secondi.
   ============================================================ */
import { handle, json } from './_lib/server.js';
import { searchCatalog } from './_lib/catalogo.js';
import { scegliVetrina } from './_lib/vetrina.js';
import { normLang } from './_lib/i18n.js';
import { normCurrency, eurChf } from './_lib/valuta.js';

const CARD = 8;
const PER = 96;
const PAGINE = 3;

export const GET = handle(async (req) => {
  const sp = new URL(req.url).searchParams;
  const lang = normLang(sp.get('lang'));
  const currency = normCurrency(sp.get('valuta')) || 'CHF';
  const { rate } = await eurChf();
  const ctx = { lang, currency, rate };

  const items = [];
  const visti = new Set();
  let errori = 0;
  for (let page = 1; page <= PAGINE && items.length < CARD; page++) {
    const res = await searchCatalog({ category: 'cerchi', sort: 'rel', page, per: PER }, ctx);
    const v = await scegliVetrina(res.items, CARD - items.length, visti);
    items.push(...v.scelti);
    errori += v.errori;
    if (page >= res.pages) break;
  }

  const cache = errori
    ? 'public, max-age=0, s-maxage=30'
    : 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400';
  return json({ lang, currency, items }, 200, { 'cache-control': cache });
});
