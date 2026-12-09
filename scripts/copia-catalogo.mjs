#!/usr/bin/env node
/* ============================================================
   Copia del catalogo per il sito pubblico → copia-catalogo/
   (formato e lettura: api/_lib/copia.js).

   Il sito pubblico non interroga il database a ogni visita: legge
   questi file, creati a ogni build su Vercel. La copia si rinnova
   ogni notte se nel pannello è cambiato qualcosa, oppure subito con
   "Aggiorna il sito" (api/admin/aggiorna-sito.js).

   Traffico dal database (piano gratuito: 5 GB al mese): si scaricano
   solo i prodotti cambiati dall'ultima copia. Ogni prodotto ha una
   versione (trigger della migrazione 20261208120000_copia_catalogo);
   lo stato completo della copia precedente si ritrova
     • in node_modules/.cache/copia-catalogo/ (cache di build), oppure
     • sul sito pubblicato, in /_copia/<codice>.json.gz: il codice
       deriva dalla chiave service role, quindi non si indovina (il
       contenuto è comunque solo ciò che il sito già mostra).
   Senza copia precedente si scarica tutto (una volta sola).

   Nella copia entrano solo prodotti pubblicati, varianti attive,
   foto, compatibilità, veicoli e categorie: mai prezzo d'acquisto,
   fornitore, bozze, richieste o dati dei clienti.

   Uso:  npm run copia        (database di .env.local)
         chiamato da scripts/build-dist.mjs a ogni build
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { FORMATO_COPIA, fileScheda } from '../api/_lib/copia.js';
import { pgTesto, pgVero } from '../api/_lib/ricerca.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.COPIA_CATALOGO_DIR || path.join(ROOT, 'copia-catalogo');
const CACHE_LOCALE = path.join(ROOT, 'node_modules', '.cache', 'copia-catalogo', 'stato.json.gz');
const BLOCCO_PRODOTTI = 250;
const BLOCCO_COMPAT = 60;
const PARALLELE = 2;

const gz = (/** @type {unknown} */ x) => zlib.gzipSync(JSON.stringify(x), { level: 9 });
const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
const pausa = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));

/** Codice del file con lo stato completo, sul sito pubblicato. @param {string} chiave */
export function codiceCopia(chiave) {
  return sha('copia-catalogo|' + chiave).slice(0, 40);
}

/** @param {import('@supabase/supabase-js').SupabaseClient} db @param {string} fn @param {Record<string, unknown>} [args] */
async function rpc(db, fn, args) {
  for (let tentativo = 1; ; tentativo++) {
    const { data, error } = await db.rpc(fn, args);
    if (!error) return data;
    if (tentativo >= 4) throw new Error(`${fn}: ${error.message}`);
    console.warn(`  … ${fn} non riuscita (${error.message}), riprovo`);
    await pausa(1500 * tentativo);
  }
}

/** Esegue i compiti al massimo `n` per volta. @template T @param {(() => Promise<T>)[]} compiti @param {number} n */
async function aBlocchi(compiti, n) {
  /** @type {T[]} */
  const out = new Array(compiti.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, compiti.length) }, async () => {
    while (i < compiti.length) { const k = i++; out[k] = await compiti[k](); }
  }));
  return out;
}

/** @template T @param {T[]} xs @param {number} n @returns {T[][]} */
const aPezzi = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/**
 * Stato della copia precedente, se è dello stesso database.
 * @param {{ origine: string, epoca: string, chiave: string }} atteso
 */
async function statoPrecedente(atteso) {
  const valido = (/** @type {any} */ s) => s && s.formato === FORMATO_COPIA && s.origine === atteso.origine && s.epoca === atteso.epoca;
  try {
    const s = JSON.parse(zlib.gunzipSync(fs.readFileSync(CACHE_LOCALE)).toString('utf8'));
    if (valido(s)) return { s, da: 'cache di build' };
  } catch { /* nessuna cache locale */ }
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || (process.env.SITE_URL || '').replace(/^https?:\/\//, '');
  if (!host) return null;
  const url = `https://${host.replace(/\/+$/, '')}/_copia/${codiceCopia(atteso.chiave)}.json.gz`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // la CDN può già averlo decompresso
    const testo = buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
    const s = JSON.parse(testo);
    if (valido(s)) return { s, da: 'sito pubblicato' };
  } catch (e) {
    console.warn('  … copia precedente non letta dal sito:', e instanceof Error ? e.message : e);
  }
  return null;
}

/** Prodotto per catalogo e ricerca, e la parte che serve solo alla sua pagina. @param {any} p */
function dividi(p) {
  const { description, seo_title, seo_description, translations, fit, ...lista } = p;
  /** @type {Record<string, any>} */ const trLista = {};
  /** @type {Record<string, any>} */ const trScheda = {};
  for (const [l, t] of Object.entries(translations || {})) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) { trLista[l] = t; continue; }
    const { description: d, seo_title: st, seo_description: sd, ...altro } = t;
    trLista[l] = altro;
    /** @type {Record<string, unknown>} */ const x = {};
    if (d !== undefined) x.description = d;
    if (st !== undefined) x.seo_title = st;
    if (sd !== undefined) x.seo_description = sd;
    if (Object.keys(x).length) trScheda[l] = x;
  }
  return {
    lista: { ...lista, translations: trLista },
    scheda: { d: { description, seo_title, seo_description, translations: trScheda }, fit: fit || null }
  };
}

/**
 * Crea la copia del catalogo.
 * @param {{ distDir?: string | null }} [opz] distDir: dove mettere lo stato completo per la prossima build
 */
export async function creaCopia(opz = {}) {
  const url = process.env.SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) throw new Error('copia del catalogo: mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY');
  const db = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false } });
  const inizio = Date.now();
  let scaricati = 0;
  const conta = (/** @type {unknown} */ x) => { scaricati += JSON.stringify(x ?? null).length; return x; };

  // 1) indice: versioni, posizioni dei nomi, marchi (leggero)
  const indice = conta(await rpc(db, 'copia_catalogo_indice'));
  const stato = indice.stato;
  const origine = sha(url);
  const prec = await statoPrecedente({ origine, epoca: stato.epoca, chiave });
  /** @type {Record<string, { v: number, p: any }>} */
  const vecchi = prec?.s.prodotti || {};

  // 2) prodotti nuovi o cambiati (con varianti, foto e compatibilità)
  /** @type {Record<string, { v: number, p: any }>} */
  const prodotti = {};
  /** @type {string[]} */
  const daScaricare = [];
  for (const [id, versione] of indice.prodotti) {
    const x = vecchi[id];
    if (x && x.v === versione) prodotti[id] = x;
    else daScaricare.push(id);
  }
  console.log(`  copia precedente: ${prec ? `${prec.da}, ${Object.keys(prodotti).length} prodotti invariati` : 'nessuna'}; da scaricare: ${daScaricare.length}`);

  const versioneDi = new Map(indice.prodotti.map((/** @type {any[]} */ r) => [r[0], r[1]]));
  /** @type {any[]} */
  const scaricatiProdotti = (await aBlocchi(aPezzi(daScaricare, BLOCCO_PRODOTTI).map(ids => async () =>
    conta(await rpc(db, 'copia_catalogo_prodotti', { p_ids: ids })) || []), PARALLELE)).flat();
  /** @type {Record<string, any>} */
  const compat = Object.assign({}, ...await aBlocchi(aPezzi(daScaricare, BLOCCO_COMPAT).map(ids => async () =>
    conta(await rpc(db, 'copia_catalogo_compatibilita', { p_ids: ids })) || {}), PARALLELE));
  for (const p of scaricatiProdotti) {
    p.fit = compat[p.id] || null;
    prodotti[p.id] = { v: /** @type {number} */ (versioneDi.get(p.id)), p };
  }

  // 3) veicoli e note di montaggio: solo se sono cambiati
  /** @type {{ veicoli: any[][], testi: any[][] }} */
  let veicoliDb;
  const pv = prec?.s.veicoli;
  if (pv && pv.versione === stato.veicoli && pv.testi === stato.testi) veicoliDb = pv.dati;
  else veicoliDb = conta(await rpc(db, 'copia_catalogo_veicoli'));

  // 4) categorie e cambio (piccoli: sempre)
  const { data: categorie, error: eCat } = await db.from('categories')
    .select('id, parent_id, name, slug, description, sort_order, active, spec_fields, image_path, translations, vehicle_type')
    .order('sort_order').order('name');
  if (eCat) throw new Error('categorie: ' + eCat.message);
  conta(categorie);
  const { data: cambio, error: eCambio } = await db.from('site_settings').select('value').eq('key', 'eur_chf').maybeSingle();
  if (eCambio) throw new Error('cambio: ' + eCambio.message);

  // ---------- file del sito ----------
  const rankDi = new Map(indice.prodotti.map((/** @type {any[]} */ r) => [r[0], r.slice(2, 6)]));
  /** @type {any[]} */ const lista = [];
  /** @type {Map<string, Record<string, any>>} */ const schede = new Map();
  /** @type {Map<number, number>} */ const prodottiPerVeicolo = new Map();
  let varianti = 0, abbinamenti = 0;
  for (const [id] of indice.prodotti) {
    const x = prodotti[id];
    if (!x) continue;                     // tolto dalla pubblicazione durante la copia
    const { lista: l, scheda } = dividi(x.p);
    const f = [...new Set((scheda.fit?.r || []).map((/** @type {any[]} */ r) => r[1]))].sort((a, b) => a - b);
    for (const v of f) prodottiPerVeicolo.set(v, (prodottiPerVeicolo.get(v) || 0) + 1);
    lista.push({ ...l, r: rankDi.get(id), f });
    varianti += (l.product_variants || []).length;
    abbinamenti += scheda.fit?.r?.length || 0;
    const nome = fileScheda(l.slug);
    let file = schede.get(nome);
    if (!file) schede.set(nome, (file = {}));
    file[l.slug] = scheda;
  }
  if (indice.prodotti.length > 0 && lista.length === 0) throw new Error('copia del catalogo vuota: nessun prodotto scaricato');

  const veicoli = veicoliDb.veicoli
    .filter(v => prodottiPerVeicolo.has(v[0]))
    .map(v => [...v, prodottiPerVeicolo.get(v[0])]);
  const chiaviFiltro = [...new Set(categorie.flatMap(c => (Array.isArray(c.spec_fields) ? c.spec_fields : [])
    .filter(fld => fld && fld.key != null && pgVero(fld.filterable)).map(fld => pgTesto(fld.key))))].sort();

  const meta = {
    formato: FORMATO_COPIA,
    versione: stato.versione,
    epoca: stato.epoca,
    creata: new Date().toISOString(),
    cambio: cambio?.value || null,
    categorie,
    marche: indice.marche,
    chiaviFiltro,
    conteggi: { prodotti: lista.length, varianti, veicoli: veicoli.length, abbinamenti }
  };

  // scrittura: prima in una cartella nuova, poi al posto della vecchia
  const tmp = OUT + '.nuova';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmp, 'schede'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'prodotti.json.gz'), gz({ formato: FORMATO_COPIA, versione: stato.versione, prodotti: lista }));
  for (const [nome, file] of schede) fs.writeFileSync(path.join(tmp, nome), gz({ formato: FORMATO_COPIA, schede: file }));
  fs.writeFileSync(path.join(tmp, 'veicoli.json.gz'), gz({ formato: FORMATO_COPIA, veicoli, testi: veicoliDb.testi }));
  fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify(meta));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.renameSync(tmp, OUT);

  // stato completo per la prossima copia
  const statoCompleto = gz({
    formato: FORMATO_COPIA, origine, epoca: stato.epoca, versione: stato.versione, prodotti,
    veicoli: { versione: stato.veicoli, testi: stato.testi, dati: veicoliDb }
  });
  fs.mkdirSync(path.dirname(CACHE_LOCALE), { recursive: true });
  fs.writeFileSync(CACHE_LOCALE, statoCompleto);
  if (opz.distDir) {
    fs.mkdirSync(path.join(opz.distDir, '_copia'), { recursive: true });
    fs.writeFileSync(path.join(opz.distDir, '_copia', `${codiceCopia(chiave)}.json.gz`), statoCompleto);
  }

  const kb = (/** @type {string} */ f) => Math.round(fs.statSync(path.join(OUT, f)).size / 1024);
  const schedeKb = Math.round([...schede.keys()].reduce((s, n) => s + fs.statSync(path.join(OUT, n)).size, 0) / 1024);
  console.log(`✓ copia del catalogo → copia-catalogo/ (versione ${stato.versione}): ${lista.length} prodotti, ${varianti} varianti, `
    + `${veicoli.length} veicoli, ${abbinamenti} abbinamenti; prodotti ${kb('prodotti.json.gz')} KB, schede ${schedeKb} KB, `
    + `veicoli ${kb('veicoli.json.gz')} KB; dal database ~${(scaricati / 1048576).toFixed(1)} MB in ${((Date.now() - inizio) / 1000).toFixed(1)} s`);
  return meta;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  creaCopia().catch(e => { console.error('✗', e instanceof Error ? e.message : e); process.exit(1); });
}
