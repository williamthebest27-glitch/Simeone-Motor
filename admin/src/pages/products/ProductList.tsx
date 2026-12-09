import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Package, Pencil, Eye, Archive, Trash2, Send, FileEdit, ArrowUpDown, ArrowUp, ArrowDown, X, SlidersHorizontal } from 'lucide-react';
import { sb, imageUrl } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { AVAILABILITY, BADGE, formatDate, formatPrice, likeTerm, timeAgo } from '../../lib/format';
import type { Availability, Category, ProductOverview, ProductStatus, SpecField } from '../../lib/types';
import { AvailabilityBadge, EmptyState, ErrorState, Field, Menu, PageHeader, Pagination, ProductBadge, Spinner, StatusBadge, Thumb, useDebounced } from '../../ui/kit';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { deleteProducts } from './productOps';
import { catalogoCambiato, SUL_SITO } from '../../lib/sito';
import { fieldLabel, t, tp, tx, uiLocale } from '../../lib/i18n';

const PAGE_SIZE = 25;
type SortKey = 'updated_at' | 'created_at' | 'name' | 'display_price';

/* Valori dei menu dei filtri, con il numero di prodotti (admin_filtri_prodotti). */
type Opt = { v: string; n: number; label?: string };
type FilterOpts = { brands: Opt[]; suppliers: Opt[]; makes: Opt[]; models: Opt[]; attrs: Record<string, Opt[]> };
const NO_OPTS: FilterOpts = { brands: [], suppliers: [], makes: [], models: [], attrs: {} };
/** già letti, per categoria e marca di veicolo: tornando su una scelta non si riaspetta */
const optsCache = new Map<string, FilterOpts>();
/* Ultimo risultato per ogni combinazione di filtri, solo in memoria (questa
   sessione del pannello): tornando all'elenco da una scheda prodotto, o a
   filtri già visti, le righe compaiono subito e si aggiornano in sottofondo. */
const listaCache = new Map<string, { rows: ProductOverview[]; total: number }>();
const LISTA_MAX = 40;
let countsCache: Record<string, number> = {};
let categoriesCache: Category[] = [];

/** "1'500", "1500,50" → "1500.50"; altro → '' */
const priceNum = (s: string) => { const x = s.replace(/[’'\s]/g, '').replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(x) ? x : ''; };
const natural = (a: Opt, b: Opt) => a.v.localeCompare(b.v, undefined, { numeric: true, sensitivity: 'base' });
/** l'opzione scelta resta nel menu anche se, con gli altri filtri, non ha prodotti */
const withCurrent = (list: Opt[], cur: string) => (!cur || list.some((o) => o.v === cur) ? list : [...list, { v: cur, n: 0 }]);

export function ProductList() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const q = params.get('q') || '';
  const status = (params.get('stato') || '') as ProductStatus | '';
  const category = params.get('categoria') || '';
  const availability = (params.get('disponibilita') || '') as Availability | '';
  const sort = (params.get('ordina') || 'updated_at') as SortKey;
  const dir = params.get('dir') === 'asc' ? 'asc' : sort === 'name' ? (params.get('dir') === 'desc' ? 'desc' : 'asc') : (params.get('dir') || 'desc');
  const page = Math.max(1, Number(params.get('pagina')) || 1);
  const brand = params.get('marca') || '';
  const supplier = params.get('fornitore') || '';
  const badge = params.get('etichetta') || '';          // new | sale | clearance | nessuna
  const priceVis = params.get('prezzo') || '';          // visibile | richiesta
  const photo = params.get('foto') || '';               // si | no
  const priceFrom = priceNum(params.get('da') || '');
  const priceTo = priceNum(params.get('a') || '');
  const currency = params.get('valuta') || '';          // CHF | EUR
  const make = params.get('veicolo') || '';             // make_slug
  const model = params.get('modello') || '';            // model_slug
  // campi tecnici della categoria: c_diametro=20, c_foratura=5x112…
  const attrsJson = JSON.stringify([...params.entries()].filter(([k, v]) => k.startsWith('c_') && v).sort(([a], [b]) => a.localeCompare(b)));
  const attrs = useMemo(() => Object.fromEntries((JSON.parse(attrsJson) as [string, string][]).map(([k, v]) => [k.slice(2), v])) as Record<string, string>, [attrsJson]);

  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [pFrom, setPFrom] = useState(priceFrom);
  const [pTo, setPTo] = useState(priceTo);
  const dFrom = useDebounced(pFrom, 500);
  const dTo = useDebounced(pTo, 500);
  const [opts, setOpts] = useState<FilterOpts>(NO_OPTS);
  const advCount = [availability, supplier, badge, priceVis, photo, priceFrom || priceTo || currency, make].filter(Boolean).length + Object.keys(attrs).length;
  // aperto se ci sono filtri attivi; sul telefono chiuso (i filtri attivi si vedono come etichette)
  const [showAdv, setShowAdv] = useState(() => advCount > 0 && !window.matchMedia('(max-width: 640px)').matches);
  const cacheKey = params.toString();
  const [rows, setRows] = useState<ProductOverview[] | null>(() => listaCache.get(cacheKey)?.rows ?? null);
  const [total, setTotal] = useState(() => listaCache.get(cacheKey)?.total ?? 0);
  const [counts, setCounts] = useState<Record<string, number>>(countsCache);
  const [categories, setCategories] = useState<Category[]>(categoriesCache);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = useCallback((patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    if (resetPage) next.delete('pagina');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => { if (dq !== q) set({ q: dq || null }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  // prezzo da/a: applicato mezzo secondo dopo l'ultima cifra
  useEffect(() => {
    const f = priceNum(dFrom), to = priceNum(dTo);
    if (f !== priceFrom || to !== priceTo) set({ da: f || null, a: to || null });
  }, [dFrom, dTo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPFrom(priceFrom); setPTo(priceTo); }, [priceFrom, priceTo]);

  useEffect(() => {
    sb().from('categories').select('id, name, parent_id, sort_order, spec_fields').order('sort_order').then(({ data }) => {
      if (!data) return;
      categoriesCache = data as Category[];
      setCategories(categoriesCache);
    });
  }, []);

  // valori dei menu (marche, fornitori, veicoli, misure) per la categoria scelta
  useEffect(() => {
    const key = `${category}|${make}`;
    const hit = optsCache.get(key);
    if (hit) { setOpts(hit); return; }
    let alive = true;
    void sb().rpc('admin_filtri_prodotti', { p_category: category || null, p_make: make || null }).then(({ data, error: err }) => {
      if (!alive) return;
      if (err || !data) { setOpts(NO_OPTS); return; }
      const o = { ...NO_OPTS, ...(data as FilterOpts) };
      optsCache.set(key, o);
      setOpts(o);
    });
    return () => { alive = false; };
  }, [category, make]);

  const lastLoad = useRef(0);
  // sottocategorie della categoria scelta: senza filtro l'elenco non aspetta le categorie
  const childKey = useMemo(() => (category ? categories.filter((c) => c.parent_id === category).map((c) => c.id).join(',') : ''), [category, categories]);
  const load = useCallback(async () => {
    const me = ++lastLoad.current;
    setError(null);
    const hit = listaCache.get(cacheKey);
    if (hit) { setRows(hit.rows); setTotal(hit.total); }
    const hasAttrs = Object.keys(attrs).length > 0;
    // veicolo e misure delle varianti: li filtra il database (admin_prodotti);
    // il resto si aggiunge sopra, come per la vista
    let query = make || hasAttrs
      ? sb().rpc('admin_prodotti', {
          p_make: make || null,
          p_model: make && model ? model : null,
          p_attrs: hasAttrs ? Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, [v]])) : null
        }, { count: 'exact' })
      : sb().from('product_overview').select('*', { count: 'exact' });
    if (q) query = query.ilike('search_text', likeTerm(q));
    if (status) query = query.eq('status', status);
    if (category) {
      const children = childKey ? childKey.split(',') : [];
      query = children.length ? query.in('category_id', [category, ...children]) : query.eq('category_id', category);
    }
    if (availability) query = query.eq('availability', availability);
    if (brand) query = query.eq('brand', brand);
    if (supplier) query = query.eq('supplier', supplier);
    if (badge) query = badge === 'nessuna' ? query.is('badge', null) : query.eq('badge', badge);
    if (priceVis) query = query.eq('price_visible', priceVis === 'visibile');
    if (photo) query = photo === 'si' ? query.not('image_path', 'is', null) : query.is('image_path', null);
    if (currency) query = query.eq('currency', currency);
    if (priceFrom) query = query.gte('display_price', priceFrom);
    if (priceTo) query = query.lte('display_price', priceTo);
    query = query.order(sort, { ascending: dir === 'asc', nullsFirst: false }).order('id');
    const from = (page - 1) * PAGE_SIZE;
    const { data, count, error: err } = await query.range(from, from + PAGE_SIZE - 1);
    if (me !== lastLoad.current) return; // nel frattempo è partita una ricerca più nuova
    if (err) { setError(errorMessage(err)); return; }
    const nuove = (data || []) as ProductOverview[];
    setRows(nuove);
    setTotal(count || 0);
    listaCache.delete(cacheKey);
    listaCache.set(cacheKey, { rows: nuove, total: count || 0 });
    if (listaCache.size > LISTA_MAX) listaCache.delete(listaCache.keys().next().value as string);

    const c = await Promise.all((['draft', 'published', 'archived'] as const).map((s) =>
      sb().from('products').select('id', { count: 'exact', head: true }).eq('status', s)));
    if (me !== lastLoad.current) return;
    countsCache = { draft: c[0].count || 0, published: c[1].count || 0, archived: c[2].count || 0, all: (c[0].count || 0) + (c[1].count || 0) + (c[2].count || 0) };
    setCounts(countsCache);
  }, [cacheKey, q, status, category, availability, brand, supplier, badge, priceVis, photo, currency, priceFrom, priceTo, make, model, attrs, sort, dir, page, childKey]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setSelected(new Set()); }, [q, status, category, availability, brand, supplier, badge, priceVis, photo, currency, priceFrom, priceTo, make, model, attrsJson, page]);

  const allOnPage = useMemo(() => (rows || []).map((r) => r.id), [rows]);
  const allSelected = allOnPage.length > 0 && allOnPage.every((id) => selected.has(id));

  function toggleSort(key: SortKey) {
    if (sort === key) set({ dir: dir === 'asc' ? 'desc' : 'asc' }, false);
    else set({ ordina: key, dir: key === 'name' ? 'asc' : 'desc' }, false);
  }
  const sortIcon = (key: SortKey) => sort !== key ? <ArrowUpDown size={13} /> : dir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />;

  async function setStatus(ids: string[], s: ProductStatus) {
    setBusy(true);
    const { error: err } = await sb().from('products').update({ status: s }).in('id', ids);
    setBusy(false);
    if (err) return toast.error(err);
    const n = ids.length;
    toast.success(s === 'published' ? tp(n, 'Prodotto pubblicato', '{n} prodotti pubblicati')
      : s === 'draft' ? tp(n, 'Prodotto messo in bozza', '{n} prodotti messi in bozza')
      : tp(n, 'Prodotto archiviato', '{n} prodotti archiviati'),
      s === 'published' ? t(SUL_SITO) : s === 'archived' ? t('Non sarà più visibile sul sito dal prossimo aggiornamento.') : undefined);
    catalogoCambiato();
    setSelected(new Set());
    listaCache.clear(); // le altre combinazioni di filtri non sono più giuste
    void load();
  }

  async function remove(ids: string[], label: string) {
    const ok = await confirm({
      title: tp(ids.length, 'Eliminare il prodotto?', 'Eliminare {n} prodotti?'),
      text: tx("Stai per eliminare definitivamente <b>{nome}</b>, con varianti e immagini. L'operazione non si può annullare. Le richieste già ricevute conservano nome e codice del prodotto.<br/><br/>Se vuoi solo toglierlo dal sito, usa <b>Archivia</b>.", { nome: label }),
      confirmLabel: t('Elimina definitivamente'),
      danger: true
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteProducts(ids);
      optsCache.clear(); // i conteggi dei menu dei filtri cambiano
      listaCache.clear();
      toast.success(tp(ids.length, 'Prodotto eliminato', '{n} prodotti eliminati'));
      catalogoCambiato();
      setSelected(new Set());
      void load();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  const filtersActive = !!(q || category || brand || advCount);

  /** toglie ricerca e filtri; lo stato (scheda) e l'ordinamento restano, se richiesto */
  function clearAll(keepStatus = true) {
    setSearch(''); setPFrom(''); setPTo('');
    const next = new URLSearchParams();
    for (const k of keepStatus ? ['stato', 'ordina', 'dir'] : ['ordina', 'dir']) { const v = params.get(k); if (v) next.set(k, v); }
    setParams(next, { replace: true });
  }
  const noAttrs = Object.fromEntries(Object.keys(attrs).map((k) => [`c_${k}`, null]));

  const fmtN = (n: number) => n.toLocaleString(uiLocale());
  const optLabel = (o: Opt) => (o.n > 0 ? `${o.label || o.v} (${fmtN(o.n)})` : o.label || o.v);
  const catById = (id: string) => categories.find((c) => c.id === id);
  // campi tecnici della categoria scelta che hanno almeno due valori: prima quelli usati come filtro sul sito
  const attrFields: SpecField[] = (catById(category)?.spec_fields || [])
    .filter((f) => (opts.attrs[f.key]?.length || 0) > 1 || attrs[f.key])
    .sort((a, b) => Number(b.filterable) - Number(a.filterable));
  const makeLabel = opts.makes.find((m) => m.v === make)?.label || make;
  const modelLabel = opts.models.find((m) => m.v === model)?.label || model;
  const money = (v: string) => Number(v).toLocaleString(uiLocale(), { maximumFractionDigits: 2 });

  // filtri attivi come etichette da togliere una per una
  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (category) chips.push({ key: 'cat', label: `${t('Categoria')}: ${catById(category)?.name || '…'}`, clear: () => set({ categoria: null, ...noAttrs }) });
  if (brand) chips.push({ key: 'brand', label: `${t('Marca')}: ${brand}`, clear: () => set({ marca: null }) });
  if (availability) chips.push({ key: 'disp', label: `${t('Disponibilità')}: ${AVAILABILITY[availability]}`, clear: () => set({ disponibilita: null }) });
  if (supplier) chips.push({ key: 'forn', label: `${t('Fornitore')}: ${supplier}`, clear: () => set({ fornitore: null }) });
  if (badge) chips.push({ key: 'badge', label: `${t('Etichetta nel catalogo')}: ${badge === 'nessuna' ? t('Nessuna') : BADGE[badge as keyof typeof BADGE] || badge}`, clear: () => set({ etichetta: null }) });
  if (priceVis) chips.push({ key: 'pvis', label: `${t('Prezzo sul sito')}: ${priceVis === 'visibile' ? t('Visibile') : t('Su richiesta')}`, clear: () => set({ prezzo: null }) });
  if (photo) chips.push({ key: 'foto', label: photo === 'si' ? t('Con foto') : t('Senza foto'), clear: () => set({ foto: null }) });
  if (priceFrom || priceTo || currency) {
    const range = priceFrom && priceTo ? `${money(priceFrom)}–${money(priceTo)}` : priceFrom ? `≥ ${money(priceFrom)}` : priceTo ? `≤ ${money(priceTo)}` : '';
    chips.push({ key: 'price', label: `${t('Prezzo')}: ${[range, currency].filter(Boolean).join(' ')}`, clear: () => { setPFrom(''); setPTo(''); set({ da: null, a: null, valuta: null }); } });
  }
  if (make) chips.push({ key: 'veic', label: `${t('Veicolo')}: ${makeLabel}${model ? ` ${modelLabel}` : ''}`, clear: () => set({ veicolo: null, modello: null }) });
  for (const [k, v] of Object.entries(attrs)) {
    const f = catById(category)?.spec_fields.find((x) => x.key === k);
    chips.push({ key: `c_${k}`, label: `${f ? fieldLabel(f) : k}: ${v}${!f?.unit ? '' : f.unit === '"' ? '"' : ` ${f.unit}`}`, clear: () => set({ [`c_${k}`]: null }) });
  }

  const tabs: { key: ProductStatus | ''; label: string }[] = [
    { key: '', label: t('Tutti') }, { key: 'published', label: t('Pubblicati') }, { key: 'draft', label: t('Bozze') }, { key: 'archived', label: t('Archiviati') }
  ];

  return (
    <>
      <PageHeader
        title={t('Prodotti')}
        subtitle={t('Gestisci il catalogo: le modifiche compaiono sul sito con il prossimo aggiornamento (stanotte, o subito dalla Dashboard).')}
        actions={<Link to="/prodotti/nuovo" className="btn btn--primary"><Plus size={16} />{t('Nuovo prodotto')}</Link>}
      />

      <div className="tabs" role="tablist" aria-label={t('Stato')}>
        {tabs.map((tab) => (
          <button key={tab.key} role="tab" aria-selected={status === tab.key} className={`tab${status === tab.key ? ' is-active' : ''}`} onClick={() => set({ stato: tab.key || null })}>
            {tab.label}<span className="tab__count">{counts[tab.key || 'all'] ?? '·'}</span>
          </button>
        ))}
      </div>

      <div className="toolbar toolbar--prod">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" placeholder={t('Cerca per nome, marca o codice (anche delle varianti)…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Cerca prodotti')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
        <select className="input select" value={category} onChange={(e) => set({ categoria: e.target.value || null, ...noAttrs })} aria-label={t('Filtra per categoria')}>
          <option value="">{t('Tutte le categorie')}</option>
          {categories.filter((c) => !c.parent_id).map((c) => [
            <option key={c.id} value={c.id}>{c.name}</option>,
            ...categories.filter((s) => s.parent_id === c.id).map((s) => <option key={s.id} value={s.id}>— {s.name}</option>)
          ])}
        </select>
        <select className="input select" value={brand} onChange={(e) => set({ marca: e.target.value || null })} aria-label={t('Filtra per marca')}>
          <option value="">{t('Tutte le marche')}</option>
          {withCurrent(opts.brands, brand).map((o) => <option key={o.v} value={o.v}>{optLabel(o)}</option>)}
        </select>
        <button type="button" className={`btn toolbar__more${showAdv ? ' is-on' : ''}`} aria-expanded={showAdv} aria-controls="prod-filtri" onClick={() => setShowAdv((v) => !v)}>
          <SlidersHorizontal size={15} />{t('Altri filtri')}{advCount > 0 && <span className="btn__count">{advCount}</span>}
        </button>
      </div>

      {showAdv && (
        <section id="prod-filtri" className="card filters" aria-label={t('Altri filtri')}>
          <div className="filters__grid">
            <Field label={t('Disponibilità')} htmlFor="f-disp">
              <select id="f-disp" className="input select" value={availability} onChange={(e) => set({ disponibilita: e.target.value || null })}>
                <option value="">{t('Ogni disponibilità')}</option>
                {(Object.keys(AVAILABILITY) as Availability[]).map((a) => <option key={a} value={a}>{AVAILABILITY[a]}</option>)}
              </select>
            </Field>
            <Field label={t('Fornitore (listino)')} htmlFor="f-forn">
              <select id="f-forn" className="input select" value={supplier} onChange={(e) => set({ fornitore: e.target.value || null })}>
                <option value="">{t('Tutti i fornitori')}</option>
                {withCurrent(opts.suppliers, supplier).map((o) => <option key={o.v} value={o.v}>{optLabel(o)}</option>)}
              </select>
            </Field>
            <Field label={t('Etichetta nel catalogo')} htmlFor="f-etich">
              <select id="f-etich" className="input select" value={badge} onChange={(e) => set({ etichetta: e.target.value || null })}>
                <option value="">{t('Tutte')}</option>
                {(Object.keys(BADGE) as (keyof typeof BADGE)[]).map((b) => <option key={b} value={b}>{BADGE[b]}</option>)}
                <option value="nessuna">{t('Nessuna')}</option>
              </select>
            </Field>
            <Field label={t('Prezzo sul sito')} htmlFor="f-pvis">
              <select id="f-pvis" className="input select" value={priceVis} onChange={(e) => set({ prezzo: e.target.value || null })}>
                <option value="">{t('Tutti')}</option>
                <option value="visibile">{t('Visibile')}</option>
                <option value="richiesta">{t('Su richiesta')}</option>
              </select>
            </Field>
            <Field label={t('Foto')} htmlFor="f-foto">
              <select id="f-foto" className="input select" value={photo} onChange={(e) => set({ foto: e.target.value || null })}>
                <option value="">{t('Con e senza foto')}</option>
                <option value="si">{t('Con foto')}</option>
                <option value="no">{t('Senza foto')}</option>
              </select>
            </Field>
            <Field label={t('Prezzo')} htmlFor="f-da" hint={t('Prezzo di listino; per i prodotti con varianti, il più basso.')}>
              <div className="range">
                <input id="f-da" className="input num" inputMode="decimal" placeholder={t('da')} aria-label={t('Prezzo minimo')} value={pFrom} onChange={(e) => setPFrom(e.target.value)} />
                <span aria-hidden="true">–</span>
                <input className="input num" inputMode="decimal" placeholder={t('fino a')} aria-label={t('Prezzo massimo')} value={pTo} onChange={(e) => setPTo(e.target.value)} />
                <select className="input select" value={currency} onChange={(e) => set({ valuta: e.target.value || null })} aria-label={t('Valuta')}>
                  <option value="">CHF · EUR</option>
                  <option value="CHF">CHF</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </Field>
            {(opts.makes.length > 0 || make) && <>
              <Field label={t('Veicolo: marca')} htmlFor="f-veic">
                <select id="f-veic" className="input select" value={make} onChange={(e) => set({ veicolo: e.target.value || null, modello: null })}>
                  <option value="">{t('Tutti i veicoli')}</option>
                  {withCurrent(opts.makes, make).map((o) => <option key={o.v} value={o.v}>{optLabel(o)}</option>)}
                </select>
              </Field>
              <Field label={t('Veicolo: modello')} htmlFor="f-mod">
                <select id="f-mod" className="input select" value={model} disabled={!make} onChange={(e) => set({ modello: e.target.value || null })}>
                  <option value="">{make ? t('Tutti i modelli') : t('Prima scegli la marca')}</option>
                  {withCurrent(opts.models, model).map((o) => <option key={o.v} value={o.v}>{optLabel(o)}</option>)}
                </select>
              </Field>
            </>}
          </div>
          {!category ? (
            <p className="field__hint filters__hint">{t('Scegli una categoria per filtrare anche per misure e caratteristiche (es. diametro, foratura).')}</p>
          ) : attrFields.length > 0 && <>
            <h3 className="filters__title">{t('Misure e caratteristiche')}</h3>
            <div className="filters__grid">
              {attrFields.map((f) => (
                <Field key={f.key} label={`${fieldLabel(f)}${f.unit ? ` (${f.unit})` : ''}`} htmlFor={`f-c-${f.key}`}>
                  <select id={`f-c-${f.key}`} className="input select" value={attrs[f.key] || ''} onChange={(e) => set({ [`c_${f.key}`]: e.target.value || null })}>
                    <option value="">{t('Tutti')}</option>
                    {withCurrent([...(opts.attrs[f.key] || [])].sort(natural), attrs[f.key] || '').map((o) => <option key={o.v} value={o.v}>{optLabel(o)}</option>)}
                  </select>
                </Field>
              ))}
            </div>
          </>}
        </section>
      )}

      {chips.length > 0 && (
        <div className="fchips" role="group" aria-label={t('Filtri attivi')}>
          {chips.map((c) => (
            <button key={c.key} type="button" className="fchip" onClick={c.clear} aria-label={t('Togli il filtro «{filtro}»', { filtro: c.label })}>
              <span>{c.label}</span><X size={13} aria-hidden="true" />
            </button>
          ))}
          <button type="button" className="linklike small fchips__reset" onClick={() => clearAll()}>{t('Azzera filtri')}</button>
        </div>
      )}

      {selected.size > 0 && (
        <div className="bulkbar" role="region" aria-label={t('Azioni sui prodotti selezionati')}>
          <span>{tx('<b>{n}</b> selezionati', { n: selected.size })}</span>
          <div className="bulkbar__actions">
            <button className="btn btn--sm" disabled={busy} onClick={() => setStatus([...selected], 'published')}><Send size={14} />{t('Pubblica')}</button>
            <button className="btn btn--sm" disabled={busy} onClick={() => setStatus([...selected], 'draft')}><FileEdit size={14} />{t('Metti in bozza')}</button>
            <button className="btn btn--sm" disabled={busy} onClick={() => setStatus([...selected], 'archived')}><Archive size={14} />{t('Archivia')}</button>
            <button className="btn btn--sm btn--danger-ghost" disabled={busy} onClick={() => remove([...selected], tp(selected.size, '1 prodotto', '{n} prodotti'))}><Trash2 size={14} />{t('Elimina')}</button>
            <button className="btn btn--sm btn--ghost" onClick={() => setSelected(new Set())}>{t('Annulla')}</button>
          </div>
          {busy && <Spinner size={16} />}
        </div>
      )}

      {error ? <ErrorState error={error} onRetry={load} /> : !rows ? (
        <div className="table-skel">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
      ) : !rows.length ? (
        filtersActive || status ? (
          <EmptyState icon={<Search size={22} />} title={t('Nessun prodotto trovato')} text={t('Prova a cambiare ricerca o filtri.')} action={<button className="btn" onClick={() => clearAll(false)}>{t('Mostra tutti')}</button>} />
        ) : (
          <EmptyState icon={<Package size={22} />} title={t('Il catalogo è vuoto')} text={t('Crea il primo prodotto: potrai salvarlo come bozza e pubblicarlo quando è pronto.')} action={<Link className="btn btn--primary" to="/prodotti/nuovo"><Plus size={16} />{t('Nuovo prodotto')}</Link>} />
        )
      ) : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead>
              <tr>
                <th className="col-check"><input type="checkbox" checked={allSelected} aria-label={t('Seleziona tutti')}
                  onChange={(e) => setSelected(e.target.checked ? new Set([...selected, ...allOnPage]) : new Set([...selected].filter((id) => !allOnPage.includes(id))))} /></th>
                <th><button className="th-sort" onClick={() => toggleSort('name')}>{t('Prodotto')} {sortIcon('name')}</button></th>
                <th className="hide-md">{t('Categoria')}</th>
                <th className="num"><button className="th-sort" onClick={() => toggleSort('display_price')}>{t('Prezzo')} {sortIcon('display_price')}</button></th>
                <th className="hide-sm">{t('Disponibilità')}</th>
                <th>{t('Stato')}</th>
                <th className="hide-lg"><button className="th-sort" onClick={() => toggleSort('created_at')}>{t('Creato')} {sortIcon('created_at')}</button></th>
                <th className="hide-md"><button className="th-sort" onClick={() => toggleSort('updated_at')}>{t('Modificato')} {sortIcon('updated_at')}</button></th>
                <th className="col-actions"><span className="sr">{t('Azioni')}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={selected.has(p.id) ? 'is-selected' : ''} onClick={() => nav(`/prodotti/${p.id}`)}>
                  <td className="col-check" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={selected.has(p.id)} aria-label={t('Seleziona {nome}', { nome: p.name })}
                      onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(p.id); else s.delete(p.id); setSelected(s); }} />
                  </td>
                  <td className="col-main">
                    <div className="cell-prod">
                      <Thumb src={imageUrl('product-images', p.image_path)} alt="" />
                      <div>
                        <Link to={`/prodotti/${p.id}`} className="cell-prod__name" onClick={(e) => e.stopPropagation()}>{p.name}</Link>
                        {p.brand && <small className="cell-prod__brand">{p.brand}</small>}
                        <small className="mono">{p.sku || t('senza codice')}{p.variant_count ? ` · ${tp(p.variant_count, '{n} variante', '{n} varianti')}` : ''} {p.badge && <ProductBadge badge={p.badge} />}</small>
                      </div>
                    </div>
                  </td>
                  <td className="hide-md">{p.category_name}</td>
                  <td className="num col-inline">
                    {p.display_price == null ? <span className="muted">—</span> : <>
                      {p.price_min != null && p.price_min !== p.price_max && <small className="muted">{t('da')} </small>}
                      {formatPrice(p.display_price, p.currency)}
                      {!p.price_visible && <small className="muted block">{t('nascosto')}</small>}
                    </>}
                  </td>
                  <td className="hide-sm card-show col-inline"><AvailabilityBadge value={p.availability} /></td>
                  <td className="col-inline"><StatusBadge status={p.status} /></td>
                  <td className="hide-lg muted">{formatDate(p.created_at)}</td>
                  <td className="hide-md muted" title={formatDate(p.updated_at)}>{timeAgo(p.updated_at)}</td>
                  <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                    <Menu items={[
                      { label: t('Modifica'), icon: <Pencil size={15} />, onClick: () => nav(`/prodotti/${p.id}`) },
                      ...(p.status === 'published' ? [{ label: t('Vedi sul sito'), icon: <Eye size={15} />, href: `/prodotti/${p.slug}`, external: true }] : []),
                      'sep' as const,
                      ...(p.status !== 'published' ? [{ label: t('Pubblica'), icon: <Send size={15} />, onClick: () => void setStatus([p.id], 'published') }] : []),
                      ...(p.status !== 'draft' ? [{ label: t('Metti in bozza'), icon: <FileEdit size={15} />, onClick: () => void setStatus([p.id], 'draft') }] : []),
                      ...(p.status !== 'archived' ? [{ label: t('Archivia'), icon: <Archive size={15} />, onClick: () => void setStatus([p.id], 'archived') }] : []),
                      'sep' as const,
                      { label: t('Elimina'), icon: <Trash2 size={15} />, danger: true, onClick: () => void remove([p.id], p.name) }
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(n) => set({ pagina: String(n) }, false)} />
        </div>
      )}
    </>
  );
}
