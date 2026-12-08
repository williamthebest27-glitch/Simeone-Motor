// @ts-check
/* ============================================================
   Prezzo per il cliente sul sito (indicazione del negozio,
   6 dicembre 2026). Tutti i prezzi mostrati sono IVA inclusa.

   - Aversus, Mille Miglia, WP Wheels: il prezzo del listino è già
     quello di vendita, IVA inclusa: resta com'è.
   - Brock, RC Design: il listino ha già l'IVA svizzera: resta com'è.
   - Cerchi Aerotechnik (Barracuda, Corspeed, Sigma, Team82, WORK):
     prezzi già IVA inclusa, restano come sono (indicazione del
     negozio, 8 dicembre 2026).
   - Tutti gli altri marchi (MTS Technik, Wheelforce e gli scarichi
     Remus di Aerotechnik, listino "exkl" cioè IVA esclusa, compresi):
     prezzo del listino + 22%.
   Gli articoli a prezzo 0 nel listino sono a prezzo su richiesta.
   Arrotondamento: CHF a 0.05, EUR al centesimo; poi l'eventuale
   cambio CHF/EUR come sempre (valuta.js).

   Vale solo per il sito: il pannello /admin mostra e salva sempre
   il prezzo del listino, invariato.

   La stessa regola è nel database (public.prezzo_cliente,
   migrazioni 20261206180000_prezzo_cliente.sql e
   20261208130000_prezzo_aerotechnik.sql), che la usa per il prezzo
   salvato nelle richieste (e nelle funzioni catalog_* tenute per
   tornare indietro): se cambiano i marchi o la percentuale, vanno
   cambiati in entrambi i posti. Il catalogo del sito (copia) usa
   questa.
   ============================================================ */

/** Marchi con il prezzo del listino già finale, scritti senza spazi né trattini. */
export const MARCHI_PREZZO_LISTINO = new Set([
  'aversus', 'millemiglia', 'wpwheels', 'brock', 'rcdesign',
  'barracuda', 'corspeed', 'sigma', 'team82', 'work'   // cerchi Aerotechnik (Remus no: IVA esclusa)
]);

/** Ricarico sugli altri marchi: +22% (in centesimi di unità, per conti esatti). */
const RICARICO_PERCENTO = 122;

/** "Mille Miglia", "WP-Wheels", "wp wheels" → "millemiglia", "wpwheels" (come translate() nel database). */
const chiave = (/** @type {unknown} */ brand) => String(brand || '').toLowerCase().replace(/[ \-_./]/g, '');

/** @param {unknown} brand */
export function prezzoDaListino(brand) {
  return MARCHI_PREZZO_LISTINO.has(chiave(brand));
}

/**
 * Prezzo che vede il cliente, nella valuta del listino.
 * Conti in centesimi interi, così l'arrotondamento è identico a
 * quello del database (numeric) anche sui casi a metà (…,5).
 * @param {number | null} price prezzo del listino
 * @param {unknown} brand marca del prodotto
 * @param {string} currency valuta del listino (CHF/EUR)
 * @returns {number | null}
 */
export function prezzoCliente(price, brand, currency) {
  if (price == null || !Number.isFinite(price)) return null;
  if (prezzoDaListino(brand)) return price;
  const centesimi = Math.round(price * 100) * RICARICO_PERCENTO / 100;
  return currency === 'CHF' ? Math.round(centesimi / 5) * 5 / 100 : Math.round(centesimi) / 100;
}

/* Le schede importate da alcuni listini (TWG, Felgeo) hanno nella
   descrizione breve "Prezzo per cerchio, IVA esclusa.": ora il prezzo
   mostrato è IVA inclusa, quindi sul sito la frase si adegua (nel
   pannello il testo resta com'è). */
const FRASI_IVA = [
  ['Prezzo per cerchio, IVA esclusa.', 'Prezzo per cerchio, IVA inclusa.'],
  ['Preis pro Felge, ohne MWST.', 'Preis pro Felge, inkl. MWST.'],
  ['Prix par jante, hors TVA.', 'Prix par jante, TVA incluse.'],
  ['Price per wheel, excluding VAT.', 'Price per wheel, including VAT.']
];

/** @param {string | null | undefined} text */
export function testoIvaInclusa(text) {
  if (!text) return text ?? null;
  let out = text;
  for (const [da, a] of FRASI_IVA) if (out.includes(da)) out = out.split(da).join(a);
  return out;
}
