// @ts-check
/* ============================================================
   Ricerca nel catalogo sulla copia in memoria (vedi copia.js).

   Stesse regole delle funzioni del database che il sito usava
   prima (catalog_base, catalog_priced, catalog_search,
   catalog_facets, catalog_stats, vehicle_makes/models/engines:
   migrazioni 20261205120200, 20261206160000 e 20261206180000):
     • ricerca libera: ogni parola deve comparire nel testo comune
       (nome, marca, codici, attributi, varianti) o in quello della
       lingua (nome tradotto, descrizione breve);
     • filtri tecnici per variante (con l'attributo del prodotto come
       riserva), elenchi "5x112, 5x120" per foratura/diametro/…;
     • prezzo "da" delle sole varianti che soddisfano i filtri, prezzo
       per il cliente (prezzi.js) e cambio CHF/EUR esatto;
     • ordinamento "rilevanza": nome che contiene la ricerca, foto,
       badge, ordine delle categorie, nome (posizione calcolata dal
       database, con le sue regole alfabetiche), id.
   Il confronto con le vecchie funzioni del database su migliaia di
   combinazioni è in scripts/verifica-copia.mjs.
   ============================================================ */
import { leggiCopia, ricavato, metaCopia } from './copia.js';
import { prezzoCliente } from './prezzi.js';
import { convertiEsatto } from './valuta.js';

export const LINGUE = /** @type {const} */ (['it', 'de', 'fr', 'en']);
/** Attributi che possono contenere più valori separati da ", ". */
export const LISTA_ATTR = new Set(['foratura', 'diametro', 'larghezza', 'foro_centrale']);

/** Posizioni nelle righe dei veicoli di veicoli.json.gz (vedi scripts/copia-catalogo.mjs). */
export const V = /** @type {const} */ ({
  id: 0, makeSlug: 1, modelSlug: 2, make: 3, model: 4, engine: 5, type: 6, years: 7, yearFrom: 8, yearTo: 9,
  kw: 10, hp: 11, ccm: 12, body: 13, drive: 14, fuel: 15, codes: 16, rMake: 17, rModel: 18, n: 19
});

/* ---------- testo come lo scrive Postgres ---------- */

/** Ordine delle chiavi jsonb: prima le più corte (in byte), poi byte per byte. */
function ordineChiavi(/** @type {string} */ a, /** @type {string} */ b) {
  const la = Buffer.byteLength(a), lb = Buffer.byteLength(b);
  return la !== lb ? la - lb : Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** Testo di un valore jsonb (come `valore::text` in Postgres). @param {unknown} v @returns {string} */
export function pgJson(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return '[' + v.map(pgJson).join(', ') + ']';
  const o = /** @type {Record<string, unknown>} */ (v);
  return '{' + Object.keys(o).sort(ordineChiavi).map(k => JSON.stringify(k) + ': ' + pgJson(o[k])).join(', ') + '}';
}

/** Valore come `->>` di Postgres: testo, o null per valori mancanti o null. @param {unknown} v @returns {string | null} */
export function pgTesto(v) {
  if (v === null || v === undefined) return null;
  return typeof v === 'string' ? v : pgJson(v);
}

/** lower() di Postgres, carattere per carattere (niente regole di contesto). @param {string} s */
export function pgLower(s) {
  if (!/[İΣ]/.test(s)) return s.toLowerCase();
  let out = '';
  for (const ch of s) out += ch === 'İ' ? 'i' : ch === 'Σ' ? 'σ' : ch.toLowerCase();
  return out;
}

/** trim() di Postgres: toglie solo gli spazi. @param {string} s */
const pgTrim = s => s.replace(/^ +| +$/g, '');

/** Il cast ::boolean di Postgres per i flag scritti nel JSON. @param {unknown} x */
export function pgVero(x) {
  if (x === true) return true;
  if (typeof x !== 'string') return false;
  return /^(t|tr|tru|true|y|ye|yes|on|1)$/i.test(x.trim());
}

const nullif = (/** @type {string | null} */ s) => (s === '' ? null : s);
const unisci = (/** @type {(string | null | undefined)[]} */ ...xs) => xs.filter(x => x != null).join(' ');
const perRicerca = (/** @type {string} */ s) => pgLower(s).replaceAll('×', 'x');
const jsonOppureNull = (/** @type {unknown} */ x) => (x == null ? null : pgJson(x));
/** @param {any} p @param {string} l @param {string} k */
const trTesto = (p, l, k) => pgTesto(p.translations?.[l]?.[k]);

/**
 * Testi della ricerca libera, come catalogo_testi nel database.
 * @param {any} p prodotto con product_variants (attive)
 */
export function testiRicerca(p) {
  const vs = p.product_variants || [];
  const varianti = vs.length ? vs.map(v => unisci(v.sku, v.label, jsonOppureNull(v.attributes))).join(' ') : null;
  /** @type {Record<string, string>} */
  const out = { comune: perRicerca(unisci(p.name, p.brand, p.sku, jsonOppureNull(p.attributes), varianti)) };
  for (const l of LINGUE) {
    out[l] = perRicerca(unisci(trTesto(p, l, 'name'), nullif(trTesto(p, l, 'short_description')) ?? p.short_description));
  }
  return out;
}

/** Nome in minuscolo nella lingua (come lname_* del database). @param {any} p @param {string} l */
export function nomeMinuscolo(p, l) {
  return pgLower(nullif(trTesto(p, l, 'name')) ?? p.name);
}

/* ---------- valori dei filtri (come catalogo_filtri) ---------- */

const collator = new Intl.Collator('en-US');
/** il minore in ordine alfabetico @param {string | null} a @param {string} b */
const minimo = (a, b) => (a == null || collator.compare(b, a) < 0 ? b : a);

/**
 * Valori dei campi filtrabili di un prodotto (prodotto e varianti attive),
 * con l'etichetta per lingua: Map campo → Map valore → { it, de, fr, en }.
 * @param {any} p @param {Set<string>} chiavi campi filtrabili
 */
export function valoriFiltro(p, chiavi) {
  /** @type {{ key: string, val: string | null, t: Record<string, string | null> }[]} */
  const grezzi = [];
  const aggiungi = (/** @type {any} */ attrs, /** @type {any} */ tr) => {
    if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) return;
    for (const [key, v] of Object.entries(attrs)) {
      if (!chiavi.has(key)) continue;
      /** @type {Record<string, string | null>} */
      const t = {};
      for (const l of LINGUE) t[l] = pgTesto(tr?.[l]?.attributes?.[key]);
      grezzi.push({ key, val: pgTesto(v), t });
    }
  };
  aggiungi(p.attributes, p.translations);
  for (const v of p.product_variants || []) aggiungi(v.attributes, v.translations);

  /** @type {Map<string, Map<string, Record<string, string | null>>>} */
  const out = new Map();
  for (const g of grezzi) {
    for (const l of LINGUE) {
      const etichetta = g.t[l] ?? g.val;
      /** @type {(string | null)[]} */ let vals;
      /** @type {(string | null)[]} */ let labs;
      if (LISTA_ATTR.has(g.key)) {
        vals = g.val == null || g.val === '' ? [] : g.val.split(', ');
        labs = etichetta == null || etichetta === '' ? [] : etichetta.split(', ');
      } else {
        vals = [g.val];
        labs = [etichetta];
      }
      const n = Math.max(vals.length, labs.length);
      for (let i = 0; i < n; i++) {
        const val = vals[i] ?? null;
        if (val == null || val === '') continue;
        const lab = labs[i] ?? val;
        let perCampo = out.get(g.key);
        if (!perCampo) out.set(g.key, (perCampo = new Map()));
        let et = perCampo.get(val);
        if (!et) perCampo.set(val, (et = { it: null, de: null, fr: null, en: null }));
        et[l] = minimo(et[l], lab);
      }
    }
  }
  return out;
}

/* ---------- prezzi ---------- */

/**
 * Prezzo mostrato nel catalogo (come catalog_priced): prezzo per il
 * cliente nella valuta del listino, poi il cambio se c'è.
 * @param {number | null} raw @param {any} p @param {string} valuta @param {number | null} rate
 */
function prezzoVisto(raw, p, valuta, rate) {
  const cliente = prezzoCliente(raw, p.brand, p.currency);
  if (cliente == null) return null;
  if (p.currency === valuta || !rate || rate <= 0) return cliente;
  return convertiEsatto(cliente, p.currency, valuta, rate) ?? cliente;
}

/* ---------- categorie ---------- */

/** Categorie con madre e stato effettivo (attiva lei e la madre). @param {any[]} lista */
export function categorieConStato(lista) {
  const byId = new Map(lista.map(c => [c.id, c]));
  return lista.map(c => {
    const parent = c.parent_id ? byId.get(c.parent_id) : null;
    return { ...c, parent, visible: Boolean(c.active && (!parent || parent.active)) };
  });
}

/* ---------- indice in memoria ---------- */

/**
 * @typedef {{ i: number, p: any, id: string, catSlug: string, parentSlug: string | null, tipo: string, top: number, sub: number,
 *   hasImg: boolean, nvar: number, vmin: number | null, rank: number[], lname: Record<string, string>,
 *   testi: Record<string, string>, filtri: Map<string, Map<string, Record<string, string | null>>> }} Voce
 */

/** Indice del catalogo, costruito una volta per istanza (e per copia). */
export function indiceCatalogo() {
  return ricavato('indice-catalogo', () => {
    const meta = metaCopia();
    const dati = leggiCopia('prodotti.json.gz');
    const categorie = categorieConStato(meta.categorie);
    const catById = new Map(categorie.map(c => [c.id, c]));
    const chiavi = new Set(/** @type {string[]} */ (meta.chiaviFiltro));
    /** @type {Voce[]} */
    const voci = [];
    for (const p of dati.prodotti) {
      const c = catById.get(p.category_id);
      if (!c || !c.visible) continue;
      const pc = c.parent || null;
      /** @type {number | null} */
      let vmin = null;
      for (const v of p.product_variants || []) if (v.price != null && (vmin == null || v.price < vmin)) vmin = v.price;
      /** @type {Record<string, string>} */
      const lname = {};
      for (const l of LINGUE) lname[l] = nomeMinuscolo(p, l);
      voci.push({
        i: voci.length, p, id: p.id,
        catSlug: c.slug, parentSlug: pc ? pc.slug : null,
        // auto, moto o tutti (categorie.vehicle_type); una copia senza il dato: tutti
        tipo: tipoCategoria(c),
        top: pc ? pc.sort_order : c.sort_order, sub: pc ? c.sort_order : 0,
        hasImg: (p.product_images || []).length > 0,
        nvar: (p.product_variants || []).length,
        vmin, rank: p.r, lname,
        testi: testiRicerca(p),
        filtri: valoriFiltro(p, chiavi)
      });
    }
    /** @type {Map<string, Voce>} */
    const perId = new Map(voci.map(e => [e.id, e]));
    // veicolo → prodotti compatibili (indici in voci)
    /** @type {Map<number, number[]>} */
    const perVeicolo = new Map();
    for (const e of voci) {
      for (const id of e.p.f || []) {
        const l = perVeicolo.get(id);
        if (l) l.push(e.i); else perVeicolo.set(id, [e.i]);
      }
    }
    const marche = new Map(/** @type {string[]} */ (meta.marche).map((b, i) => [b, i]));
    return { voci, perId, categorie, perVeicolo, marche };
  });
}

/** Per quale veicolo è una categoria: 'auto', 'moto' o 'tutti'. @param {any} c */
export const tipoCategoria = c => (c?.vehicle_type === 'auto' || c?.vehicle_type === 'moto' ? c.vehicle_type : 'tutti');

/** La voce (o la categoria) va mostrata con questo tipo di veicolo? @param {string} tipo @param {string | null | undefined} scelto */
export const perTipo = (tipo, scelto) => !scelto || tipo === 'tutti' || tipo === scelto;

/** Veicoli con almeno un prodotto pubblicato, nell'ordine del database. */
export function indiceVeicoli() {
  return ricavato('indice-veicoli', () => {
    const dati = leggiCopia('veicoli.json.gz');
    /** @type {any[][]} */
    const veicoli = dati.veicoli;
    /** @type {Map<number, any[]>} */
    const perId = new Map();
    /** @type {Map<string, Map<string, any[][]>>} marca → modello → veicoli */
    const perMarca = new Map();
    for (const v of veicoli) {
      perId.set(v[V.id], v);
      let m = perMarca.get(v[V.makeSlug]);
      if (!m) perMarca.set(v[V.makeSlug], (m = new Map()));
      const l = m.get(v[V.modelSlug]);
      if (l) l.push(v); else m.set(v[V.modelSlug], [v]);
    }
    /** @type {Map<number, Record<string, string | null>>} */
    const testi = new Map(dati.testi.map((/** @type {any[]} */ [id, de, it, fr, en]) => [id, { de, it, fr, en }]));
    return { veicoli, perId, perMarca, testi };
  });
}

/**
 * @typedef {{ lang: string, category?: string | null, q?: string | null, make?: string | null, model?: string | null,
 *   vehicle?: number | null, sale?: boolean, tipo?: 'auto' | 'moto' | null }} Base
 */

/** @param {unknown} l @returns {typeof LINGUE[number]} */
const lingua = l => (LINGUE.includes(/** @type {any} */ (l)) ? /** @type {any} */ (l) : 'it');

/** Prodotti che passano tipo di veicolo, categoria, offerte, veicolo e ricerca libera (catalog_base). @param {Base} f */
function base(f, conCategoria = true) {
  const idx = indiceCatalogo();
  const lang = lingua(f.lang);
  const parole = perRicerca(pgTrim(f.q || '')).split(/\s+/).filter(Boolean);
  /** @type {Set<number> | null} */
  let compatibili = null;
  if (f.vehicle != null) compatibili = new Set(idx.perVeicolo.get(f.vehicle) || []);
  else if (f.make != null) {
    compatibili = new Set();
    const modelli = indiceVeicoli().perMarca.get(f.make);
    for (const [model, vs] of modelli || []) {
      if (f.model != null && model !== f.model) continue;
      for (const v of vs) for (const i of idx.perVeicolo.get(v[V.id]) || []) compatibili.add(i);
    }
  }
  return idx.voci.filter(e =>
    perTipo(e.tipo, f.tipo)
    && (!conCategoria || f.category == null || e.catSlug === f.category || e.parentSlug === f.category)
    && (!f.sale || e.p.badge === 'sale' || e.p.badge === 'clearance')
    && (!compatibili || compatibili.has(e.i))
    && (!parole.length || parole.every(w => e.testi.comune.includes(w) || e.testi[lang].includes(w))));
}

/**
 * Prezzo mostrato e filtri tecnici (catalog_priced).
 * @param {Voce[]} voci @param {Record<string, unknown>} attrs @param {string} valuta @param {number | null} rate
 * @returns {{ e: Voce, dprice: number | null }[]}
 */
function conPrezzo(voci, attrs, valuta, rate) {
  const nessunFiltro = !attrs || Object.keys(attrs).length === 0;
  const filtro = Object.entries(attrs || {})
    .filter(([, v]) => Array.isArray(v) && v.length > 0)
    .map(([k, v]) => ({ k, vals: /** @type {unknown[]} */ (v).map(x => pgTesto(x)), lista: LISTA_ATTR.has(k) }));
  const passa = (/** @type {string | null} */ valore, /** @type {typeof filtro[number]} */ x) => {
    const s = valore ?? '';
    return x.lista ? (s !== '' && s.split(', ').some(t => x.vals.includes(t))) : x.vals.includes(s);
  };
  /** @type {{ e: Voce, dprice: number | null }[]} */
  const out = [];
  for (const e of voci) {
    const p = e.p;
    let raw;
    if (nessunFiltro) raw = e.vmin ?? p.price ?? null;
    else {
      let n = 0;
      /** @type {number | null} */ let vmin = null;
      for (const v of p.product_variants || []) {
        if (!filtro.every(x => passa(pgTesto(v.attributes?.[x.k]) ?? pgTesto(p.attributes?.[x.k]), x))) continue;
        n++;
        if (v.price != null && (vmin == null || v.price < vmin)) vmin = v.price;
      }
      if (!(n > 0 || (e.nvar === 0 && filtro.every(x => passa(pgTesto(p.attributes?.[x.k]), x))))) continue;
      raw = vmin ?? p.price ?? null;
    }
    out.push({ e, dprice: p.price_visible && raw != null ? prezzoVisto(raw, p, valuta, rate) : null });
  }
  return out;
}

/**
 * Una pagina di risultati (catalog_search): le voci della pagina e il totale.
 * @param {Base & { brands?: string[] | null, avail?: string[] | null, attrs?: Record<string, string[]>,
 *   priceMax?: number | null, sort?: string, limit?: number, offset?: number, currency?: string, rate?: number | null }} f
 * @returns {{ total: number, voci: Voce[] }}
 */
export function cercaCatalogo(f) {
  const lang = lingua(f.lang);
  const valuta = f.currency || 'CHF';
  const righe = conPrezzo(base(f), f.attrs || {}, valuta, f.rate ?? null).filter(({ e, dprice }) =>
    (!f.brands?.length || f.brands.includes(e.p.brand))
    && (!f.avail?.length || f.avail.includes(e.p.availability))
    && (f.priceMax == null || dprice == null || dprice <= f.priceMax));

  const li = LINGUE.indexOf(lang);
  const sort = f.sort || 'rel';
  const q = pgTrim(f.q || '');
  const qLower = pgLower(q);
  /** @param {{ e: Voce, dprice: number | null }} a @param {{ e: Voce, dprice: number | null }} b */
  const confronta = (a, b) => {
    if (sort === 'asc' || sort === 'desc') {
      if (a.dprice == null || b.dprice == null) {
        if (a.dprice != null || b.dprice != null) return a.dprice == null ? 1 : -1;
      } else if (a.dprice !== b.dprice) return sort === 'asc' ? a.dprice - b.dprice : b.dprice - a.dprice;
    }
    if (sort === 'rel') {
      if (q !== '') {
        const x = a.e.lname[lang].includes(qLower) ? 0 : 1, y = b.e.lname[lang].includes(qLower) ? 0 : 1;
        if (x !== y) return x - y;
      }
      if (a.e.hasImg !== b.e.hasImg) return a.e.hasImg ? -1 : 1;
      const ba = a.e.p.badge != null, bb = b.e.p.badge != null;
      if (ba !== bb) return ba ? -1 : 1;
      if (a.e.top !== b.e.top) return a.e.top - b.e.top;
      if (a.e.sub !== b.e.sub) return a.e.sub - b.e.sub;
    }
    const r = a.e.rank[li] - b.e.rank[li];
    if (r) return r;
    return a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0;
  };
  const offset = Math.max(Math.trunc(f.offset || 0), 0);
  const limit = Math.min(Math.max(Math.trunc(f.limit || 24), 1), 96);
  return { total: righe.length, voci: primi(righe, confronta, offset + limit).slice(offset).map(r => r.e) };
}

/**
 * I primi n elementi in ordine, senza ordinare tutto quando n è piccolo
 * (le prime pagine sono quasi tutte le visite).
 * @template T @param {T[]} xs @param {(a: T, b: T) => number} cmp @param {number} n @returns {T[]}
 */
function primi(xs, cmp, n) {
  if (n >= xs.length / 8) return xs.slice().sort(cmp).slice(0, n);
  /** @type {T[]} */
  const top = [];
  for (const x of xs) {
    if (top.length === n && cmp(x, top[n - 1]) >= 0) continue;
    let lo = 0, hi = top.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cmp(top[mid], x) <= 0) lo = mid + 1; else hi = mid; }
    top.splice(lo, 0, x);
    if (top.length > n) top.pop();
  }
  return top;
}

/**
 * Valori dei filtri, conteggi e prezzo massimo (catalog_facets).
 * @param {Base & { currency?: string, rate?: number | null }} f
 */
export function filtriCatalogo(f) {
  const idx = indiceCatalogo();
  const lang = lingua(f.lang);
  const valuta = f.currency || 'CHF';
  const tutte = base(f, false);
  const b = tutte.filter(e => f.category == null || e.catSlug === f.category || e.parentSlug === f.category);

  // campi filtrabili delle categorie attive (con la scelta: lei, la madre e le figlie)
  const sel = f.category != null ? idx.categorie.filter(c => c.slug === f.category) : null;
  /** @type {Set<string>} */
  const chiavi = new Set();
  for (const c of idx.categorie) {
    if (!c.active || !perTipo(tipoCategoria(c), f.tipo)) continue;
    if (sel && !sel.some(s => c.id === s.id || c.id === s.parent_id || c.parent_id === s.id)) continue;
    for (const fld of Array.isArray(c.spec_fields) ? c.spec_fields : []) {
      const k = pgTesto(fld?.key);
      if (k != null && pgVero(fld.filterable)) chiavi.add(k);
    }
  }

  /** @type {Map<string, Map<string, { label: string | null, n: number }>>} */
  const attr = new Map();
  for (const e of b) {
    for (const [key, valori] of e.filtri) {
      if (!chiavi.has(key)) continue;
      let m = attr.get(key);
      if (!m) attr.set(key, (m = new Map()));
      for (const [val, et] of valori) {
        const lab = et[lang];
        const x = m.get(val);
        if (!x) m.set(val, { label: lab, n: 1 });
        else { x.n++; if (lab != null) x.label = minimo(x.label, lab); }
      }
    }
  }
  /** @type {Record<string, { value: string, label: string | null, count: number }[]>} */
  const attributes = {};
  for (const [key, m] of attr) {
    attributes[key] = [...m].map(([value, x]) => ({ value, label: x.label, count: x.n }))
      .sort((a, b) => collator.compare(a.value, b.value));
  }

  /** @type {Record<string, number>} */
  const categories = {};
  for (const e of tutte) {
    categories[e.catSlug] = (categories[e.catSlug] || 0) + 1;
    if (e.parentSlug) categories[e.parentSlug] = (categories[e.parentSlug] || 0) + 1;
  }
  /** @type {Map<string, number>} */
  const marche = new Map();
  /** @type {Record<string, number>} */
  const availability = {};
  let sale = 0;
  for (const e of b) {
    const p = e.p;
    if (p.brand != null && p.brand !== '') marche.set(p.brand, (marche.get(p.brand) || 0) + 1);
    availability[p.availability] = (availability[p.availability] || 0) + 1;
    if (p.badge === 'sale' || p.badge === 'clearance') sale++;
  }
  const pos = (/** @type {string} */ m) => idx.marche.get(m) ?? Number.MAX_SAFE_INTEGER;
  const brands = [...marche].sort((x, y) => pos(x[0]) - pos(y[0]) || collator.compare(x[0], y[0]))
    .map(([value, count]) => ({ value, count }));

  /** @type {number | null} */
  let priceMax = null;
  for (const { dprice } of conPrezzo(b, {}, valuta, f.rate ?? null)) {
    if (dprice != null && (priceMax == null || dprice > priceMax)) priceMax = dprice;
  }
  // quanti prodotti ci sarebbero con l'altro tipo di veicolo (stessa ricerca, veicolo e offerte):
  // il sito lo usa per proporre «Moto» quando con «Auto» non trova nulla, e viceversa
  /** @type {{ auto: number, moto: number }} */
  const tipi = { auto: 0, moto: 0 };
  for (const e of base({ ...f, tipo: null }, false)) {
    if (e.tipo !== 'moto') tipi.auto++;
    if (e.tipo !== 'auto') tipi.moto++;
  }
  return { total: b.length, categories, brands, availability, attributes, sale, price_max: priceMax, tipi };
}

/** Numeri per la hero (catalog_stats): prodotti, varianti e veicoli nelle categorie visibili. */
export function statisticheCatalogo() {
  return ricavato('statistiche', () => {
    const { voci } = indiceCatalogo();
    const veicoli = new Set();
    let varianti = 0;
    for (const e of voci) {
      varianti += e.nvar;
      for (const id of e.p.f || []) veicoli.add(id);
    }
    return { products: voci.length, variants: varianti, vehicles: veicoli.size };
  });
}

/* ---------- cerca veicolo (vehicle_makes / models / engines) ---------- */

const perSlug = (/** @type {{ r: number, slug: string }} */ a, /** @type {{ r: number, slug: string }} */ b) =>
  a.r - b.r || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

/* Auto o moto: le moto (e gli scooter) hanno carrozzeria motorcycle/scooter.
   Le marche delle moto sono già separate da quelle delle auto ("Honda
   Moto", "BMW Motorrad"); il tipo serve a mostrare una lista sola. */
const CARROZZERIE_MOTO = new Set(['motorcycle', 'scooter']);
/** @typedef {'auto' | 'moto'} TipoVeicolo */
/** @param {any[]} v @param {TipoVeicolo | null | undefined} tipo */
const delTipo = (v, tipo) => !tipo || CARROZZERIE_MOTO.has(v[V.body]) === (tipo === 'moto');

/** Marche con almeno un prodotto, in ordine alfabetico del database.
 *  @param {TipoVeicolo | null} [tipo] solo le marche con veicoli di quel tipo */
export function marcheVeicoli(tipo = null) {
  return ricavato(`marche-veicoli:${tipo || ''}`, () => {
    const out = [];
    for (const [slug, modelli] of indiceVeicoli().perMarca) {
      /** @type {any[] | null} */
      let best = null;
      let n = 0;
      for (const vs of modelli.values()) {
        let ok = false;
        for (const v of vs) {
          if (!delTipo(v, tipo)) continue;
          ok = true;
          if (!best || v[V.rMake] < best[V.rMake]) best = v;
        }
        if (ok) n++;
      }
      if (!n) continue;
      out.push({ slug, name: best?.[V.make] ?? '', models: n, r: best?.[V.rMake] ?? 0 });
    }
    return out.sort(perSlug).map(({ r, ...m }) => m);
  });
}

/** Modelli di una marca con almeno un prodotto.
 *  @param {string} make @param {TipoVeicolo | null} [tipo] */
export function modelliVeicoli(make, tipo = null) {
  const modelli = indiceVeicoli().perMarca.get(make);
  if (!modelli) return [];
  const out = [];
  for (const [slug, tutti] of modelli) {
    const vs = tutti.filter(v => delTipo(v, tipo));
    if (!vs.length) continue;
    let best = vs[0];
    /** @type {number | null} */ let yf = null;
    /** @type {number | null} */ let yt = null;
    for (const v of vs) {
      if (v[V.rModel] < best[V.rModel]) best = v;
      if (v[V.yearFrom] != null && (yf == null || v[V.yearFrom] < yf)) yf = v[V.yearFrom];
      if (v[V.yearTo] != null && (yt == null || v[V.yearTo] > yt)) yt = v[V.yearTo];
    }
    out.push({ slug, name: best[V.model], year_from: yf, year_to: yt, engines: vs.length, r: best[V.rModel] });
  }
  return out.sort(perSlug).map(({ r, ...m }) => m);
}

/** Motorizzazioni di un modello, con il numero di prodotti.
 *  @param {string} make @param {string} model @param {TipoVeicolo | null} [tipo] */
export function motoriVeicoli(make, model, tipo = null) {
  const vs = (indiceVeicoli().perMarca.get(make)?.get(model) || []).filter(v => delTipo(v, tipo));
  return vs.map(v => ({
    id: v[V.id], make: v[V.make], model: v[V.model], engine: v[V.engine], type_code: v[V.type], years: v[V.years],
    year_from: v[V.yearFrom], year_to: v[V.yearTo], power_kw: v[V.kw], power_hp: v[V.hp], ccm: v[V.ccm],
    body: v[V.body], drive: v[V.drive], fuel: v[V.fuel], engine_codes: v[V.codes], products: v[V.n]
  }));
}
