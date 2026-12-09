import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Inbox, X, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { formatDateTime, likeTerm, REQUEST_STATUS, REQUEST_STATUS_ORDER, timeAgo } from '../../lib/format';
import type { RequestOverview, RequestStatus } from '../../lib/types';
import { EmptyState, ErrorState, PageHeader, Pagination, RequestBadge, useDebounced } from '../../ui/kit';
import { t } from '../../lib/i18n';

const PAGE_SIZE = 25;
type Tab = RequestStatus | '' | 'aperte';
type SortKey = 'created_at' | 'number' | 'customer_name' | 'updated_at';

export function RequestList() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const tab = (params.get('stato') || '') as Tab;
  const q = params.get('q') || '';
  const sort = (params.get('ordina') || 'created_at') as SortKey;
  const dir = params.get('dir') || (sort === 'customer_name' ? 'asc' : 'desc');
  const page = Math.max(1, Number(params.get('pagina')) || 1);

  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [rows, setRows] = useState<RequestOverview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  const set = useCallback((patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    if (resetPage) next.delete('pagina');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => { if (dq !== q) set({ q: dq || null }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setError(null);
    let query = sb().from('request_overview').select('*', { count: 'exact' });
    if (tab === 'aperte') query = query.in('status', ['in_progress', 'quote_sent', 'awaiting_reply']);
    else if (tab) query = query.eq('status', tab);
    if (q) query = query.ilike('search_text', likeTerm(q));
    query = query.order(sort, { ascending: dir === 'asc' }).order('id');
    const from = (page - 1) * PAGE_SIZE;
    const { data, count, error: err } = await query.range(from, from + PAGE_SIZE - 1);
    if (err) { setError(errorMessage(err)); return; }
    setRows((data || []) as RequestOverview[]);
    setTotal(count || 0);
    const res = await Promise.all(REQUEST_STATUS_ORDER.map((s) => sb().from('requests').select('id', { count: 'exact', head: true }).eq('status', s)));
    const c: Record<string, number> = {};
    REQUEST_STATUS_ORDER.forEach((s, i) => { c[s] = res[i].count || 0; });
    c.all = Object.values(c).reduce((a, b) => a + b, 0);
    c.aperte = c.in_progress + c.quote_sent + c.awaiting_reply;
    setCounts(c);
  }, [tab, q, sort, dir, page]);

  useEffect(() => { void load(); }, [load]);

  function toggleSort(key: SortKey) {
    if (sort === key) set({ dir: dir === 'asc' ? 'desc' : 'asc' }, false);
    else set({ ordina: key, dir: key === 'customer_name' ? 'asc' : 'desc' }, false);
  }
  const icon = (key: SortKey) => sort !== key ? <ArrowUpDown size={13} /> : dir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />;

  const tabs: { key: Tab; label: string }[] = [
    { key: '', label: t('Tutte') },
    { key: 'new', label: t('Nuove') },
    { key: 'aperte', label: t('Aperte') },
    ...REQUEST_STATUS_ORDER.filter((s) => s !== 'new').map((s) => ({ key: s as Tab, label: REQUEST_STATUS[s] }))
  ];

  return (
    <>
      <PageHeader title={t('Richieste d\'acquisto')} subtitle={t('Le richieste inviate dai clienti dal catalogo. Nessun pagamento avviene online.')} />

      <div className="tabs tabs--scroll" role="tablist" aria-label={t('Stato')}>
        {tabs.map((tb) => (
          <button key={tb.key} role="tab" aria-selected={tab === tb.key} className={`tab${tab === tb.key ? ' is-active' : ''}`} onClick={() => set({ stato: tb.key || null })}>
            {tb.label}<span className={`tab__count${tb.key === 'new' && counts.new ? ' tab__count--hot' : ''}`}>{counts[tb.key || 'all'] ?? '·'}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" placeholder={t('Cerca per numero, cliente, email, telefono o prodotto…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Cerca richieste')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : !rows ? (
        <div className="table-skel">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
      ) : !rows.length ? (
        q || tab ? <EmptyState icon={<Search size={22} />} title={t('Nessuna richiesta trovata')} text={t('Prova con un altro stato o un\'altra ricerca.')} action={<button className="btn" onClick={() => { setSearch(''); set({ q: null, stato: null }); }}>{t('Mostra tutte')}</button>} />
          : <EmptyState icon={<Inbox size={22} />} title={t('Ancora nessuna richiesta')} text={t('Quando un cliente invia una richiesta dal catalogo, la trovi qui e ricevi un avviso.')} />
      ) : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead>
              <tr>
                <th><button className="th-sort" onClick={() => toggleSort('number')}>{t('Numero')} {icon('number')}</button></th>
                <th><button className="th-sort" onClick={() => toggleSort('customer_name')}>{t('Cliente')} {icon('customer_name')}</button></th>
                <th className="hide-md">{t('Telefono')}</th>
                <th className="hide-sm">{t('Prodotti richiesti')}</th>
                <th className="num hide-sm">{t('Quantità')}</th>
                <th><button className="th-sort" onClick={() => toggleSort('created_at')}>{t('Ricevuta')} {icon('created_at')}</button></th>
                <th>{t('Stato')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.status === 'new' ? 'is-new' : ''} onClick={() => nav(`/richieste/${r.id}`)}>
                  <td className="col-main"><Link to={`/richieste/${r.id}`} className="mono strong" onClick={(e) => e.stopPropagation()}>{r.number}</Link></td>
                  <td><b className="block">{r.customer_name}</b><small className="muted">{r.email}</small></td>
                  <td className="hide-md">{r.phone || <span className="muted">—</span>}</td>
                  <td className="hide-sm card-show"><span className="truncate-2" title={r.items_summary}>{r.items_summary || '—'}</span></td>
                  <td className="num hide-sm">{r.total_quantity}</td>
                  <td className="col-inline" title={formatDateTime(r.created_at)}><span className="block">{timeAgo(r.created_at)}</span><small className="muted">{formatDateTime(r.created_at)}</small></td>
                  <td className="col-side"><RequestBadge status={r.status} /></td>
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
