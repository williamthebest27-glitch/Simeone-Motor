#!/usr/bin/env node
/* ============================================================
   IMPORT LISTINO CERCHI (formato wheel-master.ch "Felgen")

   Vale per i file 008_FelgenAversus, 009_FelgenWPWheels,
   010_FelgenMM: stesso tracciato, colonne in tedesco, ";".

   Uso:
     npm run import:felgen -- "<file.csv>" [--categoria cerchi]
                              [--dry-run] [--senza-immagini]

   Cosa fa:
     • raggruppa le righe in prodotti = marca + modello + finitura
       (una foto per prodotto), le misure diventano varianti;
     • legge misure, foratura ed ET dalla descrizione, che concorda
       col codice articolo (in 3 righe le colonne numeriche no);
     • traduce colori e finiture in italiano;
     • prezzo pubblico = VK1 (CHF), prezzo d'acquisto = VK5 (solo
       pannello); disponibilità "su ordinazione" (la giacenza del
       file è sempre 12, non è un dato reale);
     • scarica le foto dal fornitore, le converte in WebP e le
       carica nello storage del sito;
     • prodotti con foto → pubblicati, senza foto → bozza.

   Rilanciarlo è sicuro: i prodotti già importati (import_key)
   non vengono toccati nei testi né nello stato; si aggiornano
   solo prezzi e dati tecnici delle varianti, e si aggiungono le
   varianti nuove.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const flag = name => args.includes('--' + name);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i > -1 ? args[i + 1] : def; };

if (!file) {
  console.error('Uso: npm run import:felgen -- "<file.csv>" [--categoria cerchi] [--dry-run] [--senza-immagini]');
  process.exit(1);
}
const DRY = flag('dry-run');
const NO_IMG = flag('senza-immagini');
const CATEGORY_SLUG = opt('categoria', 'cerchi');

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!DRY && (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)) {
  console.error('Mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (file .env.local).');
  process.exit(1);
}

/* ---------- CSV ---------- */
function parseCsv(text) {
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
    else if (ch === ';') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/* ---------- traduzioni ---------- */
const COLORI = { SCHWARZ: 'Nero', SILBER: 'Argento', ANTHRAZIT: 'Antracite', BRONZE: 'Bronzo', GUNMETAL: 'Gunmetal', WEISS: 'Bianco', GOLD: 'Oro', GRAU: 'Grigio' };

const FINITURE = {
  'GLANZ-SCHWARZ': 'Nero lucido',
  'GLANZ-SCHWARZ SCHWARZ-POLIERT': 'Nero lucido, frontale lucidato nero',
  'GLANZ-SCHWARZ SCHWARZ-POL': 'Nero lucido, frontale lucidato nero',
  'GLANZ-SCHWARZ POLIERT': 'Nero lucido, frontale lucidato',
  'GLANZ-SCHWARZ SPARKLING': 'Nero lucido sparkling',
  'MATT-SCHWARZ': 'Nero opaco',
  'MATT-SCHWARZ SATIN': 'Nero opaco satinato',
  'MATT-SCHWARZ FRONTPOLIERT': 'Nero opaco, frontale lucidato',
  'GLANZ-SILBER': 'Argento lucido',
  'GLANZ-SILBER GEBÜRSTET': 'Argento lucido spazzolato',
  'GLANZ-SILBER POLIERT': 'Argento lucido, frontale lucidato',
  'GLANZ-SILBER FRONTPOLIERT': 'Argento lucido, frontale lucidato',
  'SILBER POLIERT': 'Argento, frontale lucidato',
  'SILBER': 'Argento',
  'MATT-SILBER': 'Argento opaco',
  'STEALTH MATT-GRAU': 'Grigio opaco Stealth',
  'ANTHRAZITGRAU GEBÜRSTET': 'Grigio antracite spazzolato',
  'GLANZ-ANTHRAZIT SPARKLING': 'Antracite lucido sparkling',
  'GLANZ-ANTHRAZIT SPARKLIN': 'Antracite lucido sparkling',
  'MATT-ANTHRAZIT': 'Antracite opaco',
  'CARBON-GRAPHIT SCHWARZ': 'Grafite carbon nero',
  'GLANZ-BRONZE GOLD-GEBÜRSTET': 'Bronzo lucido, spazzolato oro',
  'GLANZ-BRONZE BRONZE-GEBÜRSTET': 'Bronzo lucido, spazzolato bronzo',
  'SATIN MATT-BRONZE': 'Bronzo opaco satinato',
  'MATT-BRONZE': 'Bronzo opaco',
  'BRONZE GEBÜRSTET, FACE 2': 'Bronzo spazzolato, Face 2',
  'BRONZE GEBÜRSTET, INOX LIPPE, FACE 2': 'Bronzo spazzolato, canale inox, Face 2',
  'SIGNATURE EDITION, TITANIUM GEB.': 'Signature Edition, titanio spazzolato',
  'GLANZ-GUNMETAL': 'Gunmetal lucido',
  'MATT GUNMETAL': 'Gunmetal opaco',
  'MATT-GUNMETAL': 'Gunmetal opaco',
  'SATIN MATT-GUNMETAL': 'Gunmetal opaco satinato',
  'GUNMETAL FRONTPOLIERT': 'Gunmetal, frontale lucidato',
  'GLANZ-SCHWARZ FRONTPOLIERT': 'Nero lucido, frontale lucidato',
  'GLANZ-SCHWARZ RANDPOLIERT': 'Nero lucido, bordo lucidato',
  'MATT-SCHWARZ RANDPOLIERT': 'Nero opaco, bordo lucidato',
  'SATIN MATT-SCHWARZ RANDPOLIERT': 'Nero opaco satinato, bordo lucidato',
  'MATT-SCHWARZ BRONZE-RANDPOLIERT': 'Nero opaco, bordo lucidato bronzo',
  'GLANZ-ANTHRAZIT': 'Antracite lucido',
  'ANTHRAZIT FRONTPOLIERT': 'Antracite, frontale lucidato',
  'MATT-ANTHRAZIT FRONTPOLIERT': 'Antracite opaco, frontale lucidato'
};
const PAROLE = [
  [/GLANZ-?/g, 'lucido '], [/MATT-?/g, 'opaco '], [/SATIN/g, 'satinato'], [/SCHWARZ/g, 'nero'],
  [/SILBER/g, 'argento'], [/BRONZE/g, 'bronzo'], [/ANTHRAZIT(GRAU)?/g, 'antracite'], [/GRAU/g, 'grigio'],
  [/GEBÜRSTET|GEB\./g, 'spazzolato'], [/RANDPOLIERT/g, 'bordo lucidato'], [/FRONTPOLIERT/g, 'frontale lucidato'],
  [/POLIERT/g, 'lucidato'], [/GUNMETAL/g, 'gunmetal'], [/WEISS/g, 'bianco']
];

const avvisi = [];
const avvisa = (sku, msg) => avvisi.push(`${sku}: ${msg}`);

function traduciFinitura(raw, sku) {
  // abbreviazioni del gestionale del fornitore (es. "FRONTPOL.")
  const k = raw.toUpperCase().replace(/\s+/g, ' ').replace(/(^|\s)FRONTPOL\.?$/, '$1FRONTPOLIERT').trim();
  if (!k) return '';
  if (FINITURE[k]) return FINITURE[k];
  let t = k;
  for (const [re, it] of PAROLE) t = t.replace(re, it);
  t = t.replace(/\s+/g, ' ').trim().toLowerCase();
  t = t.charAt(0).toUpperCase() + t.slice(1);
  avvisa(sku, `finitura "${raw}" non in tabella, tradotta come "${t}"`);
  return t;
}

const num = s => {
  if (s == null || String(s).trim() === '') return null;
  const n = Number(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const titleCase = s => s.toLowerCase().replace(/(^|[\s-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/×/g, 'x').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 150).replace(/-+$/, '');
const fmt = n => (n == null ? '' : String(Math.round(n * 100) / 100));

/* ---------- lettura righe ---------- */
const SIZE_RE = /(\d+(?:[.,]\d+)?)\s*X\s*(\d+(?:[.,]\d+)?)\s+(\d)\s*X\s*(\d+(?:[.,]\d+)?)\s+ET\s*(-?\d+(?:[.,]\d+)?)/i;

function leggiRiga(r) {
  const sku = r.ARTIKELNR;
  let desc = r.BEZEICHNUNG.replace(/\s+/g, ' ').trim();
  let badge = null;
  if (/^\[AKTION\]/i.test(desc)) badge = 'sale';
  if (/^\[LIQ\]/i.test(desc)) badge = 'clearance';
  desc = desc.replace(/^\[[A-Z]+\]\s*/i, '');

  const m = desc.match(SIZE_RE);
  if (!m) { avvisa(sku, `descrizione non leggibile, riga saltata: "${r.BEZEICHNUNG}"`); return null; }

  const brand = r.FREIFELD29 ? r.FREIFELD29.trim() : titleCase(r.GRUPPE || desc.split(' ')[0]);
  let prefix = desc.slice(0, m.index).trim();
  prefix = prefix.replace(new RegExp('^' + brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), '');
  prefix = prefix.replace(/\((NEW|NEU)\)/ig, '').replace(/\s+/g, ' ').trim();
  const model = r.FREIFELD30 || titleCase(prefix);

  let rest = desc.slice(m.index + m[0].length).trim();
  let hub = null;
  const hm = rest.match(/^Ø?\s*(\d+(?:[.,]\d+)?)\s*(?:MM?)?(?=\s|$)/i);
  if (hm) { hub = num(hm[1]); rest = rest.slice(hm[0].length).trim(); }

  const note = [];
  if (/\(FLOW FORGED\)/i.test(rest)) { note.push('Flow Forged'); rest = rest.replace(/\(FLOW FORGED\)/ig, ''); }
  // "Occasion!!!!" o "OCC." = pezzo d'occasione
  const OCC = /occasion!*|(^|\s)occ\.?(?=\s|$)/ig;
  if (OCC.test(rest)) { note.push('Occasione'); rest = rest.replace(OCC, ' '); }
  rest = rest.replace(/\s*!+(?=\s|$)/g, ' ');
  // descrizione troncata a 80 caratteri dal gestionale del fornitore
  rest = rest.replace(/\s\([A-Z]?$/i, '').replace(/\s+/g, ' ').trim();

  const spec = {
    larghezza: num(m[1]), diametro: num(m[2]),
    foratura: `${m[3]}x${fmt(num(m[4]))}`, et: num(m[5]),
    foro_centrale: hub ?? num(r.FREIFELD27), peso: num(r.GRUNDGEWICHT)
  };

  // le colonne numeriche, quando presenti, devono coincidere con la descrizione
  if (r.FREIFELD23) {
    const campi = { foratura: r.FREIFELD23.replace('/', 'x'), larghezza: num(r.FREIFELD24), diametro: num(r.FREIFELD25), et: num(r.FREIFELD26) };
    for (const [k, v] of Object.entries(campi)) {
      const a = typeof v === 'number' ? v : String(v);
      const b = typeof spec[k] === 'number' ? spec[k] : String(spec[k]);
      if (v != null && a !== b) avvisa(sku, `${k}: descrizione ${b}, colonna ${a} → uso la descrizione (coincide col codice articolo)`);
    }
  }

  const vk1 = num(r.VK1), vk5 = num(r.VK5);
  if (vk1 && vk5 && Math.abs(vk5 / vk1 - 0.7) > 0.01) {
    avvisa(sku, `prezzo d'acquisto anomalo: VK5 ${vk5} = ${Math.round(vk5 / vk1 * 100)}% di VK1 ${vk1} (di solito 70%)`);
  }

  const finRaw = rest;
  const colore = r.FREIFELD28 ? (COLORI[r.FREIFELD28.toUpperCase()] || r.FREIFELD28) : null;

  return {
    sku, brand, model, badge, spec, note,
    finRaw, finitura: traduciFinitura(finRaw, sku),
    colore, image: (r.FREIFELD22 || '').replace(/^http:\/\//i, 'https://'),
    price: vk1, cost: vk5, supplierRef: r.LFDNR || null
  };
}

function coloreDaFinitura(fin) {
  const f = fin.toLowerCase();
  for (const c of ['nero', 'argento', 'antracite', 'bronzo', 'gunmetal', 'grigio', 'bianco', 'oro']) {
    if (f.includes(c)) return c.charAt(0).toUpperCase() + c.slice(1);
  }
  return null;
}

/* ---------- raggruppamento in prodotti ---------- */
const text = fs.readFileSync(file, 'utf8');
const righe = parseCsv(text).map(leggiRiga).filter(Boolean);

const gruppi = new Map();
for (const v of righe) {
  const imgKey = v.image ? path.posix.basename(path.posix.dirname(new URL(v.image).pathname)) + '/' + path.posix.basename(new URL(v.image).pathname) : '';
  const key = `felgen:${slugify(v.brand)}:${slugify(v.model)}:${imgKey ? slugify(imgKey) : 'senza-foto'}`;
  if (!gruppi.has(key)) gruppi.set(key, { key, brand: v.brand, model: v.model, images: [], varianti: [] });
  const g = gruppi.get(key);
  g.varianti.push(v);
  // stesso prodotto, URL scritti in modi diversi (es. tribute-an / tribute_an): li provo tutti
  if (v.image && !g.images.includes(v.image)) g.images.push(v.image);
}

// Stesso modello e stessa finitura con foto diverse (es. 457.png / wp457.png) o
// senza foto: è lo stesso prodotto. Si tiene la chiave del primo gruppo, così
// i reimport dei listini già caricati non cambiano.
const finituraPrincipale = g => {
  const c = new Map();
  for (const v of g.varianti) c.set(v.finitura, (c.get(v.finitura) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0][0];
};
const uniti = new Map();
for (const g of gruppi.values()) {
  const k = `${slugify(g.brand)}|${slugify(g.model)}|${finituraPrincipale(g)}`;
  const prev = uniti.get(k);
  if (!prev) { uniti.set(k, g); continue; }
  prev.varianti.push(...g.varianti);
  for (const u of g.images) if (!prev.images.includes(u)) prev.images.push(u);
}

const prodotti = [];
const slugUsati = new Set();
for (const g of uniti.values()) {
  const conta = new Map();
  for (const v of g.varianti) conta.set(v.finitura, (conta.get(v.finitura) || 0) + 1);
  const ordinate = [...conta.entries()].sort((a, b) => b[1] - a[1]);
  const finituraUnica = ordinate.length === 1 || ordinate[0][1] > 1;
  const finitura = finituraUnica ? ordinate[0][0] : '';
  const colore = g.varianti.find(v => v.colore)?.colore || coloreDaFinitura(finitura) || null;

  const name = finitura ? `${g.brand} ${g.model} – ${finitura}` : `${g.brand} ${g.model}`;
  let slug = slugify(finitura ? `${g.brand} ${g.model} ${finitura}` : `${g.brand} ${g.model}`);
  let s = slug, i = 2;
  while (slugUsati.has(s)) s = `${slug}-${i++}`;
  slugUsati.add(s);

  const varianti = g.varianti
    .sort((a, b) => a.spec.diametro - b.spec.diametro || a.spec.larghezza - b.spec.larghezza
      || a.spec.foratura.localeCompare(b.spec.foratura) || a.spec.et - b.spec.et)
    .map((v, idx) => {
      const attributes = { ...v.spec };
      if (v.finitura && v.finitura !== finitura) attributes.finitura = v.finitura;
      if (v.note.length) attributes.nota = v.note.join(', ');
      const label = `${fmt(v.spec.larghezza)}×${fmt(v.spec.diametro)}" · ${v.spec.foratura.replace('x', '×')} · ET${fmt(v.spec.et)}`
        + (attributes.finitura ? ` · ${attributes.finitura}` : '')
        + (attributes.nota ? ` · ${attributes.nota}` : '');
      return {
        sku: v.sku, label, attributes, price: v.price, cost_price: v.cost,
        availability: 'on_order', sort_order: idx, supplier_ref: v.supplierRef
      };
    });

  const diametri = [...new Set(varianti.map(v => v.attributes.diametro))].sort((a, b) => a - b);
  const forature = [...new Set(varianti.map(v => v.attributes.foratura.replace('x', '×')))];
  const badge = g.varianti.find(v => v.badge)?.badge || null;
  const misure = diametri.length > 1 ? `da ${fmt(diametri[0])}" a ${fmt(diametri.at(-1))}"` : `${fmt(diametri[0])}"`;
  const short = `Cerchio in lega ${g.brand} ${g.model}${finitura ? `, finitura ${finitura.toLowerCase()}` : ''}. `
    + `${varianti.length} ${varianti.length === 1 ? 'misura disponibile' : 'misure disponibili'} ${misure}, `
    + `${forature.length === 1 ? 'foratura' : 'forature'} ${forature.join(', ')}.`;

  prodotti.push({
    import_key: g.key, name, slug: s, brand: g.brand,
    sku: `${slugify(g.brand)}-${slugify(g.model)}${finitura ? '-' + slugify(colore || finitura) : ''}`.toUpperCase().slice(0, 60),
    short_description: short,
    attributes: { ...(colore ? { colore } : {}), ...(finitura ? { finitura } : {}) },
    badge, images: g.images, varianti,
    seo_title: `${name} | Cerchi in lega`.slice(0, 120),
    seo_description: short.slice(0, 320)
  });
}

// SKU prodotto univoci
const skuUsati = new Map();
for (const p of prodotti) {
  const base = p.sku; let n = skuUsati.get(base) || 0;
  if (n) p.sku = `${base}-${n + 1}`;
  skuUsati.set(base, n + 1);
}

console.log(`\n${path.basename(file)}: ${righe.length} righe → ${prodotti.length} prodotti, ${prodotti.reduce((s, p) => s + p.varianti.length, 0)} varianti`);
console.log(`  con foto nel listino: ${prodotti.filter(p => p.images.length).length} · senza: ${prodotti.filter(p => !p.images.length).length}`);

if (DRY) {
  for (const p of prodotti) console.log(`  · ${p.name}  [${p.varianti.length} var.]  /prodotti/${p.slug}${p.badge ? '  (' + p.badge + ')' : ''}`);
  if (avvisi.length) { console.log('\nAvvisi:'); avvisi.forEach(a => console.log('  ! ' + a)); }
  process.exit(0);
}

/* ---------- scrittura su Supabase ---------- */
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const must = (res, cosa) => { if (res.error) { console.error(`✗ ${cosa}: ${res.error.message}`); process.exit(1); } return res.data; };

const cat = must(await db.from('categories').select('id, name').eq('slug', CATEGORY_SLUG).maybeSingle(), 'lettura categoria');
if (!cat) { console.error(`✗ categoria "${CATEGORY_SLUG}" inesistente`); process.exit(1); }

async function caricaFoto(prod, url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'simeone-motor-import/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const input = Buffer.from(await res.arrayBuffer());
  const img = sharp(input).rotate().resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 });
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  const storagePath = `${prod.id}/${prod.slug}.webp`;
  must(await db.storage.from('product-images').upload(storagePath, data, { contentType: 'image/webp', upsert: true }), 'upload foto');
  must(await db.from('product_images').insert({
    product_id: prod.id, storage_path: storagePath, alt: prod.name, sort_order: 0, is_primary: true,
    width: info.width, height: info.height, size_bytes: data.length, mime_type: 'image/webp'
  }), 'registrazione foto');
  return { in: input.length, out: data.length };
}

let creati = 0, aggiornati = 0, varNuove = 0, varAgg = 0, foto = 0, fotoKo = 0, kbIn = 0, kbOut = 0;
const source = { supplier: 'wheel-master.ch', file: path.basename(file), imported_at: new Date().toISOString() };

for (const p of prodotti) {
  let prod = must(await db.from('products').select('id, slug, name').eq('import_key', p.import_key).maybeSingle(), 'lettura prodotto');

  if (!prod) {
    let fotoOk = false;
    prod = must(await db.from('products').insert({
      category_id: cat.id, import_key: p.import_key, name: p.name, slug: p.slug, sku: p.sku, brand: p.brand,
      short_description: p.short_description, attributes: p.attributes, badge: p.badge,
      currency: 'CHF', price_visible: true, availability: 'on_order',
      seo_title: p.seo_title, seo_description: p.seo_description, status: 'draft', source
    }).select('id, slug, name').single(), `creazione ${p.name}`);
    creati++;

    if (!NO_IMG) {
      const errori = [];
      for (const url of p.images) {
        try {
          const r = await caricaFoto(prod, url);
          foto++; kbIn += r.in; kbOut += r.out; fotoOk = true;
          break;
        } catch (e) { errori.push(`${url} (${e.message})`); }
      }
      if (!fotoOk && p.images.length) { fotoKo++; avvisa(p.sku, `foto non disponibile dal fornitore: ${errori.join(', ')} → prodotto lasciato in bozza`); }
    }
    if (fotoOk) must(await db.from('products').update({ status: 'published' }).eq('id', prod.id), 'pubblicazione');
    else if (!p.images.length) avvisa(p.sku, 'nessuna foto nel listino → prodotto lasciato in bozza');
  } else {
    aggiornati++;
  }

  const esistenti = must(await db.from('product_variants').select('id, sku').eq('product_id', prod.id), 'lettura varianti');
  const perSku = new Map(esistenti.map(v => [v.sku, v.id]));
  const nuove = p.varianti.filter(v => !perSku.has(v.sku)).map(v => ({ ...v, product_id: prod.id }));
  if (nuove.length) { must(await db.from('product_variants').insert(nuove), `varianti ${p.name}`); varNuove += nuove.length; }
  for (const v of p.varianti.filter(v => perSku.has(v.sku))) {
    must(await db.from('product_variants').update({
      label: v.label, attributes: v.attributes, price: v.price, cost_price: v.cost_price, supplier_ref: v.supplier_ref
    }).eq('id', perSku.get(v.sku)), `aggiornamento ${v.sku}`);
    varAgg++;
  }
  process.stdout.write('.');
}

console.log(`\n\n✓ prodotti creati: ${creati} · già presenti: ${aggiornati}`);
console.log(`✓ varianti nuove: ${varNuove} · aggiornate: ${varAgg}`);
console.log(`✓ foto caricate: ${foto} (${Math.round(kbIn / 1024)} KB originali → ${Math.round(kbOut / 1024)} KB WebP)${fotoKo ? ` · non scaricate: ${fotoKo}` : ''}`);
if (avvisi.length) { console.log(`\nAvvisi (${avvisi.length}):`); avvisi.forEach(a => console.log('  ! ' + a)); }
