// @ts-check
/* ============================================================
   Vetrina cerchi della home ("Ingegneria che si vede").

   Le card sono scure: una foto su fondo bianco comparirebbe come
   un riquadro chiaro. In vetrina vanno quindi solo i prodotti con
   la foto su fondo trasparente.

   La trasparenza si legge dall'intestazione del file, senza
   scaricare la foto intera (una richiesta "Range" di 64 byte):
     • WebP con blocco VP8X: bit "alpha" nei flag;
     • WebP lossless (VP8L): bit "alpha_is_used";
     • WebP semplice (VP8): mai trasparente;
     • PNG: tipo colore 4 o 6 (con canale alfa).
   libwebp scrive il canale alfa solo se nella foto c'è almeno un
   pixel trasparente, quindi il bit è affidabile per le foto
   caricate dal pannello (canvas del browser) e dagli import (sharp).
   ============================================================ */

const TESTA = 64;
const MEMO_TTL = 6 * 3600_000;
const MEMO_MAX = 4000;
const memo = /** @type {Map<string, { at: number, p: Promise<boolean> }>} */ (new Map());

/** @param {Uint8Array} b @param {number} da @param {number} a */
const ascii = (b, da, a) => String.fromCharCode(...b.subarray(da, a));

/**
 * Dice se l'intestazione di un file immagine dichiara pixel trasparenti.
 * @param {Uint8Array} b primi byte del file
 */
export function haTrasparenza(b) {
  if (b.length >= 21 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') {
    const blocco = ascii(b, 12, 16);
    if (blocco === 'VP8X') return (b[20] & 0x10) !== 0;
    // VP8L: firma 0x2f al byte 20, poi 14 bit larghezza, 14 altezza, 1 bit alfa (bit 28)
    if (blocco === 'VP8L') return b.length >= 25 && b[20] === 0x2f && ((b[24] >> 4) & 1) === 1;
    return false;
  }
  if (b.length >= 26 && b[0] === 0x89 && ascii(b, 1, 4) === 'PNG') return b[25] === 4 || b[25] === 6;
  return false;
}

/** @param {string} url */
async function leggiTesta(url) {
  const r = await fetch(url, { headers: { range: `bytes=0-${TESTA - 1}` }, signal: AbortSignal.timeout(5000) });
  if (!r.ok || !r.body) {
    await r.body?.cancel();
    throw new Error(`foto ${r.status}`);
  }
  // se il server ignora "Range" manda il file intero: basta il primo pezzo
  const reader = r.body.getReader();
  const parti = [];
  let n = 0;
  while (n < TESTA) {
    const { value, done } = await reader.read();
    if (done) break;
    parti.push(value);
    n += value.length;
  }
  reader.cancel().catch(() => {});
  return Buffer.concat(parti).subarray(0, TESTA);
}

/**
 * La foto ha lo sfondo trasparente? Risposta in memoria per qualche ora
 * (le foto nuove hanno un percorso nuovo); un errore non viene ricordato.
 * @param {string} url
 * @returns {Promise<boolean>}
 */
export function fotoTrasparente(url) {
  const hit = memo.get(url);
  if (hit && Date.now() - hit.at < MEMO_TTL) return hit.p;
  const p = leggiTesta(url).then(haTrasparenza, (e) => {
    if (memo.get(url)?.p === p) memo.delete(url);
    throw e;
  });
  memo.set(url, { at: Date.now(), p });
  if (memo.size > MEMO_MAX) memo.delete(/** @type {string} */ (memo.keys().next().value));
  return p;
}

/**
 * Modello del cerchio senza marca né variante ("2Forge ZF1 – 19x8.5" → "zf1"),
 * per mettere un solo modello per card.
 * @param {{ name: string, brand?: string | null }} p
 */
export function modello(p) {
  let n = p.name;
  if (p.brand && n.toLowerCase().startsWith(p.brand.toLowerCase())) n = n.slice(p.brand.length).trim();
  return n.split(' – ')[0].trim();
}

/** @param {{ name: string, brand?: string | null }} p */
const chiave = p => `${p.brand || ''} ${modello(p)}`.toLowerCase();

const GRUPPO = 16;

/**
 * Sceglie i cerchi per la vetrina: solo foto trasparenti, un modello per
 * card, prima i modelli con più misure (a parità resta l'ordine ricevuto).
 * Controlla le foto a gruppi, nell'ordine, e si ferma appena ne ha abbastanza.
 * `visti` permette di proseguire su una pagina successiva del catalogo.
 * @template {{ name: string, brand?: string | null, image: { url: string } | null, variants: unknown[] }} P
 * @param {P[]} items
 * @param {number} quanti
 * @param {Set<string>} [visti]
 * @returns {Promise<{ scelti: P[], errori: number }>}
 */
export async function scegliVetrina(items, quanti, visti = new Set()) {
  const conFoto = items
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.image?.url)
    .sort((a, b) => b.p.variants.length - a.p.variants.length || a.i - b.i)
    .map(({ p }) => p);
  let errori = 0;
  const scelti = [];
  for (let da = 0; da < conFoto.length && scelti.length < quanti; da += GRUPPO) {
    // un modello già in vetrina non serve ricontrollarlo
    const gruppo = conFoto.slice(da, da + GRUPPO).filter(p => !visti.has(chiave(p)));
    const ok = await Promise.all(gruppo.map(p =>
      fotoTrasparente(/** @type {{ url: string }} */ (p.image).url).catch(() => { errori++; return false; })));
    for (const [k, p] of gruppo.entries()) {
      if (scelti.length >= quanti) break;
      if (!ok[k] || visti.has(chiave(p))) continue;
      visti.add(chiave(p));
      scelti.push(p);
    }
  }
  return { scelti, errori };
}
