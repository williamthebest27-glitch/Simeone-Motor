// @ts-check
/* ============================================================
   GET /api/catalogo — una pagina del catalogo pubblico in JSON.

   Parametri (tutti facoltativi):
     lang=it|de|fr|en      lingua dei testi
     valuta=CHF|EUR        valuta dei prezzi (la sceglie il sito con /api/geo)
     cat=slug              categoria (con le sue sottocategorie)
     q=testo               ricerca libera
     marca, modello, veicolo   filtro "cerca veicolo" (slug, slug, id)
     tipo=auto|moto        solo i prodotti delle categorie per quel tipo di veicolo
                           (più quelle per tutti); senza: tutto il catalogo
     brand=…  (ripetibile) disp=in_stock|on_order|unavailable (ripetibile)
     a.<campo>=valore (ripetibile)   filtri tecnici, es. a.diametro=19
     offerte=1  max=prezzo massimo   ordine=rel|name|asc|desc
     pagina=1  per=24  facets=1 (valori dei filtri e categorie)

   I dati vengono dalla copia del catalogo (vedi _lib/copia.js): le
   modifiche fatte nel pannello compaiono con il prossimo
   aggiornamento del sito (ogni notte, o subito con "Aggiorna il
   sito"). Ogni pubblicazione su Vercel svuota la cache della CDN,
   quindi la cache può durare: 10 minuti, poi la CDN serve la copia
   che ha (fino a un giorno) e la rinnova in background. Il limite
   dei 10 minuti resta per il cambio EUR/CHF, aggiornato ogni giorno.
   ============================================================ */
import { handle, json, env, HttpError } from './_lib/server.js';
import { searchCatalog, catalogStats, categoryOut, fieldsOf } from './_lib/catalogo.js';
import { normLang } from './_lib/i18n.js';
import { normCurrency, eurChf } from './_lib/valuta.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const AVAIL = new Set(['in_stock', 'on_order', 'unavailable']);
const SORTS = new Set(['rel', 'name', 'asc', 'desc']);

/** @param {string | null} v */
const slugOrNull = v => (v && v.length <= 80 && SLUG.test(v) ? v : null);

export const GET = handle(async (req) => {
  const sp = new URL(req.url).searchParams;
  const lang = normLang(sp.get('lang'));
  const currency = normCurrency(sp.get('valuta')) || 'CHF';

  const attrs = /** @type {Record<string, string[]>} */ ({});
  let nAttr = 0;
  for (const [k, v] of sp) {
    if (!k.startsWith('a.')) continue;
    const key = k.slice(2);
    if (!/^[a-z0-9_]{1,40}$/.test(key) || !v || v.length > 120) throw new HttpError(400, 'Filtro non valido.');
    if (++nAttr > 60) throw new HttpError(400, 'Troppi filtri.');
    (attrs[key] ||= []).push(v);
  }
  const brands = sp.getAll('brand').filter(b => b && b.length <= 80).slice(0, 30);
  const avail = sp.getAll('disp').filter(a => AVAIL.has(a));
  const q = (sp.get('q') || '').trim().slice(0, 120) || null;
  const vehicle = Number(sp.get('veicolo')) || null;
  const max = Number(sp.get('max'));
  const sort = SORTS.has(sp.get('ordine') || '') ? /** @type {string} */ (sp.get('ordine')) : 'rel';
  const wantFacets = sp.get('facets') === '1';

  const { rate, date } = await eurChf();
  const ctx = { lang, currency, rate };
  const [res, stats] = await Promise.all([
    searchCatalog({
      category: slugOrNull(sp.get('cat')),
      q,
      make: slugOrNull(sp.get('marca')),
      model: slugOrNull(sp.get('modello')),
      vehicle: vehicle && vehicle > 0 ? vehicle : null,
      brands, avail, attrs,
      sale: sp.get('offerte') === '1',
      tipo: sp.get('tipo') === 'auto' || sp.get('tipo') === 'moto' ? /** @type {'auto' | 'moto'} */ (sp.get('tipo')) : null,
      priceMax: Number.isFinite(max) && max > 0 ? max : null,
      sort,
      page: Number(sp.get('pagina')) || 1,
      per: Number(sp.get('per')) || 24,
      facets: wantFacets
    }, ctx),
    wantFacets ? catalogStats() : Promise.resolve(null)
  ]);

  const body = {
    lang, currency,
    rate: rate ? { eurChf: rate, date } : null,
    items: res.items, total: res.total, page: res.page, pages: res.pages, per: res.per
  };
  if (wantFacets && res.facets) {
    const counts = res.facets.categories || {};
    const visible = res.categories.filter(c => c.visible);
    Object.assign(body, {
      facets: { ...res.facets, categories: undefined },
      categories: visible.map(c => categoryOut(c, lang, Number(counts[c.slug] || 0))),
      fields: Object.fromEntries(visible.map(c => [c.slug, fieldsOf(c, lang)])),
      stats,
      config: { turnstileSiteKey: env('TURNSTILE_SITE_KEY') || null }
    });
  }
  return json(body, 200, { 'cache-control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400' });
});
