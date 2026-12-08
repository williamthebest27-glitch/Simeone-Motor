#!/usr/bin/env node
/* ============================================================
   Verifica della copia del catalogo: confronta la ricerca in
   memoria (api/_lib/ricerca.js) con le vecchie funzioni del
   database (catalog_search, catalog_facets, catalog_stats,
   vehicle_makes/models/engines) su migliaia di combinazioni:
   lingue, valute, categorie, testo, veicoli, marchi, filtri tecnici,
   prezzo massimo, ordinamenti, pagine.

   SOLO SUL DATABASE LOCALE: le vecchie funzioni leggono tutto il
   catalogo e sul piano gratuito online sono lente.
     1) npm run copia (o node scripts/copia-catalogo.mjs con le chiavi locali)
     2) node --env-file=<chiavi locali> scripts/verifica-copia.mjs [quante]
   Esce con codice 1 alla prima serie di differenze.
   ============================================================ */
import { createClient } from '@supabase/supabase-js';
import {
  cercaCatalogo, filtriCatalogo, statisticheCatalogo, marcheVeicoli, modelliVeicoli, motoriVeicoli, indiceCatalogo,
  indiceVeicoli, V
} from '../api/_lib/ricerca.js';

const url = process.env.SUPABASE_URL || '';
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error('✗ verifica solo sul database locale (SUPABASE_URL = 127.0.0.1 / localhost)');
  process.exit(1);
}
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY || '', { auth: { persistSession: false } });
const QUANTE = Number(process.argv[2]) || 3000;

// generatore pseudo-casuale ripetibile
let seme = 20261208;
const caso = () => ((seme = (seme * 1103515245 + 12345) % 2147483648) / 2147483648);
const uno = (/** @type {any[]} */ xs) => xs[Math.floor(caso() * xs.length)];
const alcuni = (/** @type {any[]} */ xs, n) => [...new Set(Array.from({ length: n }, () => uno(xs)))];

/** @param {string} fn @param {Record<string, unknown>} args */
async function rpc(fn, args) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

const idx = indiceCatalogo();
const veicoli = indiceVeicoli();
const categorie = [null, ...idx.categorie.map(c => c.slug)];
const marchi = [...new Set(idx.voci.map(e => e.p.brand).filter(Boolean))];
const parole = [...new Set(idx.voci.flatMap(e => String(e.p.name).split(/\s+/)).filter(w => w.length > 1))];
const extra = ['5x112', '5×112', '19', 'R19', 'felge', 'jante', 'cerchi', 'wheel', 'MTS', 'xyznulla', 'Ø', 'É', '  spazi  ', 'a b', 'ET35', '8.5', 'carbon'];
const idVeicoli = veicoli.veicoli.map(v => v[V.id]);
const marcheSlug = [...veicoli.perMarca.keys()];
const RATE = 0.9367;

let differenze = 0;
/** @param {string} cosa @param {unknown} atteso @param {unknown} ottenuto @param {unknown} args */
function confronta(cosa, atteso, ottenuto, args) {
  const a = JSON.stringify(atteso), b = JSON.stringify(ottenuto);
  if (a === b) return;
  differenze++;
  if (differenze <= 8) {
    console.error(`✗ ${cosa} diverso per ${JSON.stringify(args)}\n  database: ${a.slice(0, 600)}\n  copia:    ${b.slice(0, 600)}`);
  }
}

/** facets del database in forma confrontabile (gli attributi non hanno un ordine nel database) */
function normFacets(/** @type {any} */ f) {
  const attributes = Object.fromEntries(Object.entries(f.attributes || {}).sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, l]) => [k, /** @type {any[]} */ (l).map(x => `${x.value}|${x.label}|${x.count}`).sort()]));
  const ord = (/** @type {Record<string, number>} */ o) => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : 1)));
  return {
    total: f.total, categories: ord(f.categories), brands: (f.brands || []).map((/** @type {any} */ x) => ({ value: x.value, count: x.count })), availability: ord(f.availability), attributes,
    sale: f.sale, price_max: f.price_max == null ? null : Number(f.price_max)
  };
}

function argomenti() {
  const lang = uno(['it', 'de', 'fr', 'en']);
  const [currency, rate] = uno([['CHF', null], ['EUR', RATE], ['CHF', RATE], ['EUR', null]]);
  const category = caso() < 0.6 ? uno(categorie) : null;
  let q = null;
  const r = caso();
  if (r < 0.25) q = uno(parole);
  else if (r < 0.35) q = `${uno(parole)} ${uno(parole)}`;
  else if (r < 0.45) q = uno(extra);
  else if (r < 0.5) q = String(uno(parole)).toUpperCase().slice(0, 4);
  let make = null, model = null, vehicle = null;
  const v = caso();
  if (v < 0.12) vehicle = uno(idVeicoli);
  else if (v < 0.2) { make = uno(marcheSlug); if (caso() < 0.5) model = uno([...(veicoli.perMarca.get(make)?.keys() || [])]); }
  const sale = caso() < 0.08;
  return { lang, currency, rate, category, q, make, model, vehicle, sale };
}

const inizio = Date.now();
// 1) numeri della hero e cerca veicolo
confronta('catalog_stats', await rpc('catalog_stats', {}), statisticheCatalogo(), {});
const mk = await rpc('vehicle_makes', {});
confronta('vehicle_makes', mk.map((/** @type {any} */ m) => ({ slug: m.slug, name: m.name, models: Number(m.models) })), marcheVeicoli(), {});
for (const m of alcuni(marcheSlug, 40)) {
  const md = await rpc('vehicle_models', { p_make: m });
  confronta('vehicle_models', md.map((/** @type {any} */ x) => ({ ...x, engines: Number(x.engines) })), modelliVeicoli(m), { m });
  for (const mo of alcuni(md.map((/** @type {any} */ x) => x.slug), 3)) {
    const en = await rpc('vehicle_engines', { p_make: m, p_model: mo });
    // l'ordine del database tra motori uguali (stesso motore, anni, kW, carrozzeria) non è definito
    const chiave = (/** @type {any} */ x) => JSON.stringify([x.engine, x.year_from, x.power_kw, x.body]);
    const ord = (/** @type {any[]} */ l) => l.map(x => ({ ...x, products: Number(x.products) })).sort((a, b) => (chiave(a) < chiave(b) ? -1 : chiave(a) > chiave(b) ? 1 : a.id - b.id));
    confronta('vehicle_engines', ord(en), ord(motoriVeicoli(m, mo)), { m, mo });
  }
}

// 2) prodotto per prodotto: testi della ricerca libera e valori dei filtri
/** @param {string} tabella @param {string} colonne */
async function tutta(tabella, colonne) {
  /** @type {any[]} */ const out = [];
  for (let da = 0; ; da += 1000) {
    const { data, error } = await db.from(tabella).select(colonne).order('product_id').range(da, da + 999);
    if (error) throw new Error(`${tabella}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
const visibili = new Map(idx.voci.map(e => [e.id, e]));
for (const t of await tutta('catalogo_testi', 'product_id, comune, it, de, fr, en')) {
  const e = visibili.get(t.product_id);
  if (!e) continue;   // prodotto in una categoria nascosta: non entra nella ricerca
  // le varianti il database le unisce in un ordine qualunque: per la ricerca (parole senza spazi)
  // conta solo l'insieme delle parole del testo comune
  const parole = (/** @type {string} */ x) => x.split(/\s+/).sort().join(' ');
  confronta('catalogo_testi', [parole(t.comune), t.it, t.de, t.fr, t.en],
    [parole(e.testi.comune), e.testi.it, e.testi.de, e.testi.fr, e.testi.en], { id: t.product_id });
}
const filtriDb = new Map();
for (const f of await tutta('catalogo_filtri', 'product_id, key, val, label_it, label_de, label_fr, label_en')) {
  if (!visibili.has(f.product_id)) continue;
  filtriDb.set(`${f.product_id}|${f.key}|${f.val}`, [f.label_it, f.label_de, f.label_fr, f.label_en]);
}
const filtriJs = new Map();
for (const e of idx.voci) {
  for (const [k, valori] of e.filtri) for (const [val, et] of valori) filtriJs.set(`${e.id}|${k}|${val}`, [et.it, et.de, et.fr, et.en]);
}
confronta('catalogo_filtri (quanti)', filtriDb.size, filtriJs.size, {});
for (const [k, v] of filtriDb) confronta('catalogo_filtri', v, filtriJs.get(k) ?? null, { k });
console.log(`  ✓ testi di ricerca e valori dei filtri di ${visibili.size} prodotti (${filtriDb.size} valori)`);

// 3) ricerche e filtri
let ricerche = 0;
for (let i = 0; i < QUANTE && differenze < 8; i++) {
  const b = argomenti();
  const facetsDb = await rpc('catalog_facets', {
    p_lang: b.lang, p_category: b.category, p_q: b.q, p_make: b.make, p_model: b.model, p_vehicle: b.vehicle,
    p_sale: b.sale, p_currency: b.currency, p_rate: b.rate
  });
  const facetsJs = filtriCatalogo(b);
  confronta('catalog_facets', normFacets(facetsDb), normFacets(facetsJs), b);

  // filtri scelti tra i valori disponibili
  /** @type {Record<string, string[]>} */
  const attrs = {};
  const chiavi = Object.keys(facetsJs.attributes);
  if (chiavi.length && caso() < 0.5) {
    for (const k of alcuni(chiavi, 1 + Math.floor(caso() * 2))) attrs[k] = alcuni(facetsJs.attributes[k].map(x => x.value), 1 + Math.floor(caso() * 3));
  }
  const brands = facetsJs.brands.length && caso() < 0.25 ? alcuni(facetsJs.brands.map(x => x.value), 1 + Math.floor(caso() * 2)) : null;
  const avail = caso() < 0.15 ? alcuni(['in_stock', 'on_order', 'unavailable'], 2) : null;
  const priceMax = facetsJs.price_max && caso() < 0.25 ? Math.round(facetsJs.price_max * caso() * 100) / 100 : null;
  const sort = uno(['rel', 'rel', 'asc', 'desc', 'name']);
  const per = uno([24, 24, 48, 96, 1]);
  const pagine = Math.max(1, Math.ceil(facetsJs.total / per));
  const offset = (uno([0, 0, 0, 1, Math.floor(caso() * pagine)]) % pagine) * per;

  const s = { ...b, brands, avail, attrs, priceMax, sort, limit: per, offset };
  const resDb = await rpc('catalog_search', {
    p_lang: b.lang, p_category: b.category, p_q: b.q, p_make: b.make, p_model: b.model, p_vehicle: b.vehicle,
    p_brands: brands, p_avail: avail, p_attrs: attrs, p_sale: b.sale, p_price_max: priceMax,
    p_currency: b.currency, p_rate: b.rate, p_sort: sort, p_limit: per, p_offset: offset
  });
  const resJs = cercaCatalogo(s);
  confronta('catalog_search', { total: Number(resDb.total), ids: resDb.ids }, { total: resJs.total, ids: resJs.voci.map(e => e.id) }, s);
  ricerche++;
  if (ricerche % 250 === 0) console.log(`  … ${ricerche} combinazioni, ${differenze} differenze`);
}

const sec = ((Date.now() - inizio) / 1000).toFixed(0);
if (differenze) {
  console.error(`✗ ${differenze} differenze su ${ricerche} combinazioni (${sec} s)`);
  process.exit(1);
}
console.log(`✓ copia identica al database: ${ricerche} ricerche con filtri, numeri della hero e cerca veicolo (${sec} s)`);
