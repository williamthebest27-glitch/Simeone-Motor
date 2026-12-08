import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Plus, Trash2, Send, Save, Archive, FileEdit } from 'lucide-react';
import { sb, imageUrl } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { AVAILABILITY, BADGE, formatDateTime, formatPrice, PRODUCT_SEG, PRODUCT_STATUS, productPath, slugify, SLUG_RE } from '../../lib/format';
import type { Availability, Badge, Category, Lang, Product, ProductImage, ProductStatus, TransLang, Translations, Variant } from '../../lib/types';
import { ErrorState, Field, PageLoader, Spinner, StatusBadge, Switch } from '../../ui/kit';
import { LangTabs, langHint } from '../../ui/langTabs';
import { FitmentsCard } from './FitmentsCard';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { ImageManager, type ImageDraft } from './ImageManager';
import { VariantsEditor, variantLabel, type VariantDraft } from './VariantsEditor';
import { deleteProducts, prepareImage } from './productOps';
import { catalogoCambiato, SUL_SITO } from '../../lib/sito';

interface FormState {
  name: string;
  slug: string;
  sku: string;
  category_id: string;
  brand: string;
  short_description: string;
  description: string;
  price: string;
  currency: 'CHF' | 'EUR';
  price_visible: boolean;
  availability: Availability;
  quantity: string;
  attributes: Record<string, string | number>;
  specs: { key: string; label: string; value: string }[];
  badge: Badge;
  seo_title: string;
  seo_description: string;
  status: ProductStatus;
  /** testi nelle altre lingue (più attributi/caratteristiche tradotti dall'import) */
  translations: Translations;
}

const EMPTY: FormState = {
  name: '', slug: '', sku: '', category_id: '', brand: '', short_description: '', description: '',
  price: '', currency: 'CHF', price_visible: true, availability: 'on_order', quantity: '',
  attributes: {}, specs: [], badge: null, seo_title: '', seo_description: '', status: 'draft', translations: {}
};

/** Testi del prodotto modificabili in ogni lingua (con i limiti di lunghezza). */
type TextKey = 'name' | 'short_description' | 'description' | 'seo_title' | 'seo_description';
const TEXT_MAX: Record<TextKey, number> = { name: 200, short_description: 500, description: 20000, seo_title: 120, seo_description: 320 };
const TRANS_LANGS: TransLang[] = ['de', 'fr', 'en'];

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.').replace(/'/g, '')));
const str = (n: number | null | undefined) => (n == null ? '' : String(n));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x ?? {}));

export function ProductEditor() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [images, setImages] = useState<ImageDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [textLang, setTextLang] = useState<Lang>('it');
  const snapshot = useRef('');
  const originalImages = useRef<ImageProductSnapshot[]>([]);
  /** valori italiani al caricamento: se cambiano, le loro traduzioni dall'import non valgono più */
  const original = useRef<{ attributes: Record<string, unknown>; specs: string }>({ attributes: {}, specs: '[]' });

  const serialize = useCallback((f: FormState, v: VariantDraft[], im: ImageDraft[]) =>
    JSON.stringify([f, v.map(({ key: _k, ...r }) => r), im.map((i) => [i.id || i.key, i.alt])]), []);

  /* ---------- caricamento ---------- */
  const load = useCallback(async () => {
    setLoadError(null);
    const { data: cats, error: cErr } = await sb().from('categories').select('*').order('sort_order').order('name');
    if (cErr) { setLoadError(errorMessage(cErr)); return; }
    setCategories((cats || []) as Category[]);
    if (isNew) {
      const f = { ...EMPTY, category_id: (cats || []).find((c: Category) => !c.parent_id)?.id || '' };
      setForm(f); setVariants([]); setImages([]);
      snapshot.current = serialize(f, [], []);
      setLoading(false);
      return;
    }
    const [p, v, im] = await Promise.all([
      sb().from('products').select('*').eq('id', id).maybeSingle(),
      sb().from('product_variants').select('*').eq('product_id', id).order('sort_order').order('sku'),
      sb().from('product_images').select('*').eq('product_id', id).order('is_primary', { ascending: false }).order('sort_order')
    ]);
    const err = p.error || v.error || im.error;
    if (err) { setLoadError(errorMessage(err)); setLoading(false); return; }
    if (!p.data) { setLoadError('Prodotto non trovato: potrebbe essere stato eliminato.'); setLoading(false); return; }
    const prod = p.data as Product;
    const f: FormState = {
      name: prod.name, slug: prod.slug, sku: prod.sku || '', category_id: prod.category_id, brand: prod.brand,
      short_description: prod.short_description, description: prod.description, price: str(prod.price),
      currency: prod.currency, price_visible: prod.price_visible, availability: prod.availability, quantity: str(prod.quantity),
      attributes: prod.attributes || {}, specs: (prod.specs || []).map((s) => ({ key: crypto.randomUUID(), label: s.label, value: s.value })),
      badge: prod.badge, seo_title: prod.seo_title, seo_description: prod.seo_description, status: prod.status,
      translations: clone(prod.translations || {})
    };
    original.current = { attributes: clone(prod.attributes || {}), specs: JSON.stringify(prod.specs || []) };
    const vd: VariantDraft[] = ((v.data || []) as Variant[]).map((x) => ({
      key: x.id, id: x.id, sku: x.sku, label: x.label, attributes: x.attributes || {}, price: str(x.price), cost_price: str(x.cost_price),
      availability: x.availability, quantity: str(x.quantity), active: x.active,
      translations: x.translations || {}, origin: JSON.stringify([x.label, x.attributes || {}])
    }));
    const imgs = (im.data || []) as ProductImage[];
    const idr: ImageDraft[] = imgs.map((x) => ({ key: x.id, id: x.id, storage_path: x.storage_path, url: imageUrl('product-images', x.storage_path) || '', alt: x.alt, size: x.size_bytes }));
    originalImages.current = imgs.map((x) => ({ id: x.id, storage_path: x.storage_path }));
    setProduct(prod); setForm(f); setVariants(vd); setImages(idr); setSlugTouched(true);
    snapshot.current = serialize(f, vd, idr);
    setLoading(false);
  }, [id, isNew, serialize]);

  useEffect(() => { void load(); }, [load]);

  const dirty = !loading && serialize(form, variants, images) !== snapshot.current;

  /* ---------- protezione modifiche non salvate ---------- */
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ title: 'Uscire senza salvare?', text: 'Hai modifiche non salvate: andranno perse.', confirmLabel: 'Esci senza salvare', danger: true })
      .then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const category = categories.find((c) => c.id === form.category_id);
  const fields = category?.spec_fields || [];
  const productFields = fields.filter((f) => f.scope !== 'variant');
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  /* ---------- testi per lingua: italiano nelle colonne, le altre in translations ---------- */
  const txt = (k: TextKey, lang: Lang = textLang): string =>
    lang === 'it' ? form[k] : String(form.translations[lang]?.[k] ?? '');
  const setTxt = (k: TextKey, value: string) => {
    if (textLang === 'it') {
      if (k === 'name') setForm((f) => ({ ...f, name: value, slug: slugTouched ? f.slug : slugify(value) }));
      else set(k, value);
      return;
    }
    const lang = textLang;
    setForm((f) => ({ ...f, translations: { ...f.translations, [lang]: { ...(f.translations[lang] || {}), [k]: value } } }));
  };
  const errKey = (k: TextKey, lang: Lang = textLang) => (lang === 'it' ? k : `t:${lang}:${k}`);
  /** pallino sulle schede: manca almeno nome o descrizione breve tradotti */
  const missingLangs = useMemo(() => Object.fromEntries(TRANS_LANGS.map((l) => [l,
    !String(form.translations[l]?.name ?? '').trim() || (!!form.short_description.trim() && !String(form.translations[l]?.short_description ?? '').trim())
  ])) as Partial<Record<Lang, boolean>>, [form.translations, form.short_description]);
  const itPlaceholder = (k: TextKey) => (textLang === 'it' ? undefined : (form[k] || '').slice(0, 140));

  const variantPrices = useMemo(() => variants.filter((v) => v.active).map((v) => num(v.price)).filter((n): n is number => n != null && !Number.isNaN(n)), [variants]);

  /* ---------- validazione ---------- */
  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Il nome è obbligatorio.';
    else if (form.name.length > 200) e.name = 'Massimo 200 caratteri.';
    if (!form.slug) e.slug = 'Lo slug è obbligatorio.';
    else if (!SLUG_RE.test(form.slug)) e.slug = 'Solo lettere minuscole, numeri e trattini (es. cerchio-anja-nero).';
    if (form.sku.length > 80) e.sku = 'Massimo 80 caratteri.';
    if (!form.category_id) e.category_id = 'Scegli una categoria.';
    const p = num(form.price);
    if (form.price && (p == null || Number.isNaN(p) || p < 0)) e.price = 'Prezzo non valido.';
    const q = num(form.quantity);
    if (form.quantity && (q == null || !Number.isInteger(q) || q < 0)) e.quantity = 'Quantità non valida (numero intero).';
    if (form.short_description.length > 500) e.short_description = 'Massimo 500 caratteri.';
    if (form.seo_title.length > 120) e.seo_title = 'Massimo 120 caratteri.';
    if (form.seo_description.length > 320) e.seo_description = 'Massimo 320 caratteri.';
    for (const l of TRANS_LANGS) {
      for (const k of Object.keys(TEXT_MAX) as TextKey[]) {
        if (txt(k, l).length > TEXT_MAX[k]) e[errKey(k, l)] = `Massimo ${TEXT_MAX[k]} caratteri (${l.toUpperCase()}).`;
      }
    }
    const skus = new Map<string, number>();
    variants.forEach((v) => skus.set(v.sku.trim().toLowerCase(), (skus.get(v.sku.trim().toLowerCase()) || 0) + 1));
    variants.forEach((v) => {
      if (!v.sku.trim()) e[`v:${v.key}`] = 'Codice obbligatorio';
      else if ((skus.get(v.sku.trim().toLowerCase()) || 0) > 1) e[`v:${v.key}`] = 'Codice ripetuto';
      const vp = num(v.price);
      if (v.price && (vp == null || Number.isNaN(vp) || vp < 0)) e[`vp:${v.key}`] = 'Prezzo non valido';
      const vc = num(v.cost_price);
      if (v.cost_price && (vc == null || Number.isNaN(vc) || vc < 0)) e[`vp:${v.key}`] = 'Prezzo non valido';
    });
    if (Object.keys(e).some((k) => k.startsWith('v'))) e.variants = 'Controlla le varianti evidenziate (codice obbligatorio e univoco, prezzi validi).';
    return e;
  }

  /** translations da salvare: testi senza spazi superflui (vuoto = italiano sul sito).
      Attributi e caratteristiche tradotti dall'import si tolgono se il loro valore
      italiano è cambiato: meglio l'italiano che una traduzione non più vera. */
  function cleanTranslations(f: FormState): Translations {
    const attrsNow = cleanAttrs(f.attributes);
    const before = original.current.attributes;
    const changedAttrs = Object.keys({ ...before, ...attrsNow })
      .filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(attrsNow[k] ?? null));
    const specsNow = JSON.stringify(f.specs.filter((s) => s.label.trim() && s.value.trim()).map((s) => ({ label: s.label.trim(), value: s.value.trim() })));
    const specsChanged = specsNow !== original.current.specs;
    const out: Translations = {};
    for (const l of TRANS_LANGS) {
      const t: Record<string, unknown> = { ...(f.translations[l] || {}) };
      for (const k of Object.keys(TEXT_MAX)) {
        const v = String(t[k] ?? '').trim();
        if (v) t[k] = v; else delete t[k];
      }
      if (t.attributes && typeof t.attributes === 'object') {
        const a: Record<string, unknown> = { ...(t.attributes as Record<string, unknown>) };
        changedAttrs.forEach((k) => delete a[k]);
        if (Object.keys(a).length) t.attributes = a; else delete t.attributes;
      }
      if (specsChanged) delete t.specs;
      if (Object.keys(t).length) out[l] = t;
    }
    return out;
  }

  /* ---------- salvataggio ---------- */
  async function save(targetStatus?: ProductStatus) {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      // errore in una traduzione: mostra la scheda di quella lingua
      const first = Object.keys(e)[0];
      if (first.startsWith('t:')) setTextLang(first.split(':')[1] as Lang);
      else if (['name', 'short_description', 'seo_title', 'seo_description'].includes(first)) setTextLang('it');
      toast.error('Controlla i campi evidenziati', Object.values(e)[0]);
      document.querySelector('.field--error, .is-invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSaving(true);
    const status = targetStatus || form.status;
    const payload = {
      name: form.name.trim(), slug: form.slug, sku: form.sku.trim() || null, category_id: form.category_id,
      brand: form.brand.trim(), short_description: form.short_description.trim(), description: form.description.trim(),
      price: num(form.price), currency: form.currency, price_visible: form.price_visible, availability: form.availability,
      quantity: num(form.quantity), attributes: cleanAttrs(form.attributes),
      specs: form.specs.filter((s) => s.label.trim() && s.value.trim()).map((s) => ({ label: s.label.trim(), value: s.value.trim() })),
      badge: form.badge, seo_title: form.seo_title.trim(), seo_description: form.seo_description.trim(), status,
      translations: cleanTranslations(form)
    };
    try {
      let productId = id;
      if (isNew) {
        const { data, error } = await sb().from('products').insert(payload).select('id').single();
        if (error) throw error;
        productId = data.id as string;
      } else {
        const { error } = await sb().from('products').update(payload).eq('id', id);
        if (error) throw error;
      }
      await saveVariants(productId!);
      await saveImages(productId!);
      toast.success(isNew ? 'Prodotto creato' : 'Modifiche salvate',
        status === 'published' ? SUL_SITO : status === 'draft' ? 'Salvato come bozza: non è visibile sul sito.' : 'Archiviato: non è visibile sul sito.');
      catalogoCambiato();
      if (isNew) {
        snapshot.current = serialize(form, variants, images);
        nav(`/prodotti/${productId}`, { replace: true });
      } else {
        await load();
      }
    } catch (err) {
      toast.error(err);
      if (!isNew) await load().catch(() => {});
    } finally {
      setSaving(false);
    }
  }

  async function saveVariants(productId: string) {
    const { data: existing, error } = await sb().from('product_variants').select('id').eq('product_id', productId);
    if (error) throw error;
    const keep = new Set(variants.filter((v) => v.id).map((v) => v.id));
    const toDelete = (existing || []).map((x: { id: string }) => x.id).filter((x: string) => !keep.has(x));
    if (toDelete.length) {
      const { error: dErr } = await sb().from('product_variants').delete().in('id', toDelete);
      if (dErr) throw dErr;
    }
    const rows = variants.map((v, i) => ({
      ...(v.id ? { id: v.id } : {}),
      product_id: productId,
      sku: v.sku.trim(),
      label: variantLabel(fields.filter((f) => f.scope === 'variant'), v.attributes) || v.label,
      attributes: cleanAttrs(v.attributes),
      price: num(v.price), cost_price: num(v.cost_price), availability: v.availability,
      quantity: num(v.quantity), active: v.active, sort_order: i,
      // traduzioni di etichetta/attributi valide solo se la variante non è cambiata
      translations: v.id && v.origin === JSON.stringify([v.label, v.attributes]) ? (v.translations || {}) : {}
    }));
    const updates = rows.filter((r) => 'id' in r);
    const inserts = rows.filter((r) => !('id' in r));
    if (updates.length) {
      const { error: uErr } = await sb().from('product_variants').upsert(updates, { onConflict: 'id' });
      if (uErr) throw uErr;
    }
    if (inserts.length) {
      const { error: iErr } = await sb().from('product_variants').insert(inserts);
      if (iErr) throw iErr;
    }
  }

  async function saveImages(productId: string) {
    const keepIds = new Set(images.filter((i) => i.id).map((i) => i.id));
    const removed = originalImages.current.filter((o) => !keepIds.has(o.id));
    if (removed.length) {
      const { error } = await sb().from('product_images').delete().in('id', removed.map((r) => r.id));
      if (error) throw error;
      await sb().storage.from('product-images').remove(removed.map((r) => r.storage_path));
    }
    // nessuna immagine principale durante il riordino (indice univoco)
    if (images.some((i) => i.id)) {
      const { error } = await sb().from('product_images').update({ is_primary: false }).eq('product_id', productId);
      if (error) throw error;
    }
    for (let i = 0; i < images.length; i++) {
      const im = images[i];
      if (im.file) {
        const prepared = await prepareImage(im.file);
        const ext = prepared.type === 'image/webp' ? 'webp' : prepared.type.split('/')[1];
        const path = `${productId}/${crypto.randomUUID()}.${ext}`;
        const up = await sb().storage.from('product-images').upload(path, prepared.blob, { contentType: prepared.type, cacheControl: '31536000' });
        if (up.error) throw up.error;
        const { error } = await sb().from('product_images').insert({
          product_id: productId, storage_path: path, alt: im.alt.trim(), sort_order: i, is_primary: i === 0,
          width: prepared.width, height: prepared.height, size_bytes: prepared.blob.size, mime_type: prepared.type
        });
        if (error) { await sb().storage.from('product-images').remove([path]); throw error; }
      } else if (im.id) {
        const { error } = await sb().from('product_images').update({ alt: im.alt.trim(), sort_order: i, is_primary: i === 0 }).eq('id', im.id);
        if (error) throw error;
      }
    }
  }

  async function remove() {
    if (!product) return;
    const ok = await confirm({
      title: 'Eliminare il prodotto?',
      text: <>Eliminerai definitivamente <b>{product.name}</b> con varianti e immagini. Non si può annullare.<br /><br />Per toglierlo solo dal sito usa <b>Archivia</b>.</>,
      confirmLabel: 'Elimina definitivamente', danger: true
    });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteProducts([product.id]);
      snapshot.current = serialize(form, variants, images);
      toast.success('Prodotto eliminato');
      catalogoCambiato();
      nav('/prodotti', { replace: true });
    } catch (e) {
      toast.error(e);
      setSaving(false);
    }
  }

  if (loading) return <PageLoader />;
  if (loadError) return <ErrorState error={loadError} onRetry={load} />;

  const publicUrl = `${location.origin}${productPath(textLang, form.slug || 'slug-prodotto')}`;
  // anteprima Google nella lingua scelta, con le stesse regole del sito (vuoto = italiano)
  const pick = (k: TextKey) => txt(k).trim() || form[k];
  const catName = (category && textLang !== 'it' && String(category.translations?.[textLang]?.name ?? '')) || category?.name || 'Categoria';
  const seoTitle = pick('seo_title') || `${pick('name') || 'Nome prodotto'} | ${catName}`;
  const seoDesc = pick('seo_description') || pick('short_description') || 'Aggiungi una descrizione breve o una meta description.';

  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate>
      <div className="page-head">
        <div className="page-head__txt">
          <Link to="/prodotti" className="back"><ArrowLeft size={15} />Prodotti</Link>
          <h1>{isNew ? 'Nuovo prodotto' : form.name || 'Prodotto'}</h1>
          {!isNew && <p className="row-gap"><StatusBadge status={product!.status} />{dirty && <span className="unsaved">Modifiche non salvate</span>}</p>}
        </div>
        <div className="page-head__actions">
          {!isNew && product?.status === 'published' && (
            <a className="btn btn--ghost" href={productPath(textLang, product.slug)} target="_blank" rel="noreferrer"><ExternalLink size={15} />Vedi sul sito{textLang !== 'it' ? ` (${textLang.toUpperCase()})` : ''}</a>
          )}
          {isNew ? <>
            <button type="button" className="btn" disabled={saving} onClick={() => save('draft')}><Save size={15} />Salva come bozza</button>
            <button type="button" className="btn btn--primary" disabled={saving} onClick={() => save('published')}>{saving ? <Spinner size={15} /> : <Send size={15} />}Pubblica</button>
          </> : <>
            {form.status !== 'published' && <button type="button" className="btn" disabled={saving} onClick={() => save('published')}><Send size={15} />Salva e pubblica</button>}
            <button type="submit" className="btn btn--primary" disabled={saving || !dirty}>{saving ? <Spinner size={15} /> : <Save size={15} />}Salva modifiche</button>
          </>}
        </div>
      </div>

      <div className="editor__grid">
        <div className="editor__main">
          <section className="card">
            <header className="card__head"><h2>Informazioni generali</h2><LangTabs value={textLang} onChange={setTextLang} missing={missingLangs} /></header>
            <div className="card__body stack">
              <Field label="Nome prodotto" htmlFor="name" required={textLang === 'it'} error={errors[errKey('name')]} hint={langHint(textLang)}>
                <input id="name" className="input" value={txt('name')} maxLength={200} placeholder={itPlaceholder('name')}
                  lang={textLang} onChange={(e) => setTxt('name', e.target.value)} />
              </Field>
              <div className="grid-2-tight">
                <Field label="Codice prodotto / SKU" htmlFor="sku" error={errors.sku} hint="Facoltativo se le varianti hanno i loro codici.">
                  <input id="sku" className="input mono" value={form.sku} maxLength={80} onChange={(e) => set('sku', e.target.value)} />
                </Field>
                <Field label="Marca" htmlFor="brand">
                  <input id="brand" className="input" value={form.brand} maxLength={80} onChange={(e) => set('brand', e.target.value)} />
                </Field>
              </div>
              <Field label="Descrizione breve" htmlFor="short" hint={textLang === 'it' ? 'Compare nel catalogo e in cima alla pagina prodotto.' : langHint(textLang)} error={errors[errKey('short_description')]} counter={[txt('short_description').length, 500]}>
                <textarea id="short" className="input" rows={3} value={txt('short_description')} placeholder={itPlaceholder('short_description')} lang={textLang} onChange={(e) => setTxt('short_description', e.target.value)} />
              </Field>
              <Field label="Descrizione completa" htmlFor="desc" hint={textLang === 'it' ? "Testo libero; lascia una riga vuota tra un paragrafo e l'altro." : langHint(textLang)} error={errors[errKey('description')]}>
                <textarea id="desc" className="input" rows={8} value={txt('description')} maxLength={20000} placeholder={itPlaceholder('description')} lang={textLang} onChange={(e) => setTxt('description', e.target.value)} />
              </Field>
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>Immagini</h2><span className="muted">La prima è l'immagine principale · trascina per riordinare</span></header>
            <div className="card__body">
              <ImageManager images={images} onChange={setImages} productName={form.name} />
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>Prezzo e disponibilità</h2></header>
            <div className="card__body stack">
              <div className="grid-3-tight">
                {variants.length ? (
                  <Field label="Prezzo" hint="Con le varianti il prezzo si imposta per ciascuna misura.">
                    <div className="input input--static">{variantPrices.length ? `${formatPrice(Math.min(...variantPrices), form.currency)} – ${formatPrice(Math.max(...variantPrices), form.currency)}` : 'Nessun prezzo nelle varianti'}</div>
                  </Field>
                ) : (
                  <Field label="Prezzo" htmlFor="price" error={errors.price} hint="Facoltativo.">
                    <input id="price" className="input num" inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value)} placeholder="0.00" />
                  </Field>
                )}
                <Field label="Valuta" htmlFor="currency">
                  <select id="currency" className="input select" value={form.currency} onChange={(e) => set('currency', e.target.value as 'CHF' | 'EUR')}>
                    <option value="CHF">CHF</option><option value="EUR">EUR</option>
                  </select>
                </Field>
                <Field label="Visibilità prezzo">
                  <Switch checked={form.price_visible} onChange={(v) => set('price_visible', v)} label={form.price_visible ? 'Mostrato sul sito' : 'Nascosto (prezzo su richiesta)'} />
                </Field>
              </div>
              <div className="grid-3-tight">
                <Field label="Disponibilità" htmlFor="avail">
                  <select id="avail" className="input select" value={form.availability} onChange={(e) => set('availability', e.target.value as Availability)}>
                    {(Object.keys(AVAILABILITY) as Availability[]).map((a) => <option key={a} value={a}>{AVAILABILITY[a]}</option>)}
                  </select>
                </Field>
                <Field label="Quantità disponibile" htmlFor="qty" error={errors.quantity} hint="Facoltativa: mostrata solo se disponibile.">
                  <input id="qty" className="input num" inputMode="numeric" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} />
                </Field>
              </div>
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>Caratteristiche tecniche</h2>{category && <span className="muted">Campi della categoria «{category.name}»</span>}</header>
            <div className="card__body stack">
              {productFields.length > 0 && (
                <div className="grid-2-tight">
                  {productFields.map((f) => (
                    <Field key={f.key} label={`${f.label}${f.unit ? ` (${f.unit})` : ''}`} htmlFor={`attr-${f.key}`}>
                      <input id={`attr-${f.key}`} className="input" inputMode={f.type === 'number' ? 'decimal' : undefined} value={form.attributes[f.key] ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const attrs = { ...form.attributes };
                          if (raw === '') delete attrs[f.key];
                          else attrs[f.key] = f.type === 'number' && !Number.isNaN(Number(raw.replace(',', '.'))) ? Number(raw.replace(',', '.')) : raw;
                          set('attributes', attrs);
                        }} />
                    </Field>
                  ))}
                </div>
              )}
              <div>
                <div className="subhead">
                  <h3>Caratteristiche aggiuntive</h3>
                  <button type="button" className="btn btn--sm" onClick={() => set('specs', [...form.specs, { key: crypto.randomUUID(), label: '', value: '' }])}><Plus size={14} />Aggiungi</button>
                </div>
                {form.specs.length ? (
                  <div className="kv">
                    {form.specs.map((s) => (
                      <div key={s.key} className="kv__row">
                        <input className="input" placeholder="Caratteristica (es. Materiale)" value={s.label} maxLength={80}
                          onChange={(e) => set('specs', form.specs.map((x) => x.key === s.key ? { ...x, label: e.target.value } : x))} aria-label="Nome caratteristica" />
                        <input className="input" placeholder="Valore (es. Alluminio)" value={s.value} maxLength={200}
                          onChange={(e) => set('specs', form.specs.map((x) => x.key === s.key ? { ...x, value: e.target.value } : x))} aria-label="Valore caratteristica" />
                        <button type="button" className="icon-btn icon-btn--danger" onClick={() => set('specs', form.specs.filter((x) => x.key !== s.key))} aria-label="Rimuovi caratteristica"><Trash2 size={15} /></button>
                      </div>
                    ))}
                  </div>
                ) : <p className="field__hint">Aggiungi caratteristiche libere non previste dalla categoria (materiale, omologazione, garanzia…).</p>}
              </div>
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>Varianti e misure</h2><span className="muted">Tabella tecnica mostrata nella pagina prodotto</span></header>
            <div className="card__body">
              {errors.variants && <p className="form-error" role="alert">{errors.variants}</p>}
              <VariantsEditor fields={fields} variants={variants} onChange={setVariants} currency={form.currency} errors={errors} />
              {!variants.length && <p className="field__hint">Nessuna variante: il prodotto ha un solo codice e un solo prezzo. Aggiungi varianti per misure, colori o versioni diverse.</p>}
            </div>
          </section>

          {!isNew && product && <FitmentsCard productId={product.id} publicHref={product.status === 'published' ? `${productPath('it', product.slug)}#veicoli` : null} />}

          <section className="card">
            <header className="card__head"><h2>SEO</h2><LangTabs value={textLang} onChange={setTextLang} missing={missingLangs} label="Lingua della SEO" /></header>
            <div className="card__body stack">
              <div className="serp" aria-label="Anteprima risultato di ricerca">
                <span className="serp__url">{publicUrl.replace(/^https?:\/\//, '')}</span>
                <b className="serp__title">{seoTitle.length > 65 ? seoTitle.slice(0, 63) + '…' : seoTitle}</b>
                <span className="serp__desc">{seoDesc.length > 160 ? seoDesc.slice(0, 157) + '…' : seoDesc}</span>
              </div>
              <Field label="Slug (indirizzo della pagina)" htmlFor="slug" required error={errors.slug} hint={<>Uguale in tutte le lingue. URL {textLang.toUpperCase()}: <span className="mono">{publicUrl}</span></>}>
                <div className="input-group">
                  <span className="input-group__pre">/{textLang}/{PRODUCT_SEG[textLang]}/</span>
                  <input id="slug" className="input mono" value={form.slug} maxLength={160}
                    onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-')); }}
                    onBlur={() => set('slug', slugify(form.slug))} />
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => { setSlugTouched(false); set('slug', slugify(form.name)); }}>Dal nome</button>
                </div>
              </Field>
              <Field label="Meta title" htmlFor="seot" error={errors[errKey('seo_title')]} counter={[txt('seo_title').length, 70]} hint={`Consigliati 50–70 caratteri. Vuoto = nome prodotto e categoria${textLang === 'it' ? '' : ' in questa lingua'}.`}>
                <input id="seot" className="input" value={txt('seo_title')} maxLength={120} placeholder={itPlaceholder('seo_title')} lang={textLang} onChange={(e) => setTxt('seo_title', e.target.value)} />
              </Field>
              <Field label="Meta description" htmlFor="seod" error={errors[errKey('seo_description')]} counter={[txt('seo_description').length, 160]} hint={`Consigliati 120–160 caratteri. Vuota = descrizione breve${textLang === 'it' ? '' : ' in questa lingua'}.`}>
                <textarea id="seod" className="input" rows={3} value={txt('seo_description')} maxLength={320} placeholder={itPlaceholder('seo_description')} lang={textLang} onChange={(e) => setTxt('seo_description', e.target.value)} />
              </Field>
            </div>
          </section>
        </div>

        <aside className="editor__side">
          <section className="card">
            <header className="card__head"><h2>Pubblicazione</h2></header>
            <div className="card__body stack">
              <div className="radio-cards" role="radiogroup" aria-label="Stato del prodotto">
                {(['draft', 'published', 'archived'] as ProductStatus[]).map((s) => (
                  <label key={s} className={`radio-card${form.status === s ? ' is-on' : ''}`}>
                    <input type="radio" name="status" value={s} checked={form.status === s} onChange={() => set('status', s)} />
                    {s === 'draft' ? <FileEdit size={16} /> : s === 'published' ? <Send size={16} /> : <Archive size={16} />}
                    <span><b>{PRODUCT_STATUS[s]}</b><small>{s === 'draft' ? 'Non visibile, in preparazione' : s === 'published' ? 'Visibile nel catalogo pubblico' : 'Nascosto, conservato per storico'}</small></span>
                  </label>
                ))}
              </div>
              {!isNew && product && (
                <dl className="meta">
                  <div><dt>Creato</dt><dd>{formatDateTime(product.created_at)}</dd></div>
                  <div><dt>Ultima modifica</dt><dd>{formatDateTime(product.updated_at)}</dd></div>
                  {product.published_at && <div><dt>Prima pubblicazione</dt><dd>{formatDateTime(product.published_at)}</dd></div>}
                  {product.import_key && <div><dt>Origine</dt><dd>Importato dal listino fornitore</dd></div>}
                </dl>
              )}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>Organizzazione</h2></header>
            <div className="card__body stack">
              <Field label="Categoria" htmlFor="cat" required error={errors.category_id}>
                <select id="cat" className="input select" value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
                  <option value="">Scegli…</option>
                  {categories.filter((c) => !c.parent_id).map((c) => [
                    <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (inattiva)'}</option>,
                    ...categories.filter((s) => s.parent_id === c.id).map((s) => <option key={s.id} value={s.id}>— {s.name}{s.active ? '' : ' (inattiva)'}</option>)
                  ])}
                </select>
              </Field>
              <Field label="Etichetta nel catalogo" htmlFor="badge" hint="«In offerta» e «Liquidazione» compaiono nel filtro Offerte.">
                <select id="badge" className="input select" value={form.badge || ''} onChange={(e) => set('badge', (e.target.value || null) as Badge)}>
                  <option value="">Nessuna</option>
                  {(Object.keys(BADGE) as Exclude<Badge, null>[]).map((b) => <option key={b} value={b}>{BADGE[b]}</option>)}
                </select>
              </Field>
            </div>
          </section>

          {!isNew && (
            <section className="card card--danger">
              <header className="card__head"><h2>Zona pericolosa</h2></header>
              <div className="card__body stack">
                <p className="muted small">Eliminare un prodotto è definitivo. Per toglierlo dal sito conservandolo, scegli «Archiviato».</p>
                <button type="button" className="btn btn--danger-ghost" onClick={remove} disabled={saving}><Trash2 size={15} />Elimina prodotto</button>
              </div>
            </section>
          )}
        </aside>
      </div>

      {dirty && (
        <div className="savebar" role="region" aria-label="Modifiche non salvate">
          <span>Modifiche non salvate</span>
          <div>
            {!isNew && <button type="button" className="btn btn--ghost btn--sm" onClick={() => void load()} disabled={saving}>Annulla modifiche</button>}
            <button type="button" className="btn btn--primary btn--sm" onClick={() => void save(isNew ? 'draft' : undefined)} disabled={saving}>
              {saving ? <Spinner size={14} /> : <Save size={14} />}{isNew ? 'Salva come bozza' : 'Salva'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

interface ImageProductSnapshot { id: string; storage_path: string }

function cleanAttrs(a: Record<string, string | number>) {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(a)) {
    if (v === '' || v == null) continue;
    out[k] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}
