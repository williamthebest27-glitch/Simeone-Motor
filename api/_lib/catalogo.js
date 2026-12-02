// @ts-check
/* ============================================================
   Lettura del catalogo pubblico.
   Solo prodotti PUBBLICATI in categorie ATTIVE; colonne scelte
   una per una: il prezzo d'acquisto (cost_price), le bozze e i
   dati interni non escono mai da qui.
   ============================================================ */
import { db, storageUrl } from './server.js';

export const AVAILABILITY_LABEL = {
  in_stock: 'Disponibile',
  on_order: 'Su ordinazione',
  unavailable: 'Non disponibile'
};

const PRODUCT_COLUMNS = `
  id, category_id, name, slug, sku, brand, short_description, price, currency,
  price_visible, availability, quantity, attributes, specs, badge, updated_at,
  product_variants ( id, sku, label, attributes, price, availability, quantity, active, sort_order ),
  product_images ( storage_path, alt, sort_order, is_primary, width, height )`;

/** Categorie con stato effettivo (una sottocategoria è attiva solo se lo è anche la principale). */
export async function loadCategories() {
  const { data, error } = await db()
    .from('categories')
    .select('id, parent_id, name, slug, description, sort_order, active, spec_fields, image_path')
    .order('sort_order').order('name');
  if (error) throw error;
  const byId = new Map(data.map(c => [c.id, c]));
  return data.map(c => {
    const parent = c.parent_id ? byId.get(c.parent_id) : null;
    return { ...c, parent, visible: c.active && (!parent || parent.active) };
  });
}

/** @param {any} p prodotto con varianti e immagini annidate */
export function shapeProduct(p, cat) {
  const variants = (p.product_variants || [])
    .filter(v => v.active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(v => ({
      id: v.id, sku: v.sku, label: v.label, attributes: v.attributes || {},
      price: p.price_visible && v.price != null ? Number(v.price) : null,
      availability: v.availability, quantity: v.quantity
    }));
  const images = (p.product_images || [])
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    .map(i => ({ url: storageUrl('product-images', i.storage_path), alt: i.alt || p.name, width: i.width, height: i.height }));

  const prices = variants.map(v => v.price).filter(v => v != null);
  const base = p.price_visible && p.price != null ? Number(p.price) : null;
  const from = prices.length ? Math.min(...prices) : base;
  const to = prices.length ? Math.max(...prices) : base;

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    brand: p.brand,
    category: cat?.slug || null,
    categoryName: cat?.name || null,
    parentCategory: cat?.parent?.slug || null,
    short: p.short_description,
    attributes: p.attributes || {},
    specs: Array.isArray(p.specs) ? p.specs : [],
    badge: p.badge,
    availability: p.availability,
    quantity: p.quantity,
    price: { from, to, currency: p.currency, visible: Boolean(p.price_visible && from != null) },
    image: images[0] || null,
    images,
    variants,
    updatedAt: p.updated_at
  };
}

/** Catalogo completo per la vetrina della home. */
export async function loadCatalog() {
  const [categories, prodRes] = await Promise.all([
    loadCategories(),
    db().from('products').select(PRODUCT_COLUMNS).eq('status', 'published').order('name')
  ]);
  if (prodRes.error) throw prodRes.error;

  const catById = new Map(categories.map(c => [c.id, c]));
  const products = prodRes.data
    .map(p => ({ p, cat: catById.get(p.category_id) }))
    .filter(({ cat }) => cat && cat.visible)
    .map(({ p, cat }) => shapeProduct(p, cat));

  const counts = new Map();
  for (const p of products) {
    counts.set(p.category, (counts.get(p.category) || 0) + 1);
    if (p.parentCategory) counts.set(p.parentCategory, (counts.get(p.parentCategory) || 0) + 1);
  }

  const visibleCats = categories.filter(c => c.visible);
  return {
    categories: visibleCats.map(c => ({
      slug: c.slug, name: c.name, description: c.description,
      parent: c.parent?.slug || null, count: counts.get(c.slug) || 0,
      image: storageUrl('category-images', c.image_path)
    })),
    // campi tecnici per i filtri, per categoria
    fields: Object.fromEntries(visibleCats.map(c => [c.slug, (c.spec_fields || []).map(f => ({
      key: f.key, label: f.label, unit: f.unit || '', type: f.type || 'text',
      scope: f.scope === 'variant' ? 'variant' : 'product', filterable: Boolean(f.filterable)
    }))])),
    products
  };
}

/** Un solo prodotto pubblicato, per la sua pagina. */
export async function loadProduct(slug) {
  const { data, error } = await db()
    .from('products')
    .select(PRODUCT_COLUMNS + ', description, seo_title, seo_description')
    .eq('slug', slug).eq('status', 'published').maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const categories = await loadCategories();
  const cat = categories.find(c => c.id === data.category_id);
  if (!cat || !cat.visible) return null;
  return {
    product: {
      ...shapeProduct(data, cat),
      description: data.description,
      seoTitle: data.seo_title,
      seoDescription: data.seo_description
    },
    category: {
      slug: cat.slug, name: cat.name,
      parent: cat.parent ? { slug: cat.parent.slug, name: cat.parent.name } : null,
      fields: (cat.spec_fields || [])
    }
  };
}

/** @param {number | null} n @param {string} currency */
export function formatPrice(n, currency = 'CHF') {
  if (n == null) return '';
  const s = new Intl.NumberFormat('de-CH', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
  return `${currency} ${s}`;
}

/** Valore di un campo tecnico con la sua unità. */
export function formatSpec(value, field) {
  if (value == null || value === '') return '';
  let v = String(value);
  if (field?.key === 'foratura') v = v.replace(/x/i, '×');
  const unit = field?.unit || '';
  if (!unit) return v;
  return unit === '"' || unit === 'J' ? `${v}${unit}` : `${v} ${unit}`;
}
