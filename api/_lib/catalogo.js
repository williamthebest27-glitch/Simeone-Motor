// @ts-check
/* ============================================================
   Lettura del catalogo pubblico, dalla copia del catalogo
   (copia.js): il sito non interroga il database per mostrare
   prodotti, filtri, schede o veicoli. La copia si crea a ogni
   pubblicazione su Vercel (scripts/copia-catalogo.mjs), ogni notte
   se nel pannello è cambiato qualcosa, o subito con "Aggiorna il
   sito" nel pannello.
   Solo prodotti PUBBLICATI in categorie ATTIVE; la copia contiene
   solo colonne pubbliche: prezzo d'acquisto, fornitore, bozze e
   dati interni non ci entrano mai.
   Ogni testo esce nella lingua richiesta (italiano se manca la
   traduzione) e ogni prezzo nella valuta del visitatore, già come
   prezzo per il cliente IVA inclusa (vedi prezzi.js).
   ============================================================ */
import { storageUrl } from './server.js';
import { normLang, tr } from './i18n.js';
import { convert } from './valuta.js';
import { prezzoCliente, testoIvaInclusa } from './prezzi.js';
import { leggiCopia, ricavato, fileScheda, esisteCopia } from './copia.js';
import {
  indiceCatalogo, indiceVeicoli, cercaCatalogo, filtriCatalogo, statisticheCatalogo, V, LISTA_ATTR, tipoCategoria
} from './ricerca.js';

export { LISTA_ATTR };

/** @typedef {{ lang: string, currency?: string | null, rate?: number | null }} Ctx */

/* ---------- categorie ---------- */

/** Categorie con stato effettivo (una sottocategoria è attiva solo se lo è anche la principale). */
export async function loadCategories() {
  return indiceCatalogo().categorie;
}

/** Campi tecnici della categoria (e della principale) con etichette nella lingua. */
export function fieldsOf(cat, lang) {
  const l = normLang(lang);
  const own = Array.isArray(cat?.spec_fields) ? cat.spec_fields : [];
  const parent = Array.isArray(cat?.parent?.spec_fields) ? cat.parent.spec_fields : [];
  const seen = new Set();
  return [...own, ...parent].filter(f => f && f.key && !seen.has(f.key) && seen.add(f.key)).map(f => ({
    key: f.key,
    label: (l !== 'it' && f.labels?.[l]) || f.label,
    unit: f.unit || '',
    type: f.type || 'text',
    scope: f.scope === 'variant' ? 'variant' : 'product',
    filterable: Boolean(f.filterable)
  }));
}

/** Categoria per la vetrina, nella lingua. */
export function categoryOut(c, lang, count = 0) {
  return {
    slug: c.slug, name: tr(c, 'name', lang), description: tr(c, 'description', lang),
    parent: c.parent?.slug || null, count, tipo: tipoCategoria(c),
    image: storageUrl('category-images', c.image_path)
  };
}

/* ---------- prodotti ---------- */
/** Attributi tradotti sopra quelli italiani (solo per mostrarli). */
function localAttrs(row, lang) {
  const base = row.attributes || {};
  const l = normLang(lang);
  const t = l !== 'it' ? row.translations?.[l]?.attributes : null;
  return t && typeof t === 'object' ? { ...base, ...t } : base;
}

/**
 * @param {any} p prodotto con varianti e immagini annidate
 * @param {any} cat categoria (da loadCategories)
 * @param {Ctx} ctx
 */
export function shapeProduct(p, cat, ctx) {
  const lang = normLang(ctx.lang);
  const want = ctx.currency || p.currency;
  // prezzo per il cliente (listino o listino + 22%, secondo la marca), poi
  // convertito solo se c'è un cambio valido; altrimenti valuta del listino
  const cliente = n => prezzoCliente(Number(n), p.brand, p.currency);
  const conv = n => convert(cliente(n), p.currency, want, ctx.rate ?? null);
  const canConvert = want === p.currency || Boolean(ctx.rate);
  const currency = canConvert ? want : p.currency;
  const money = n => (n == null ? null : canConvert ? conv(n) : cliente(n));

  const variants = (p.product_variants || [])
    .filter(v => v.active !== false)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(v => ({
      id: v.id, sku: v.sku,
      label: tr(v, 'label', lang),
      attributes: localAttrs(v, lang),
      price: p.price_visible && v.price != null ? money(v.price) : null,
      availability: v.availability, quantity: v.quantity
    }));
  const name = tr(p, 'name', lang);
  const images = (p.product_images || []).slice()
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    // testo alternativo: se è il nome italiano del prodotto (import), usa il nome nella lingua della pagina
    .map(i => ({ url: storageUrl('product-images', i.storage_path), alt: i.alt && i.alt !== p.name ? i.alt : name, width: i.width, height: i.height }));

  const prices = variants.map(v => v.price).filter(v => v != null);
  const base = p.price_visible && p.price != null ? money(p.price) : null;
  const from = prices.length ? Math.min(...prices) : base;
  const to = prices.length ? Math.max(...prices) : base;
  const specsT = lang !== 'it' ? p.translations?.[lang]?.specs : null;

  return {
    id: p.id,
    slug: p.slug,
    name,
    sku: p.sku,
    brand: p.brand,
    category: cat?.slug || null,
    categoryName: cat ? tr(cat, 'name', lang) : null,
    parentCategory: cat?.parent?.slug || null,
    short: testoIvaInclusa(tr(p, 'short_description', lang)),
    attributes: localAttrs(p, lang),
    specs: Array.isArray(specsT) && specsT.length ? specsT : (Array.isArray(p.specs) ? p.specs : []),
    badge: p.badge,
    availability: p.availability,
    quantity: p.quantity,
    price: { from, to, currency, visible: Boolean(p.price_visible && from != null) },
    image: images[0] || null,
    images,
    variants,
    updatedAt: p.updated_at
  };
}

/**
 * Una pagina del catalogo con filtri, ordinamento e (a richiesta) i
 * valori dei filtri, calcolati sulla copia in memoria.
 * @param {{ category?: string | null, q?: string | null, make?: string | null, model?: string | null,
 *   vehicle?: number | null, brands?: string[], avail?: string[], attrs?: Record<string, string[]>,
 *   sale?: boolean, priceMax?: number | null, sort?: string, page?: number, per?: number, facets?: boolean,
 *   tipo?: 'auto' | 'moto' | null }} f
 * @param {Ctx} ctx
 */
export async function searchCatalog(f, ctx) {
  const lang = normLang(ctx.lang);
  const per = Math.min(Math.max(Math.trunc(f.per || 24), 1), 96);
  const page = Math.max(Math.trunc(f.page || 1), 1);
  const common = {
    lang, category: f.category || null, q: f.q || null,
    make: f.make || null, model: f.model || null, vehicle: f.vehicle || null, sale: Boolean(f.sale),
    tipo: f.tipo === 'auto' || f.tipo === 'moto' ? f.tipo : null,
    currency: ctx.currency || 'CHF', rate: ctx.rate ?? null
  };
  const idx = indiceCatalogo();
  const res = cercaCatalogo({
    ...common,
    brands: f.brands?.length ? f.brands : null,
    avail: f.avail?.length ? f.avail : null,
    attrs: f.attrs || {},
    priceMax: f.priceMax ?? null,
    sort: f.sort || 'rel',
    limit: per, offset: (page - 1) * per
  });
  const catById = new Map(idx.categorie.map(c => [c.id, c]));
  const items = res.voci.map(e => shapeProduct(e.p, catById.get(e.p.category_id), ctx));
  const facets = f.facets ? filtriCatalogo(common) : null;
  return { items, total: res.total, page, per, pages: Math.max(1, Math.ceil(res.total / per)), categories: idx.categorie, facets };
}

/** Numeri reali per la hero (prodotti, varianti, veicoli). */
export async function catalogStats() {
  return statisticheCatalogo();
}

/** Tutti i prodotti pubblicati per slug (anche nelle categorie nascoste, per rispondere 404 alle loro pagine). */
function prodottiPerSlug() {
  return ricavato('prodotti-per-slug', () => {
    /** @type {Map<string, any>} */
    const m = new Map();
    for (const p of leggiCopia('prodotti.json.gz').prodotti) m.set(p.slug, p);
    return m;
  });
}

/**
 * Un solo prodotto pubblicato, per la sua pagina, con l'elenco dei
 * veicoli compatibili (se ne ha).
 * @param {string} slug @param {Ctx} ctx
 */
export async function loadProduct(slug, ctx) {
  const lang = normLang(ctx.lang);
  const p = prodottiPerSlug().get(slug);
  if (!p) return null;
  const cat = indiceCatalogo().categorie.find(c => c.id === p.category_id);
  if (!cat || !cat.visible) return null;

  // descrizione, testi SEO e compatibilità: nel file della scheda
  const nome = fileScheda(slug);
  const scheda = esisteCopia(nome) ? leggiCopia(nome).schede?.[slug] : null;
  const d = scheda?.d || {};
  /** @type {Record<string, any>} */
  const translations = {};
  for (const [l, t] of Object.entries(p.translations || {})) translations[l] = { ...t, ...(d.translations?.[l] || {}) };
  const data = {
    ...p, translations,
    description: d.description ?? null, seo_title: d.seo_title ?? null, seo_description: d.seo_description ?? null
  };

  const product = shapeProduct(data, cat, ctx);
  return {
    product: {
      ...product,
      description: tr(data, 'description', lang),
      seoTitle: tr(data, 'seo_title', lang),
      seoDescription: testoIvaInclusa(tr(data, 'seo_description', lang))
    },
    category: {
      slug: cat.slug, name: tr(cat, 'name', lang),
      parent: cat.parent ? { slug: cat.parent.slug, name: tr(cat.parent, 'name', lang) } : null,
      fields: fieldsOf(cat, lang)
    },
    fitments: loadFitments(scheda?.fit || null, product.variants, lang)
  };
}

/**
 * Veicoli compatibili raggruppati per veicolo, con le note di montaggio
 * specifiche (quelle valide per tutti i veicoli sono già nella descrizione).
 * @param {{ v: string[], r: any[][] } | null} fit compatibilità della scheda
 * @param {{ id: string, label: string, sku: string }[]} variants @param {string} lang
 */
function loadFitments(fit, variants, lang) {
  if (!fit || !fit.r?.length) return null;
  const veicoli = indiceVeicoli();
  // [indice variante, veicolo, ribassamento ant., post., carico ant., post., testo info, note]
  const rows = fit.r.map(([vi, vehicleId, lf, lr, af, ar, info, notes]) => ({
    variant_id: fit.v[vi] ?? null, vehicle_id: vehicleId,
    lowering_front: lf, lowering_rear: lr, axle_load_front: af, axle_load_rear: ar,
    info_id: info, note_ids: notes, vehicle: veicoli.perId.get(vehicleId) || null
  }));

  const order = new Map(variants.map((v, i) => [v.id, i]));
  rows.sort((a, b) => (order.get(a.variant_id) ?? 99) - (order.get(b.variant_id) ?? 99));

  // note presenti in TUTTE le righe = note generali (già in descrizione)
  let common = null;
  for (const r of rows) {
    const s = new Set(r.note_ids || []);
    common = common ? new Set([...common].filter(n => s.has(n))) : s;
  }
  common = common || new Set();

  const byVehicle = new Map();
  for (const r of rows) {
    let g = byVehicle.get(r.vehicle_id);
    if (!g) {
      g = { vehicle: r.vehicle, variants: new Set(), lowering: [r.lowering_front, r.lowering_rear], axle: [r.axle_load_front, r.axle_load_rear], notes: new Set(), info: new Set() };
      byVehicle.set(r.vehicle_id, g);
    }
    g.variants.add(r.variant_id);
    for (const n of r.note_ids || []) if (!common.has(n)) g.notes.add(n);
    if (r.info_id) g.info.add(r.info_id);
  }

  const l = normLang(lang);
  const testo = (/** @type {number} */ id) => {
    const x = veicoli.testi.get(id);
    return x ? x[l] || x.it || x.de || '' : '';
  };

  // numerazione delle note specifiche nell'ordine di apparizione
  const legend = [];
  const num = new Map();
  const ref = id => {
    if (!num.has(id)) { num.set(id, legend.length + 1); legend.push({ n: legend.length + 1, text: testo(id) }); }
    return num.get(id);
  };
  const variantLabel = new Map(variants.map(v => [v.id, v.label || v.sku]));
  const all = variants.length;
  const s = (/** @type {any[] | null} */ v, /** @type {number} */ i) => (v ? v[i] : null);

  const list = [...byVehicle.values()].map(g => ({
    make: s(g.vehicle, V.make) || '', model: s(g.vehicle, V.model) || '', engine: s(g.vehicle, V.engine) || '',
    type: s(g.vehicle, V.type) || '', years: s(g.vehicle, V.years) || '',
    yearFrom: s(g.vehicle, V.yearFrom) ?? null, yearTo: s(g.vehicle, V.yearTo) ?? null,
    kw: s(g.vehicle, V.kw) ?? null, hp: s(g.vehicle, V.hp) ?? null, ccm: s(g.vehicle, V.ccm) ?? null,
    body: s(g.vehicle, V.body) || '', drive: s(g.vehicle, V.drive) || '', fuel: s(g.vehicle, V.fuel) || '',
    engineCodes: s(g.vehicle, V.codes) || '',
    lowering: g.lowering, axle: g.axle,
    only: g.variants.size < all ? [...g.variants].map(id => variantLabel.get(id)).filter(Boolean) : [],
    /** @type {number[]} */ refs: [], _g: g
  }));
  list.sort((a, b) => a.make.localeCompare(b.make) || a.model.localeCompare(b.model) || a.engine.localeCompare(b.engine, undefined, { numeric: true })
    || (a.yearFrom ?? 0) - (b.yearFrom ?? 0) || (a.kw ?? 0) - (b.kw ?? 0));
  // numeri delle note nell'ordine in cui compaiono nella tabella
  for (const v of list) {
    v.refs = [...[...v._g.info].map(ref), ...[...v._g.notes].map(ref)].sort((a, b) => a - b);
    delete v._g;
  }
  return { vehicles: list, legend };
}

/** Valore di un campo tecnico con la sua unità. */
export function formatSpec(value, field) {
  if (value == null || value === '') return '';
  let v = String(value);
  if (field?.key === 'foratura') v = v.replace(/x/gi, '×');
  const unit = field?.unit || '';
  if (!unit) return v;
  const conUnita = s => (unit === '"' || unit === 'J' ? `${s}${unit}` : `${s} ${unit}`);
  // un elenco ("19, 20" = set con due diametri) prende l'unità su ogni valore
  return LISTA_ATTR.has(field?.key) ? v.split(', ').map(conUnita).join(', ') : conUnita(v);
}
