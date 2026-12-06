// @ts-check
/* ============================================================
   Lettura del catalogo pubblico.
   Solo prodotti PUBBLICATI in categorie ATTIVE; colonne scelte
   una per una: il prezzo d'acquisto (cost_price), le bozze e i
   dati interni non escono mai da qui.
   Ogni testo esce nella lingua richiesta (italiano se manca la
   traduzione) e ogni prezzo nella valuta del visitatore, già come
   prezzo per il cliente IVA inclusa (vedi prezzi.js).
   ============================================================ */
import { db, storageUrl } from './server.js';
import { normLang, tr } from './i18n.js';
import { convert } from './valuta.js';
import { prezzoCliente, testoIvaInclusa } from './prezzi.js';

/** @typedef {{ lang: string, currency?: string | null, rate?: number | null }} Ctx */

const VARIANT_COLUMNS = 'id, sku, label, attributes, price, availability, quantity, active, sort_order, translations';
const PRODUCT_COLUMNS = `
  id, category_id, name, slug, sku, brand, short_description, price, currency,
  price_visible, availability, quantity, attributes, specs, badge, updated_at, translations,
  product_variants ( ${VARIANT_COLUMNS} ),
  product_images ( storage_path, alt, sort_order, is_primary, width, height )`;

/* ---------- categorie ---------- */
let catMemo = /** @type {{ at: number, list: any[] } | null} */ (null);

/**
 * Categorie con stato effettivo (una sottocategoria è attiva solo se lo è anche la principale).
 * In memoria 30 s; con fresh=true si rileggono subito: serve solo se un prodotto
 * punta a una categoria non ancora in memoria (appena creata dal pannello).
 * @param {boolean} [fresh]
 */
export async function loadCategories(fresh = false) {
  if (!fresh && catMemo && Date.now() - catMemo.at < 30_000) return catMemo.list;
  const { data, error } = await db()
    .from('categories')
    .select('id, parent_id, name, slug, description, sort_order, active, spec_fields, image_path, translations')
    .order('sort_order').order('name');
  if (error) throw error;
  const byId = new Map(data.map(c => [c.id, c]));
  const list = data.map(c => {
    const parent = c.parent_id ? byId.get(c.parent_id) : null;
    return { ...c, parent, visible: c.active && (!parent || parent.active) };
  });
  catMemo = { at: Date.now(), list };
  return list;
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
    parent: c.parent?.slug || null, count,
    image: storageUrl('category-images', c.image_path)
  };
}

/* ---------- filtri: un solo calcolo per combinazione ----------
   catalog_facets è la query più pesante (tutto il catalogo). In
   produzione bastavano pochi calcoli insieme per superare lo
   statement_timeout di 8 s (errore 57014 → 500). Le richieste uguali
   che arrivano insieme, o entro 60 s, sulla stessa istanza aspettano
   lo stesso calcolo; un errore non resta in memoria. */
const FACETS_TTL = 60_000;
const facetsMemo = /** @type {Map<string, { at: number, p: Promise<any> }>} */ (new Map());

/** @param {Record<string, unknown>} args */
function cachedFacets(args) {
  const key = JSON.stringify(args);
  const hit = facetsMemo.get(key);
  if (hit && Date.now() - hit.at < FACETS_TTL) return hit.p;
  const forget = () => { if (facetsMemo.get(key)?.p === p) facetsMemo.delete(key); };
  const p = Promise.resolve(db().rpc('catalog_facets', args))
    .then(r => { if (r.error) forget(); return r; }, e => { forget(); throw e; });
  facetsMemo.set(key, { at: Date.now(), p });
  if (facetsMemo.size > 200) facetsMemo.delete(/** @type {string} */ (facetsMemo.keys().next().value));
  return p;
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
    .filter(v => v.active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(v => ({
      id: v.id, sku: v.sku,
      label: tr(v, 'label', lang),
      attributes: localAttrs(v, lang),
      price: p.price_visible && v.price != null ? money(v.price) : null,
      availability: v.availability, quantity: v.quantity
    }));
  const name = tr(p, 'name', lang);
  const images = (p.product_images || [])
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
 * valori dei filtri. Tutto il lavoro pesante lo fa il database.
 * @param {{ category?: string | null, q?: string | null, make?: string | null, model?: string | null,
 *   vehicle?: number | null, brands?: string[], avail?: string[], attrs?: Record<string, string[]>,
 *   sale?: boolean, priceMax?: number | null, sort?: string, page?: number, per?: number, facets?: boolean }} f
 * @param {Ctx} ctx
 */
export async function searchCatalog(f, ctx) {
  const lang = normLang(ctx.lang);
  const per = Math.min(Math.max(f.per || 24, 1), 96);
  const page = Math.max(f.page || 1, 1);
  const common = {
    p_lang: lang, p_category: f.category || null, p_q: f.q || null,
    p_make: f.make || null, p_model: f.model || null, p_vehicle: f.vehicle || null, p_sale: Boolean(f.sale)
  };
  const money = { p_currency: ctx.currency || 'CHF', p_rate: ctx.rate ?? null };

  const [categories, res, facets] = await Promise.all([
    loadCategories(),
    db().rpc('catalog_search', {
      ...common, ...money,
      p_brands: f.brands?.length ? f.brands : null,
      p_avail: f.avail?.length ? f.avail : null,
      p_attrs: f.attrs || {},
      p_price_max: f.priceMax ?? null,
      p_sort: f.sort || 'rel',
      p_limit: per, p_offset: (page - 1) * per
    }),
    f.facets ? cachedFacets({ ...common, ...money }) : Promise.resolve(null)
  ]);
  if (res.error) throw res.error;
  if (facets?.error) throw facets.error;

  /** @type {string[]} */
  const ids = res.data?.ids || [];
  let items = [];
  if (ids.length) {
    const { data, error } = await db().from('products').select(PRODUCT_COLUMNS).in('id', ids);
    if (error) throw error;
    let catById = new Map(categories.map(c => [c.id, c]));
    if (data.some(p => !catById.has(p.category_id))) catById = new Map((await loadCategories(true)).map(c => [c.id, c]));
    const byId = new Map(data.map(p => [p.id, p]));
    items = ids.map(id => byId.get(id)).filter(Boolean).map(p => shapeProduct(p, catById.get(p.category_id), ctx));
  }
  const total = Number(res.data?.total || 0);
  return { items, total, page, per, pages: Math.max(1, Math.ceil(total / per)), categories, facets: facets?.data || null };
}

/** Numeri reali per la hero (prodotti, varianti, veicoli). */
export async function catalogStats() {
  const { data, error } = await db().rpc('catalog_stats');
  if (error) throw error;
  return data;
}

/**
 * Un solo prodotto pubblicato, per la sua pagina, con l'elenco dei
 * veicoli compatibili (se ne ha).
 * @param {string} slug @param {Ctx} ctx
 */
export async function loadProduct(slug, ctx) {
  const lang = normLang(ctx.lang);
  const { data, error } = await db()
    .from('products')
    .select(PRODUCT_COLUMNS + ', description, seo_title, seo_description')
    .eq('slug', slug).eq('status', 'published').maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const cat = (await loadCategories()).find(c => c.id === data.category_id)
    || (await loadCategories(true)).find(c => c.id === data.category_id);
  if (!cat || !cat.visible) return null;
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
    fitments: await loadFitments(data.id, product.variants, lang)
  };
}

/**
 * Veicoli compatibili raggruppati per veicolo, con le note di montaggio
 * specifiche (quelle valide per tutti i veicoli sono già nella descrizione).
 * @param {string} productId @param {{ id: string, label: string, sku: string }[]} variants @param {string} lang
 */
async function loadFitments(productId, variants, lang) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from('product_fitments')
      .select('variant_id, vehicle_id, lowering_front, lowering_rear, axle_load_front, axle_load_rear, info_id, note_ids, ' +
        'vehicles ( make, model, engine, type_code, years, year_from, year_to, power_kw, power_hp, ccm, body, drive, fuel, engine_codes )')
      .eq('product_id', productId)
      .order('vehicle_id').order('variant_id')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  if (!rows.length) return null;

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
      g = { vehicle: r.vehicles, variants: new Set(), lowering: [r.lowering_front, r.lowering_rear], axle: [r.axle_load_front, r.axle_load_rear], notes: new Set(), info: new Set() };
      byVehicle.set(r.vehicle_id, g);
    }
    g.variants.add(r.variant_id);
    for (const n of r.note_ids || []) if (!common.has(n)) g.notes.add(n);
    if (r.info_id) g.info.add(r.info_id);
  }

  const textIds = new Set();
  for (const g of byVehicle.values()) { g.notes.forEach(n => textIds.add(n)); g.info.forEach(n => textIds.add(n)); }
  const texts = new Map();
  if (textIds.size) {
    const { data, error } = await db().from('fitment_texts').select('id, de, it, fr, en').in('id', [...textIds]);
    if (error) throw error;
    const l = normLang(lang);
    for (const x of data) texts.set(x.id, x[l] || x.it || x.de);
  }

  // numerazione delle note specifiche nell'ordine di apparizione
  const legend = [];
  const num = new Map();
  const ref = id => {
    if (!num.has(id)) { num.set(id, legend.length + 1); legend.push({ n: legend.length + 1, text: texts.get(id) || '' }); }
    return num.get(id);
  };
  const variantLabel = new Map(variants.map(v => [v.id, v.label || v.sku]));
  const all = variants.length;

  const list = [...byVehicle.values()].map(g => ({
    make: g.vehicle?.make || '', model: g.vehicle?.model || '', engine: g.vehicle?.engine || '',
    type: g.vehicle?.type_code || '', years: g.vehicle?.years || '', yearFrom: g.vehicle?.year_from ?? null, yearTo: g.vehicle?.year_to ?? null,
    kw: g.vehicle?.power_kw ?? null, hp: g.vehicle?.power_hp ?? null, ccm: g.vehicle?.ccm ?? null,
    body: g.vehicle?.body || '', drive: g.vehicle?.drive || '', fuel: g.vehicle?.fuel || '',
    engineCodes: g.vehicle?.engine_codes || '',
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

/** Attributi che possono contenere più valori separati da ", ". */
export const LISTA_ATTR = new Set(['foratura', 'diametro', 'larghezza', 'foro_centrale']);
