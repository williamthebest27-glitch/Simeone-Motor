// @ts-check
/* ============================================================
   Valuta del visitatore e cambio EUR → CHF.

   - Chi si collega da un paese dell'euro vede i prezzi in EUR,
     tutti gli altri (Svizzera compresa) in CHF. Il paese arriva da
     Vercel (intestazione x-vercel-ip-country); il visitatore può
     comunque scegliere a mano (cookie sm_valuta).
   - Il cambio è quello di riferimento della BCE, aggiornato ogni
     giorno lavorativo; lo si salva in site_settings così resta
     disponibile anche se la BCE non risponde.
   - Conversione identica a public.convert_price nel database:
     EUR → CHF arrotondato a 0.05, CHF → EUR al centesimo.
   ============================================================ */
import { db } from './server.js';
import { cookie, LOCALE, normLang } from './i18n.js';

/** Paesi e territori che usano l'euro (Bulgaria dal 1° gennaio 2026). */
const EURO = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
  'AD', 'MC', 'SM', 'VA', 'ME', 'XK',
  'AX', 'GF', 'GP', 'MQ', 'RE', 'YT', 'BL', 'MF', 'PM'
]);

/** @param {string | null | undefined} country @returns {'EUR' | 'CHF'} */
export function currencyForCountry(country) {
  return EURO.has(String(country || '').toUpperCase()) ? 'EUR' : 'CHF';
}

/** @param {unknown} x @returns {'EUR' | 'CHF' | null} */
export function normCurrency(x) {
  const c = String(x || '').toUpperCase();
  return c === 'EUR' || c === 'CHF' ? c : null;
}

/** Paese del visitatore (solo su Vercel; in locale non c'è). @param {Request} req */
export function visitorCountry(req) {
  return (req.headers.get('x-vercel-ip-country') || '').toUpperCase().slice(0, 2);
}

/** Valuta del visitatore: scelta esplicita, altrimenti il paese, altrimenti CHF. @param {Request} req */
export function visitorCurrency(req) {
  return normCurrency(cookie(req, 'sm_valuta')) || currencyForCountry(visitorCountry(req));
}

const SETTING = 'eur_chf';
const FRESH_MS = 6 * 3600 * 1000;      // la BCE pubblica una volta al giorno
let memo = /** @type {{ rate: number | null, date: string | null, at: number } | null} */ (null);

/**
 * Cambio EUR → CHF (quanti CHF vale 1 EUR) con la data BCE.
 * null solo se la BCE non ha mai risposto: in quel caso i prezzi
 * restano nella valuta del listino, senza conversioni inventate.
 * @returns {Promise<{ rate: number | null, date: string | null }>}
 */
export async function eurChf() {
  if (memo && Date.now() - memo.at < 10 * 60 * 1000) return { rate: memo.rate, date: memo.date };

  const { data, error } = await db().from('site_settings').select('value').eq('key', SETTING).maybeSingle();
  if (error) throw error;
  let rate = Number(data?.value?.rate) || null;
  let date = data?.value?.date || null;
  const fetchedAt = Date.parse(data?.value?.fetched_at || '') || 0;

  if (!rate || Date.now() - fetchedAt > FRESH_MS) {
    try {
      const res = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', {
        signal: AbortSignal.timeout(3000), headers: { accept: 'application/xml' }
      });
      if (!res.ok) throw new Error(`BCE HTTP ${res.status}`);
      const xml = await res.text();
      const r = Number((xml.match(/currency=['"]CHF['"]\s+rate=['"]([0-9.]+)['"]/) || [])[1]);
      const d = (xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/) || [])[1] || null;
      if (!(r > 0.5 && r < 2)) throw new Error('cambio CHF non trovato nel file BCE');
      rate = r; date = d;
      const { error: e2 } = await db().from('site_settings').upsert({
        key: SETTING, value: { rate: r, date: d, source: 'BCE', fetched_at: new Date().toISOString() }, updated_at: new Date().toISOString()
      });
      if (e2) console.error('[valuta] salvataggio cambio', e2.message);
    } catch (e) {
      console.warn('[valuta] cambio BCE non aggiornato:', e instanceof Error ? e.message : e);
    }
  }
  memo = { rate, date, at: Date.now() };
  return { rate, date };
}

/**
 * Converte un prezzo dalla valuta del listino a quella del visitatore.
 * Senza cambio disponibile restituisce null (il chiamante mostra il
 * prezzo originale).
 * @param {number | null} price @param {string} from @param {string} to @param {number | null} rate
 */
export function convert(price, from, to, rate) {
  if (price == null) return null;
  if (from === to) return price;
  if (!rate || rate <= 0) return null;
  if (from === 'EUR' && to === 'CHF') return Math.round(price * rate * 20) / 20;
  if (from === 'CHF' && to === 'EUR') return Math.round((price / rate) * 100) / 100;
  return null;
}

/**
 * Prezzo formattato: "CHF 1’290.50" / "€ 1.290,50" secondo lingua e valuta.
 * @param {number | null} n @param {string} currency @param {string} [lang]
 */
export function formatMoney(n, currency = 'CHF', lang = 'it') {
  if (n == null) return '';
  const l = normLang(lang);
  const locale = currency === 'CHF' ? LOCALE[l] : { it: 'it-IT', de: 'de-DE', fr: 'fr-FR', en: 'en-IE' }[l];
  const s = new Intl.NumberFormat(locale, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
  return currency === 'EUR' ? `€ ${s}` : `${currency} ${s}`;
}
