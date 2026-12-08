// @ts-check
/* ============================================================
   Copia del catalogo: i file che il sito pubblico legge al posto
   del database (catalogo, schede prodotto, cerca veicolo, sitemap).

   Li crea la build (scripts/copia-catalogo.mjs) nella cartella
   copia-catalogo/ e Vercel li mette dentro le funzioni che li usano
   (vercel.json → functions.includeFiles). Ogni istanza li legge una
   volta sola e li tiene in memoria: nessuna query per visita.

     meta.json            categorie, marchi, cambio, versione, data
     prodotti.json.gz     prodotti pubblicati (con varianti attive e
                          foto) per catalogo, ricerca, sitemap
     schede/xx.json.gz    descrizioni, testi SEO e compatibilità,
                          256 file scelti dallo slug (fileScheda)
     veicoli.json.gz      veicoli con almeno un prodotto pubblicato e
                          testi delle note di montaggio

   Le schede si tengono in memoria solo le più usate (MAX_SCHEDE).
   In locale (fuori da Vercel) la copia si può rigenerare con il
   server acceso: se meta.json cambia, i file si rileggono.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { HttpError } from './server.js';

export const COPIA_DIR = process.env.COPIA_CATALOGO_DIR || path.join(process.cwd(), 'copia-catalogo');
export const FORMATO_COPIA = 1;

const LOCALE = !process.env.VERCEL;
const MAX_SCHEDE = 64;
const memo = new Map();
/** file delle schede in memoria, dal meno recente @type {string[]} */
let schedeUsate = [];
let firma = '';
let controllatoIl = 0;

/** In locale: se la copia è stata rigenerata, dimentica quella in memoria. */
function controlla() {
  if (!LOCALE) return;
  const ora = Date.now();
  if (ora - controllatoIl < 1000) return;
  controllatoIl = ora;
  let f = '';
  try { f = String(fs.statSync(path.join(COPIA_DIR, 'meta.json')).mtimeMs); } catch { f = ''; }
  if (f !== firma) {
    firma = f;
    memo.clear();
    schedeUsate = [];
  }
}

/**
 * Un file della copia (JSON, anche compresso .gz), letto una volta.
 * @param {string} nome percorso dentro copia-catalogo/
 */
export function leggiCopia(nome) {
  controlla();
  const scheda = nome.startsWith('schede/');
  if (memo.has(nome)) {
    if (scheda) schedeUsate = [...schedeUsate.filter(n => n !== nome), nome];
    return memo.get(nome);
  }
  let buf;
  try {
    buf = fs.readFileSync(path.join(COPIA_DIR, nome));
  } catch (e) {
    console.error('[copia] file mancante:', nome, e instanceof Error ? e.message : e);
    throw new HttpError(503, 'Catalogo momentaneamente non disponibile, riprova tra poco.');
  }
  const val = JSON.parse((nome.endsWith('.gz') ? zlib.gunzipSync(buf) : buf).toString('utf8'));
  if (val?.formato != null && val.formato !== FORMATO_COPIA) {
    throw new HttpError(503, 'Catalogo momentaneamente non disponibile, riprova tra poco.');
  }
  memo.set(nome, val);
  if (scheda) {
    schedeUsate.push(nome);
    while (schedeUsate.length > MAX_SCHEDE) memo.delete(/** @type {string} */ (schedeUsate.shift()));
  }
  return val;
}

/** Il file c'è? (senza errori: per le schede di prodotti che non esistono) @param {string} nome */
export function esisteCopia(nome) {
  try { return fs.statSync(path.join(COPIA_DIR, nome)).isFile(); } catch { return false; }
}

/**
 * Struttura ricavata dai file (indici, mappe), calcolata una volta per
 * istanza e rifatta solo se la copia cambia.
 * @template T @param {string} chiave @param {() => T} crea @returns {T}
 */
export function ricavato(chiave, crea) {
  controlla();
  const k = '§' + chiave;
  if (!memo.has(k)) memo.set(k, crea());
  return memo.get(k);
}

/** Dati generali della copia. */
export function metaCopia() {
  return leggiCopia('meta.json');
}

/** File della scheda di un prodotto: 256 file, scelti dallo slug. @param {string} slug */
export function fileScheda(slug) {
  return `schede/${createHash('sha1').update(slug).digest('hex').slice(0, 2)}.json.gz`;
}
