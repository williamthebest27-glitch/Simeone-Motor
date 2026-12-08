import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, FolderTree, Pencil, Trash2, ArrowUp, ArrowDown, ImagePlus, X, CornerDownRight } from 'lucide-react';
import { sb, imageUrl } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { slugify, SLUG_RE } from '../../lib/format';
import type { Category, Lang, SpecField, TransLang, Translations } from '../../lib/types';
import { EmptyState, ErrorState, Field, Menu, PageHeader, PageLoader, Spinner, Switch, Thumb } from '../../ui/kit';
import { LangTabs, langHint } from '../../ui/langTabs';
import { Modal, useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { prepareImage, validateImage } from '../products/productOps';
import { catalogoCambiato, SUL_SITO } from '../../lib/sito';

export function Categories() {
  const [rows, setRows] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    setError(null);
    const { data, error: err } = await sb().from('category_overview').select('*').order('sort_order').order('name');
    if (err) { setError(errorMessage(err)); return; }
    setRows((data || []) as Category[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!rows) return <PageLoader />;

  const top = rows.filter((c) => !c.parent_id);
  const childrenOf = (id: string) => rows.filter((c) => c.parent_id === id);

  async function move(c: Category, dir: -1 | 1) {
    const siblings = rows!.filter((x) => x.parent_id === c.parent_id);
    const i = siblings.findIndex((x) => x.id === c.id);
    const other = siblings[i + dir];
    if (!other) return;
    setBusyId(c.id);
    // riassegna un ordine pulito a tutti i fratelli, scambiando i due
    const ordered = siblings.slice();
    [ordered[i], ordered[i + dir]] = [ordered[i + dir], ordered[i]];
    const results = await Promise.all(ordered.map((x, idx) => sb().from('categories').update({ sort_order: (idx + 1) * 10 }).eq('id', x.id)));
    setBusyId(null);
    const err = results.find((r) => r.error)?.error;
    if (err) toast.error(err);
    void load();
  }

  async function toggle(c: Category, active: boolean) {
    setBusyId(c.id);
    const { error: err } = await sb().from('categories').update({ active }).eq('id', c.id);
    setBusyId(null);
    if (err) return toast.error(err);
    toast.success(active ? 'Categoria attivata' : 'Categoria disattivata', active ? SUL_SITO : 'I suoi prodotti spariranno dal sito con il prossimo aggiornamento.');
    catalogoCambiato();
    void load();
  }

  async function remove(c: Category) {
    if ((c.product_count || 0) > 0 || (c.child_count || 0) > 0) {
      await confirm({
        title: 'Categoria non eliminabile',
        text: <>«{c.name}» contiene {c.product_count ? <b>{c.product_count} prodotti</b> : null}{c.product_count && c.child_count ? ' e ' : ''}{c.child_count ? <b>{c.child_count} sottocategorie</b> : null}. Sposta o elimina prima i contenuti, oppure disattivala per nasconderla dal sito.{c.product_count ? <><br /><br /><Link to={`/prodotti?categoria=${c.id}`}>Vedi i prodotti della categoria</Link></> : null}</>,
        confirmLabel: 'Ho capito'
      });
      return;
    }
    const ok = await confirm({ title: 'Eliminare la categoria?', text: <>La categoria <b>{c.name}</b> verrà eliminata definitivamente.</>, confirmLabel: 'Elimina', danger: true });
    if (!ok) return;
    setBusyId(c.id);
    const { error: err } = await sb().from('categories').delete().eq('id', c.id);
    if (!err && c.image_path) await sb().storage.from('category-images').remove([c.image_path]);
    setBusyId(null);
    if (err) return toast.error(err);
    toast.success('Categoria eliminata');
    catalogoCambiato();
    void load();
  }

  const row = (c: Category, isChild: boolean, idx: number, count: number) => (
    <tr key={c.id} className={c.active ? '' : 'is-off'}>
      <td>
        <div className="cell-prod">
          {isChild && <CornerDownRight size={15} className="muted" aria-hidden="true" />}
          <Thumb src={imageUrl('category-images', c.image_path)} size={36} />
          <div>
            <button className="linklike cell-prod__name" onClick={() => setEditing(c)}>{c.name}</button>
            <small className="mono">/{c.slug}</small>
          </div>
        </div>
      </td>
      <td className="num">
        <Link to={`/prodotti?categoria=${c.id}`} className="muted-link">{c.product_count || 0}</Link>
        {!!c.product_count && <small className="muted block">{c.published_count} pubblicati</small>}
      </td>
      <td className="hide-sm">{(c.spec_fields || []).length ? `${c.spec_fields.length} campi` : <span className="muted">—</span>}</td>
      <td><Switch checked={c.active} disabled={busyId === c.id} onChange={(v) => void toggle(c, v)} label={c.active ? 'Attiva' : 'Inattiva'} /></td>
      <td className="col-order">
        <button className="icon-btn icon-btn--sm" disabled={idx === 0 || !!busyId} onClick={() => void move(c, -1)} aria-label={`Sposta su ${c.name}`}><ArrowUp size={15} /></button>
        <button className="icon-btn icon-btn--sm" disabled={idx === count - 1 || !!busyId} onClick={() => void move(c, 1)} aria-label={`Sposta giù ${c.name}`}><ArrowDown size={15} /></button>
      </td>
      <td className="col-actions">
        <Menu items={[
          { label: 'Modifica', icon: <Pencil size={15} />, onClick: () => setEditing(c) },
          'sep',
          { label: 'Elimina', icon: <Trash2 size={15} />, danger: true, onClick: () => void remove(c) }
        ]} />
      </td>
    </tr>
  );

  return (
    <>
      <PageHeader
        title="Categorie"
        subtitle="Le categorie attive con prodotti pubblicati compaiono nei filtri e nella navigazione del catalogo."
        actions={<button className="btn btn--primary" onClick={() => setEditing('new')}><Plus size={16} />Nuova categoria</button>}
      />
      {!rows.length ? (
        <EmptyState icon={<FolderTree size={22} />} title="Nessuna categoria" text="Crea la prima categoria per organizzare il catalogo." action={<button className="btn btn--primary" onClick={() => setEditing('new')}><Plus size={16} />Nuova categoria</button>} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Categoria</th><th className="num">Prodotti</th><th className="hide-sm">Campi tecnici</th><th>Stato</th><th>Ordine</th><th className="col-actions"><span className="sr">Azioni</span></th></tr></thead>
            <tbody>
              {top.map((c, i) => [row(c, false, i, top.length), ...childrenOf(c.id).map((s, j, arr) => row(s, true, j, arr.length))])}
            </tbody>
          </table>
        </div>
      )}
      <CategoryDialog
        category={editing === 'new' ? null : editing}
        open={editing !== null}
        all={rows}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); void load(); }}
      />
    </>
  );
}

/* ---------- creazione / modifica ---------- */
interface FieldDraft extends SpecField { _k: string }

const TRANS_LANGS: TransLang[] = ['de', 'fr', 'en'];

/** Traduzioni da salvare: testi senza spazi superflui, chiavi vuote tolte (vuoto = italiano sul sito). */
function cleanCategoryTranslations(t: Translations): Translations {
  const out: Translations = {};
  for (const l of TRANS_LANGS) {
    const src: Record<string, unknown> = { ...(t[l] || {}) };
    for (const k of ['name', 'description']) {
      const v = String(src[k] ?? '').trim();
      if (v) src[k] = v; else delete src[k];
    }
    if (Object.keys(src).length) out[l] = src;
  }
  return out;
}

function CategoryDialog({ category, open, all, onClose, onSaved }: { category: Category | null; open: boolean; all: Category[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [lang, setLang] = useState<Lang>('it');
  const [translations, setTranslations] = useState<Translations>({});
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');
  const [active, setActive] = useState(true);
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [image, setImage] = useState<{ path: string | null; file: File | null; preview: string | null }>({ path: null, file: null, preview: null });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(category?.name || '');
    setSlug(category?.slug || '');
    setSlugTouched(!!category);
    setDescription(category?.description || '');
    setParentId(category?.parent_id || '');
    setActive(category?.active ?? true);
    setFields((category?.spec_fields || []).map((f) => ({ ...f, _k: crypto.randomUUID() })));
    setImage({ path: category?.image_path || null, file: null, preview: imageUrl('category-images', category?.image_path) });
    setTranslations(JSON.parse(JSON.stringify(category?.translations || {})));
    setLang('it');
    setErrors({});
  }, [open, category]);

  const parents = all.filter((c) => !c.parent_id && c.id !== category?.id);
  const hasChildren = !!category && all.some((c) => c.parent_id === category.id);

  /* testi per lingua: italiano nelle colonne, le altre in translations */
  const tget = (k: 'name' | 'description', l: Lang = lang) =>
    l === 'it' ? (k === 'name' ? name : description) : String(translations[l]?.[k] ?? '');
  const tset = (k: 'name' | 'description', v: string) => {
    if (lang === 'it') {
      if (k === 'name') { setName(v); if (!slugTouched) setSlug(slugify(v)); } else setDescription(v);
      return;
    }
    const l = lang;
    setTranslations((t) => ({ ...t, [l]: { ...(t[l] || {}), [k]: v } }));
  };
  const missing = Object.fromEntries(TRANS_LANGS.map((l) => [l,
    !String(translations[l]?.name ?? '').trim() || fields.some((f) => f.label.trim() && !(f.labels?.[l] || '').trim())
  ])) as Partial<Record<Lang, boolean>>;
  const errKey = (k: string, l: Lang = lang) => (l === 'it' ? k : `t:${l}:${k}`);

  async function save() {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Il nome è obbligatorio.';
    if (!SLUG_RE.test(slug)) e.slug = 'Solo lettere minuscole, numeri e trattini.';
    for (const l of TRANS_LANGS) {
      if (tget('name', l).length > 120) e[errKey('name', l)] = `Massimo 120 caratteri (${l.toUpperCase()}).`;
      if (tget('description', l).length > 2000) e[errKey('description', l)] = `Massimo 2000 caratteri (${l.toUpperCase()}).`;
    }
    const keys = new Set<string>();
    fields.forEach((f) => {
      if (!f.label.trim()) e[`f:${f._k}`] = 'Etichetta obbligatoria';
      const k = f.key || slugify(f.label).replace(/-/g, '_');
      if (keys.has(k)) e[`f:${f._k}`] = 'Campo ripetuto';
      keys.add(k);
    });
    setErrors(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0];
      if (first.startsWith('t:')) setLang(first.split(':')[1] as Lang);
      else if (first === 'name' || first.startsWith('f:')) setLang('it');
      return;
    }

    setBusy(true);
    try {
      let image_path = image.path;
      if (image.file) {
        const prepared = await prepareImage(image.file);
        const path = `${crypto.randomUUID()}.${prepared.type === 'image/webp' ? 'webp' : prepared.type.split('/')[1]}`;
        const up = await sb().storage.from('category-images').upload(path, prepared.blob, { contentType: prepared.type, cacheControl: '31536000' });
        if (up.error) throw up.error;
        image_path = path;
      }
      const payload = {
        name: name.trim(), slug, description: description.trim(), parent_id: parentId || null, active, image_path,
        translations: cleanCategoryTranslations(translations),
        spec_fields: fields.map(({ _k: _x, labels, ...f }) => {
          const tl = Object.fromEntries(TRANS_LANGS.map((l) => [l, (labels?.[l] || '').trim()]).filter(([, v]) => v));
          return { ...f, key: f.key || slugify(f.label).replace(/-/g, '_'), label: f.label.trim(), unit: f.unit.trim(), ...(Object.keys(tl).length ? { labels: tl } : {}) };
        }),
        ...(category ? {} : { sort_order: (Math.max(0, ...all.filter((c) => (c.parent_id || '') === parentId).map((c) => c.sort_order)) + 10) })
      };
      const res = category
        ? await sb().from('categories').update(payload).eq('id', category.id)
        : await sb().from('categories').insert(payload);
      if (res.error) {
        if (image.file && image_path) await sb().storage.from('category-images').remove([image_path]);
        throw res.error;
      }
      if (category?.image_path && category.image_path !== image_path) await sb().storage.from('category-images').remove([category.image_path]);
      toast.success(category ? 'Categoria aggiornata' : 'Categoria creata', SUL_SITO);
      catalogoCambiato();
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const upd = (k: string, patch: Partial<FieldDraft>) => setFields((l) => l.map((f) => f._k === k ? { ...f, ...patch } : f));

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="lg"
      title={category ? `Modifica «${category.name}»` : 'Nuova categoria'}
      footer={<>
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>Annulla</button>
        <button className="btn btn--primary" onClick={save} disabled={busy}>{busy && <Spinner size={15} />}{category ? 'Salva' : 'Crea categoria'}</button>
      </>}>
      <div className="stack">
        <div className="lang-row">
          <span className="muted small">{lang === 'it' ? 'Testi in italiano (lingua principale).' : langHint(lang)}</span>
          <LangTabs value={lang} onChange={setLang} missing={missing} label="Lingua di nome, descrizione ed etichette" />
        </div>
        <div className="grid-2-tight">
          <Field label="Nome" htmlFor="c-name" required={lang === 'it'} error={errors[errKey('name')]}>
            <input id="c-name" className="input" value={tget('name')} maxLength={120} lang={lang} placeholder={lang === 'it' ? undefined : name}
              onChange={(e) => tset('name', e.target.value)} />
          </Field>
          <Field label="Slug" htmlFor="c-slug" required error={errors.slug} hint="Uguale in tutte le lingue; usato nei link del catalogo (?categoria=…).">
            <input id="c-slug" className="input mono" value={slug} maxLength={120} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')); }} onBlur={() => setSlug(slugify(slug))} />
          </Field>
        </div>
        <Field label="Descrizione" htmlFor="c-desc" error={errors[errKey('description')]} counter={[tget('description').length, 2000]}>
          <textarea id="c-desc" className="input" rows={3} value={tget('description')} maxLength={2000} lang={lang}
            placeholder={lang === 'it' ? undefined : description.slice(0, 140)} onChange={(e) => tset('description', e.target.value)} />
        </Field>
        <div className="grid-2-tight">
          <Field label="Categoria principale" htmlFor="c-parent" hint={hasChildren ? 'Ha già sottocategorie: resta una categoria principale.' : 'Lascia vuoto per una categoria principale.'}>
            <select id="c-parent" className="input select" value={parentId} disabled={hasChildren} onChange={(e) => setParentId(e.target.value)}>
              <option value="">— Nessuna (categoria principale)</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Stato">
            <Switch checked={active} onChange={setActive} label={active ? 'Attiva: visibile sul sito' : 'Inattiva: nascosta con i suoi prodotti'} />
          </Field>
        </div>
        <Field label="Immagine">
          <div className="catimg">
            {image.preview ? <img src={image.preview} alt="" /> : <span className="catimg__none" />}
            <div className="row-gap">
              <button type="button" className="btn btn--sm" onClick={() => fileInput.current?.click()}><ImagePlus size={14} />{image.preview ? 'Sostituisci' : 'Carica'}</button>
              {image.preview && <button type="button" className="btn btn--sm btn--ghost" onClick={() => setImage({ path: null, file: null, preview: null })}><X size={14} />Rimuovi</button>}
            </div>
            <input ref={fileInput} type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              const err = validateImage(f);
              if (err) return toast.error(err);
              setImage({ path: null, file: f, preview: URL.createObjectURL(f) });
            }} />
          </div>
        </Field>

        <div>
          <div className="subhead">
            <h3>Campi tecnici</h3>
            <button type="button" className="btn btn--sm" onClick={() => setFields((l) => [...l, { _k: crypto.randomUUID(), key: '', label: '', unit: '', type: 'text', scope: 'product', filterable: false }])}><Plus size={14} />Aggiungi campo</button>
          </div>
          <p className="field__hint">Definiscono le caratteristiche da compilare nei prodotti di questa categoria. «Per variante» = un valore per ogni misura (es. diametro); «Filtro» = compare tra i filtri del catalogo.</p>
          {fields.length > 0 && (
            <div className="table-wrap table-wrap--tight">
              <table className="table table--edit">
                <thead><tr><th>Etichetta{lang !== 'it' ? ` (${lang.toUpperCase()})` : ''}</th><th>Unità</th><th>Tipo</th><th>Valore</th><th>Filtro</th><th><span className="sr">Rimuovi</span></th></tr></thead>
                <tbody>
                  {fields.map((f) => (
                    <tr key={f._k}>
                      <td>{lang === 'it' ? (
                        <input className={`input input--sm${errors[`f:${f._k}`] ? ' is-invalid' : ''}`} value={f.label} maxLength={60} placeholder="es. Diametro" onChange={(e) => upd(f._k, { label: e.target.value })} aria-label="Etichetta campo" title={errors[`f:${f._k}`]} />
                      ) : (
                        <input className="input input--sm" value={f.labels?.[lang] || ''} maxLength={60} placeholder={f.label} lang={lang}
                          onChange={(e) => upd(f._k, { labels: { ...(f.labels || {}), [lang]: e.target.value } })} aria-label={`Etichetta campo (${lang.toUpperCase()})`} />
                      )}
                        {f.key && <small className="mono muted">{f.key}</small>}</td>
                      <td><input className="input input--sm" value={f.unit} maxLength={10} placeholder="mm" onChange={(e) => upd(f._k, { unit: e.target.value })} aria-label="Unità" style={{ width: 70 }} /></td>
                      <td><select className="input input--sm select" value={f.type} onChange={(e) => upd(f._k, { type: e.target.value as 'text' | 'number' })} aria-label="Tipo"><option value="text">Testo</option><option value="number">Numero</option></select></td>
                      <td><select className="input input--sm select" value={f.scope} onChange={(e) => upd(f._k, { scope: e.target.value as 'product' | 'variant' })} aria-label="Ambito"><option value="product">Per prodotto</option><option value="variant">Per variante</option></select></td>
                      <td><Switch checked={f.filterable} onChange={(v) => upd(f._k, { filterable: v })} /></td>
                      <td><button type="button" className="icon-btn icon-btn--sm icon-btn--danger" onClick={() => setFields((l) => l.filter((x) => x._k !== f._k))} aria-label="Rimuovi campo"><Trash2 size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
