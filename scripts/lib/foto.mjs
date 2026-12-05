/* ============================================================
   Foto dei fornitori → storage del sito (usato da foto-felgeo.mjs
   e foto-fornitori.mjs). Stesse regole di import-felgen.mjs:
   WebP, lato massimo 1000 px, foto principale del prodotto.
   ============================================================ */
import sharp from 'sharp';

const MAX_DOWNLOAD = 15 * 1024 * 1024;   // foto sorgente
const MAX_STORAGE = 5 * 1024 * 1024;     // limite del bucket product-images
// icone dei fornitori per "foto mancante": valgono come nessuna foto
const SEGNAPOSTO = /defaulticon|comingsoon|coming-soon|no[-_]?image|no[-_]?photo|placeholder|brak[-_]?zdj/i;

/** true se l'indirizzo è https, su uno degli host ammessi e non è un segnaposto */
export function fotoValida(u, hosts) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && hosts.includes(x.hostname) && !SEGNAPOSTO.test(x.pathname);
  } catch { return false; }
}

async function scarica(url) {
  for (let tentativo = 1; ; tentativo++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'simeone-motor-import/1.0' }, redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!/^image\//.test(res.headers.get('content-type') || '')) throw new Error(`non è un'immagine (${res.headers.get('content-type')})`);
      const b = Buffer.from(await res.arrayBuffer());
      if (b.length > MAX_DOWNLOAD) throw new Error('file troppo grande');
      return b;
    } catch (e) {
      if (tentativo >= 2 || /HTTP 4\d\d|non è un'immagine|troppo grande/.test(e.message)) throw e;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}

/** scarica la foto, la converte in WebP e la registra come foto principale del prodotto */
export async function caricaFoto(db, prod, url) {
  const input = await scarica(url);
  const { data, info } = await sharp(input).rotate()
    .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  if (data.length > MAX_STORAGE) throw new Error('foto convertita oltre 5 MB');
  const storagePath = `${prod.id}/${prod.slug}.webp`;
  const up = await db.storage.from('product-images').upload(storagePath, data, { contentType: 'image/webp', upsert: true });
  if (up.error) throw new Error(`upload: ${up.error.message}`);
  const ins = await db.from('product_images').insert({
    product_id: prod.id, storage_path: storagePath, alt: prod.name.slice(0, 200), sort_order: 0, is_primary: true,
    width: info.width, height: info.height, size_bytes: data.length, mime_type: 'image/webp'
  });
  if (ins.error) throw new Error(`registrazione: ${ins.error.message}`);
  return { in: input.length, out: data.length };
}

/** carica le foto di una lista [{ prod, urls }] con qualche download in parallelo; prova gli indirizzi in ordine */
export async function caricaTutte(db, lista, parallele = 4) {
  let ok = 0, ko = 0, kbIn = 0, kbOut = 0, fatti = 0;
  const errori = [];
  const coda = [...lista];
  async function lavoratore() {
    for (let d; (d = coda.shift()); ) {
      const motivi = [];
      let riuscita = false;
      for (const url of d.urls) {
        try { const r = await caricaFoto(db, d.prod, url); ok++; kbIn += r.in; kbOut += r.out; riuscita = true; break; }
        catch (e) { motivi.push(`${url} (${e.message})`); }
      }
      if (!riuscita) { ko++; errori.push(`${d.prod.name}: ${motivi.join(', ')}`); }
      if (++fatti % 100 === 0) process.stdout.write(`  foto: ${fatti}/${lista.length}\n`);
    }
  }
  await Promise.all(Array.from({ length: parallele }, lavoratore));
  console.log(`✓ foto caricate: ${ok}${ko ? ` · non riuscite: ${ko}` : ''} · scaricati ${Math.round(kbIn / 1024 / 1024)} MB → nello storage ${Math.round(kbOut / 1024 / 1024)} MB`);
  if (errori.length) { console.log('\nNon riuscite:'); errori.forEach(e => console.log('  ! ' + e)); }
}
