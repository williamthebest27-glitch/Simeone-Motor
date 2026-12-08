#!/usr/bin/env node
/* ============================================================
   FOTO DAI LINK SALVATI NEI PRODOTTI (source.foto)

   Gli import dei listini salvano nel prodotto gli indirizzi delle
   foto del fornitore. Questo script le carica davvero:

     node --env-file=.env.local scripts/foto-fornitori.mjs Wheeltrade TWG Aerotechnik [--dry-run] [--limit N]

   • solo prodotti di quei fornitori che non hanno ancora una foto;
   • prova i link nell'ordine salvato (il primo è la foto principale
     del listino), al massimo 3, solo dagli host del fornitore;
   • converte in WebP (max 1000 px) e la registra come foto
     principale, con il nome del prodotto come testo alternativo;
   • i prodotti che hanno già una foto non vengono toccati.

   Rilanciarlo è sicuro: carica solo le foto che mancano.
   ============================================================ */
import { createClient } from '@supabase/supabase-js';
import { fotoValida, caricaTutte } from './lib/foto.mjs';

// fornitore (source.supplier) → host da cui si accettano le foto
const HOST = {
  Wheeltrade: ['b2b.wheeltrade.pl'],
  TWG: ['www.dealer.twgonline.co.uk'],
  Felgeo: ['felgeo.pl'],
  Aerotechnik: ['shop.aerotechnik.ch']
};

const args = process.argv.slice(2);
const fornitori = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--limit');
const DRY = args.includes('--dry-run');
const iLim = args.indexOf('--limit');
const LIMIT = iLim > -1 ? Number(args[iLim + 1]) || 0 : 0;
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
const ignoti = fornitori.filter(f => !HOST[f]);
if (!fornitori.length || ignoti.length || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  if (ignoti.length) console.error(`Fornitore non previsto: ${ignoti.join(', ')} (previsti: ${Object.keys(HOST).join(', ')})`);
  console.error('Uso: node --env-file=.env.local scripts/foto-fornitori.mjs <Wheeltrade|TWG|Felgeo|Aerotechnik> … [--dry-run] [--limit N]');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
async function tutte(tabella, colonne, filtro) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(tabella).select(colonne).order('id').range(from, from + 999);
    if (filtro) q = filtro(q);
    const { data, error } = await q;
    if (error) throw new Error(`lettura ${tabella}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

console.log(`\nFoto dai link salvati · ${fornitori.join(', ')}${DRY ? ' · PROVA (nessuna scrittura)' : ''} · ${new URL(SUPABASE_URL).host}`);
const [prodotti, immagini] = await Promise.all([
  tutte('products', 'id, slug, name, source', q => q.in('source->>supplier', fornitori)),
  tutte('product_images', 'product_id')
]);
const conFoto = new Set(immagini.map(i => i.product_id));

const daFare = [];
const conta = Object.fromEntries(fornitori.map(f => [f, { prodotti: 0, giaConFoto: 0, senzaLink: 0, daCaricare: 0 }]));
for (const p of prodotti) {
  const f = p.source?.supplier, c = conta[f];
  c.prodotti++;
  if (conFoto.has(p.id)) { c.giaConFoto++; continue; }
  const urls = [...new Set((Array.isArray(p.source?.foto) ? p.source.foto : []).filter(u => fotoValida(u, HOST[f])))].slice(0, 3);
  if (!urls.length) { c.senzaLink++; continue; }
  c.daCaricare++;
  daFare.push({ prod: p, urls });
}
for (const [f, c] of Object.entries(conta)) {
  console.log(`  ${f}: ${c.prodotti} prodotti · hanno già una foto: ${c.giaConFoto} · senza link utilizzabili: ${c.senzaLink} · foto da caricare: ${c.daCaricare}`);
}
const lista = LIMIT ? daFare.slice(0, LIMIT) : daFare;
if (DRY) {
  for (const d of lista.slice(0, 10)) console.log(`  · ${d.prod.name}  ←  ${d.urls[0]}`);
  process.exit(0);
}
await caricaTutte(db, lista);
