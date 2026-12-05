#!/usr/bin/env node
/* ============================================================
   FOTO DEI CERCHI DAL LISTINO FELGEO (felgeostocks.csv)

   Uso:
     node --env-file=.env.local scripts/foto-felgeo.mjs "<felgeostocks.csv>" [--dry-run] [--limit N]

   Cosa fa:
     • collega ogni riga del listino al prodotto del catalogo che ha
       una variante con lo stesso EAN o codice produttore;
     • per ogni prodotto SENZA foto sceglie l'immagine più ricorrente
       fra le sue righe (a parità, quella della riga più recente);
     • la scarica da felgeo.pl, la converte in WebP (max 1000 px, come
       import-felgen) e la carica nello storage del sito come foto
       principale, con il nome del prodotto come testo alternativo;
     • i prodotti che hanno già una foto non vengono toccati.

   Rilanciarlo è sicuro: carica solo le foto che mancano.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { fotoValida as valida, caricaTutte } from './lib/foto.mjs';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const DRY = args.includes('--dry-run');
const iLim = args.indexOf('--limit');
const LIMIT = iLim > -1 ? Number(args[iLim + 1]) || 0 : 0;
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!file || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Uso: node --env-file=.env.local scripts/foto-felgeo.mjs "<felgeostocks.csv>" [--dry-run] [--limit N]');
  process.exit(1);
}
const HOST_FOTO = ['felgeo.pl'];

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = (res, cosa) => { if (res.error) throw new Error(`${cosa}: ${res.error.message}`); return res.data; };
async function tutte(tabella, colonne) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const data = must(await db.from(tabella).select(colonne).order('id').range(from, from + 999), `lettura ${tabella}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

/* ---------- listino ---------- */
function parseCsv(text, sep = ';') {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row); }
  // intestazioni con la chiocciola ("@MODEL") → nomi semplici
  const head = rows.shift().map(h => h.trim().replace(/^@/, ''));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
const buf = fs.readFileSync(file);
let text;
try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
catch { text = new TextDecoder('windows-1250').decode(buf); }
const righe = parseCsv(text);

const N = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// solo https da felgeo.pl; "defaulticon" (foto mancante) vale come nessuna foto
const fotoValida = u => valida(u, HOST_FOTO);
// la cartella "hpeciai/<impronta>/" identifica l'immagine: righe diverse con la stessa impronta = stessa foto
const impronta = u => (u.match(/\/hpeciai\/([0-9a-f]+)\//i) || [, u])[1];

/* ---------- catalogo ---------- */
console.log(`\nFoto Felgeo${DRY ? ' · PROVA (nessuna scrittura)' : ''} · ${new URL(SUPABASE_URL).host}`);
const [varianti, prodotti, immagini] = await Promise.all([
  tutte('product_variants', 'id, product_id, sku, supplier_ref, attributes'),
  tutte('products', 'id, slug, name'),
  tutte('product_images', 'id, product_id')
]);
const perCodice = new Map();
const aggiungi = (c, pid) => { const k = N(c); if (k.length >= 6 && !perCodice.has(k)) perCodice.set(k, pid); };
for (const v of varianti) {
  aggiungi(v.attributes?.ean, v.product_id);
  aggiungi(v.sku, v.product_id);
  for (const x of String(v.supplier_ref || '').split(/[\/,;]/)) aggiungi(x, v.product_id);
}
const prodPerId = new Map(prodotti.map(p => [p.id, p]));
const conFoto = new Set(immagini.map(i => i.product_id));

// righe del listino → prodotto
const perProdotto = new Map();
let senzaProdotto = 0, senzaFoto = 0;
for (const r of righe) {
  const u = r.PHOTO;
  if (!fotoValida(u)) { senzaFoto++; continue; }
  const pid = [r.EAN, r['PRODUCER_CODE (old)'], r['PRODUCER_CODE (new)']].map(c => perCodice.get(N(c))).find(Boolean);
  if (!pid) { senzaProdotto++; continue; }
  if (!perProdotto.has(pid)) perProdotto.set(pid, []);
  perProdotto.get(pid).push({ id: Number(r.ID) || 0, url: u });
}
const daFare = [];
let giaConFoto = 0;
for (const [pid, rr] of perProdotto) {
  if (conFoto.has(pid)) { giaConFoto++; continue; }
  // immagine più ricorrente; a parità, la riga più recente
  const conta = new Map();
  for (const x of rr) {
    const k = impronta(x.url), c = conta.get(k) || { n: 0, id: -1, url: '' };
    c.n++; if (x.id > c.id) { c.id = x.id; c.url = x.url; }
    conta.set(k, c);
  }
  const scelte = [...conta.values()].sort((a, b) => b.n - a.n || b.id - a.id);
  daFare.push({ prod: prodPerId.get(pid), urls: scelte.map(s => s.url).slice(0, 3) });
}
console.log(`  righe: ${righe.length} · senza foto valida: ${senzaFoto} · non collegate a un prodotto: ${senzaProdotto}`);
console.log(`  prodotti collegati: ${perProdotto.size} · hanno già una foto: ${giaConFoto} · foto da caricare: ${daFare.length}`);
const lista = LIMIT ? daFare.slice(0, LIMIT) : daFare;
if (DRY) {
  for (const d of lista.slice(0, 15)) console.log(`  · ${d.prod.name}  ←  ${d.urls[0]}`);
  process.exit(0);
}

/* ---------- download, conversione, caricamento ---------- */
await caricaTutte(db, lista);
