import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Package, Pencil, Eye, Archive, Trash2, Send, FileEdit, ArrowUpDown, ArrowUp, ArrowDown, X } from 'lucide-react';
import { sb, imageUrl } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { AVAILABILITY, formatDate, formatPrice, likeTerm, timeAgo } from '../../lib/format';
import type { Availability, Category, ProductOverview, ProductStatus } from '../../lib/types';
import { AvailabilityBadge, EmptyState, ErrorState, Menu, PageHeader, Pagination, ProductBadge, Spinner, StatusBadge, Thumb, useDebounced } from '../../ui/kit';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { deleteProducts } from './productOps';
import { catalogoCambiato, SUL_SITO } from '../../lib/sito';
import { t, tp, tx } from '../../lib/i18n';

const PAGE_SIZE = 25;
type SortKey = 'updated_at' | 'created_at' | 'name' | 'display_price';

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

  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [rows, setRows] = useState<ProductOverview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<Category[]>([]);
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

  useEffect(() => {
    sb().from('categories').select('id, name, parent_id, sort_order').order('sort_order').then(({ data }) => setCategories((data || []) as Category[]));
  }, []);

  const load = useCallback(async () => {
    setError(null);
    let query = sb().from('product_overview').select('*', { count: 'exact' });
    if (q) query = query.ilike('search_text', likeTerm(q));
    if (status) query = query.eq('status', status);
    if (category) {
      const children = categories.filter((c) => c.parent_id === category).map((c) => c.id);
      query = children.length ? query.in('category_id', [category, ...children]) : query.eq('category_id', category);
    }
    if (availability) query = query.eq('availability', availability);
    query = query.order(sort, { ascending: dir === 'asc', nullsFirst: false }).order('id');
    const from = (page - 1) * PAGE_SIZE;
    const { data, count, error: err } = await query.range(from, from + PAGE_SIZE - 1);
    if (err) { setError(errorMessage(err)); return; }
    setRows((data || []) as ProductOverview[]);
    setTotal(count || 0);

    const c = await Promise.all((['draft', 'published', 'archived'] as const).map((s) =>
      sb().from('products').select('id', { count: 'exact', head: true }).eq('status', s)));
    setCounts({ draft: c[0].count || 0, published: c[1].count || 0, archived: c[2].count || 0, all: (c[0].count || 0) + (c[1].count || 0) + (c[2].count || 0) });
  }, [q, status, category, availability, sort, dir, page, categories]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setSelected(new Set()); }, [q, status, category, availability, page]);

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

  const filtersActive = !!(q || category || availability);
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

      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" placeholder={t('Cerca per nome, marca o codice (anche delle varianti)…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Cerca prodotti')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
        <select className="input select" value={category} onChange={(e) => set({ categoria: e.target.value || null })} aria-label={t('Filtra per categoria')}>
          <option value="">{t('Tutte le categorie')}</option>
          {categories.filter((c) => !c.parent_id).map((c) => [
            <option key={c.id} value={c.id}>{c.name}</option>,
            ...categories.filter((s) => s.parent_id === c.id).map((s) => <option key={s.id} value={s.id}>— {s.name}</option>)
          ])}
        </select>
        <select className="input select" value={availability} onChange={(e) => set({ disponibilita: e.target.value || null })} aria-label={t('Filtra per disponibilità')}>
          <option value="">{t('Ogni disponibilità')}</option>
          {(Object.keys(AVAILABILITY) as Availability[]).map((a) => <option key={a} value={a}>{AVAILABILITY[a]}</option>)}
        </select>
        {filtersActive && <button className="btn btn--ghost" onClick={() => { setSearch(''); set({ q: null, categoria: null, disponibilita: null }); }}>{t('Azzera filtri')}</button>}
      </div>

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
          <EmptyState icon={<Search size={22} />} title={t('Nessun prodotto trovato')} text={t('Prova a cambiare ricerca o filtri.')} action={<button className="btn" onClick={() => { setSearch(''); set({ q: null, categoria: null, disponibilita: null, stato: null }); }}>{t('Mostra tutti')}</button>} />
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
