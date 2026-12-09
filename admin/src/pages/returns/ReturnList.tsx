import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { HandCoins, PackageX, Plus, RotateCcw, Search, ShieldCheck, Wallet, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { likeTerm } from '../../lib/format';
import { formatByCurrency, formatDay, formatMoney, todayIso } from '../../lib/fatture';
import {
  OPEN_STATUSES, RETURN_KIND, RETURN_REASON, RETURN_RESOLUTION,
  type ReturnItemOverview, type ReturnKind, type ReturnOverview, type ReturnStats
} from '../../lib/resi';
import { L, t, tp } from '../../lib/i18n';
import { EmptyState, ErrorState, PageHeader, Pagination, useDebounced } from '../../ui/kit';
import { ReturnBadge, StatTile } from '../../ui/gestionale';

const PAGE_SIZE = 25;
type Tab = 'aperte' | 'storico' | 'tutte' | 'difettosi';
const TABS: { key: Tab; label: string }[] = [
  { key: 'aperte', label: L('In corso') },
  { key: 'storico', label: L('Storico resi') },
  { key: 'tutte', label: L('Tutte') },
  { key: 'difettosi', label: L('Prodotti difettosi') }
];

export function ReturnList() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const tab = (params.get('vista') || 'aperte') as Tab;
  const kind = (params.get('tipo') || '') as ReturnKind | '';
  const q = params.get('q') || '';
  const page = Math.max(1, Number(params.get('pagina')) || 1);
  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [rows, setRows] = useState<ReturnOverview[] | null>(null);
  const [items, setItems] = useState<ReturnItemOverview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [stats, setStats] = useState<ReturnStats | null>(null);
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
    const countOf = (statuses: string[] | null) => {
      let x = sb().from('returns').select('id', { count: 'exact', head: true });
      if (statuses) x = x.in('status', statuses);
      if (kind) x = x.eq('kind', kind);
      return x;
    };
    const [st, cOpen, cDone, cAll] = await Promise.all([
      sb().rpc('return_stats'),
      countOf(OPEN_STATUSES),
      countOf(['chiusa', 'rifiutata']),
      countOf(null)
    ]);
    let err = st.error || cOpen.error || cDone.error || cAll.error;
    if (!err && tab === 'difettosi') {
      // prodotti con un difetto: pratiche per «difettoso» e garanzie
      let x = sb().from('return_item_overview').select('*').or('reason.eq.difettoso,kind.eq.garanzia');
      if (kind) x = x.eq('kind', kind);
      const r = await x.order('opened_on', { ascending: false }).limit(3000);
      err = r.error;
      if (!err) setItems((r.data || []) as ReturnItemOverview[]);
    } else if (!err) {
      let x = sb().from('return_overview').select('*', { count: 'exact' });
      if (tab === 'aperte') x = x.in('status', OPEN_STATUSES);
      if (tab === 'storico') x = x.in('status', ['chiusa', 'rifiutata']);
      if (kind) x = x.eq('kind', kind);
      if (q) x = x.ilike('search_text', likeTerm(q));
      x = tab === 'storico'
        ? x.order('closed_at', { ascending: false, nullsFirst: false })
        : x.order('opened_on', { ascending: false }).order('seq', { ascending: false });
      const from = (page - 1) * PAGE_SIZE;
      const r = await x.range(from, from + PAGE_SIZE - 1);
      err = r.error;
      if (!err) { setRows((r.data || []) as ReturnOverview[]); setTotal(r.count || 0); }
    }
    if (err) { setError(errorMessage(err)); return; }
    setStats(st.data as ReturnStats);
    setCounts({ aperte: cOpen.count || 0, storico: cDone.count || 0, tutte: cAll.count || 0 });
  }, [tab, kind, q, page]);

  useEffect(() => { void load(); }, [load]);

  // prodotti difettosi raggruppati per codice (o descrizione)
  const groups = useMemo(() => {
    if (!items) return null;
    const term = q.trim().toLowerCase();
    const map = new Map<string, { description: string; code: string; pieces: number; cases: Map<string, ReturnItemOverview>; defects: string[]; last: string }>();
    for (const it of items) {
      if (term && !`${it.description} ${it.code} ${it.defect} ${it.client_name} ${it.number}`.toLowerCase().includes(term)) continue;
      const key = (it.code.trim() || it.description.trim()).toLowerCase();
      let g = map.get(key);
      if (!g) { g = { description: it.description, code: it.code, pieces: 0, cases: new Map(), defects: [], last: it.opened_on }; map.set(key, g); }
      g.pieces += it.quantity;
      g.cases.set(it.return_id, it);
      if (it.defect && !g.defects.includes(it.defect)) g.defects.push(it.defect);
      if (it.opened_on > g.last) g.last = it.opened_on;
    }
    return [...map.values()].sort((a, b) => b.cases.size - a.cases.size || b.pieces - a.pieces || b.last.localeCompare(a.last));
  }, [items, q]);

  const filtered = !!(q || kind);
  const year = todayIso().slice(0, 4);

  return (
    <>
      <PageHeader title={t('Resi e garanzie')} subtitle={t('Richieste di reso, prodotti difettosi, sostituzioni e rimborsi ai clienti.')}
        actions={<Link className="btn btn--primary" to="/resi/nuovo"><Plus size={16} />{t('Nuova richiesta')}</Link>} />

      {stats && (
        <section className="kpis" aria-label={t('Riepilogo resi')}>
          <StatTile icon={<RotateCcw size={18} />} label={t('Pratiche in corso')} value={stats.open} hint={stats.new ? tp(stats.new, '1 nuova da esaminare', '{n} nuove da esaminare') : t('Nessuna nuova')} accent={stats.new > 0} />
          <StatTile icon={<ShieldCheck size={18} />} label={t('Garanzie in corso')} value={stats.warranty_open} />
          <StatTile icon={<HandCoins size={18} />} label={t('Rimborsi da pagare')} value={stats.refunds_pending} />
          <StatTile icon={<Wallet size={18} />} label={t('Rimborsato nel {anno}', { anno: year })} value={formatByCurrency(stats.refunded_year, '0.00')} hint={tp(stats.closed_year, '1 pratica conclusa', '{n} pratiche concluse')} />
        </section>
      )}

      <div className="tabs tabs--scroll" role="tablist" aria-label={t('Vista')}>
        {TABS.map((tb) => (
          <button key={tb.key} role="tab" aria-selected={tab === tb.key} className={`tab${tab === tb.key ? ' is-active' : ''}`} onClick={() => set({ vista: tb.key === 'aperte' ? null : tb.key })}>
            {tb.key === 'difettosi' && <PackageX size={15} />}{t(tb.label)}
            {tb.key !== 'difettosi' && <span className={`tab__count${tb.key === 'aperte' && stats?.new ? ' tab__count--hot' : ''}`}>{counts[tb.key] ?? '·'}</span>}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'difettosi' ? t('Cerca per prodotto, codice, difetto o cliente…') : t('Cerca per numero, cliente, fattura, prodotto o note…')} aria-label={t('Cerca resi')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
        <select className="input select" value={kind} onChange={(e) => set({ tipo: e.target.value || null })} aria-label={t('Tipo')}>
          <option value="">{t('Resi e garanzie')}</option>
          <option value="reso">{t('Solo resi')}</option>
          <option value="garanzia">{t('Solo garanzie')}</option>
        </select>
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : tab === 'difettosi' ? (
        !groups ? <div className="table-skel">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
          : !groups.length ? <EmptyState icon={<PackageX size={22} />} title={filtered ? t('Nessun prodotto trovato') : t('Nessun prodotto difettoso')} text={t('Qui compaiono i prodotti delle pratiche per difetto e delle garanzie, raggruppati per codice: utile per i reclami ai fornitori.')} />
          : (
            <div className="table-wrap">
              <table className="table table--cards">
                <thead>
                  <tr><th>{t('Prodotto')}</th><th className="num">{t('Casi')}</th><th className="num">{t('Pezzi')}</th><th className="hide-md">{t('Difetti segnalati')}</th><th className="hide-sm">{t('Pratiche')}</th><th className="hide-sm">{t('Ultimo caso')}</th></tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={(g.code || g.description).toLowerCase()} className="no-hover">
                      <td className="col-main"><b className="block">{g.description}</b>{g.code && <small className="mono muted">{g.code}</small>}</td>
                      <td className="num strong col-inline" data-label={t('Casi')}>{g.cases.size}</td>
                      <td className="num col-inline" data-label={t('Pezzi')}>{g.pieces}</td>
                      <td className="hide-md"><span className="truncate-2">{g.defects.join(' · ') || <span className="muted">—</span>}</span></td>
                      <td className="hide-sm">
                        <span className="row-gap">
                          {[...g.cases.values()].slice(0, 4).map((c) => <Link key={c.return_id} to={`/resi/${c.return_id}`} className="mono small" title={c.client_name}>{c.number}</Link>)}
                          {g.cases.size > 4 && <small className="muted">+{g.cases.size - 4}</small>}
                        </span>
                      </td>
                      <td className="hide-sm card-show col-inline nowrap" data-label={t('Ultimo caso')}>{formatDay(g.last)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
      ) : !rows ? (
        <div className="table-skel">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
      ) : !rows.length ? (
        filtered ? <EmptyState icon={<Search size={22} />} title={t('Nessuna pratica trovata')} text={t('Prova con un\'altra ricerca o un altro tipo.')} action={<button className="btn" onClick={() => { setSearch(''); set({ q: null, tipo: null }); }}>{t('Mostra tutte')}</button>} />
          : tab === 'aperte' ? <EmptyState icon={<RotateCcw size={22} />} title={t('Nessuna pratica in corso')} text={t('Quando un cliente segnala un difetto o vuole rendere un prodotto, apri una richiesta: riceve il numero RMA e la segui fino al rimborso o alla sostituzione.')} action={<Link className="btn btn--primary" to="/resi/nuovo"><Plus size={16} />{t('Nuova richiesta')}</Link>} />
          : <EmptyState icon={<RotateCcw size={22} />} title={tab === 'storico' ? t('Storico vuoto') : t('Ancora nessuna pratica')} text={tab === 'storico' ? t('Qui finiscono le pratiche chiuse e quelle rifiutate.') : t('Le richieste di reso e garanzia compariranno qui.')} />
      ) : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead>
              <tr>
                <th>{t('Numero')}</th>
                <th>{t('Cliente')}</th>
                <th className="hide-sm">{t('Tipo')}</th>
                <th className="hide-md">{t('Prodotti')}</th>
                <th className="hide-lg">{t('Motivo')}</th>
                <th className="hide-sm">{tab === 'storico' ? t('Conclusa') : t('Aperta il')}</th>
                <th className="hide-md">{t('Esito')}</th>
                <th>{t('Stato')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="is-link" onClick={() => nav(`/resi/${r.id}`)}>
                  <td className="col-main"><Link to={`/resi/${r.id}`} className="mono strong" onClick={(e) => e.stopPropagation()}>{r.number}</Link></td>
                  <td><Link to={`/clienti/${r.client_id}`} className="muted-link" onClick={(e) => e.stopPropagation()}>{r.client_name}</Link>{r.invoice_number && <small className="muted block">{t('Fattura {n}', { n: r.invoice_number })}</small>}</td>
                  <td className="hide-sm card-show col-inline">{RETURN_KIND[r.kind]}</td>
                  <td className="hide-md"><span className="truncate">{r.items[0]?.description}{r.items.length > 1 ? ` +${r.items.length - 1}` : ''}</span></td>
                  <td className="hide-lg">{RETURN_REASON[r.reason]}</td>
                  <td className="hide-sm card-show col-inline nowrap">{tab === 'storico' && r.closed_at ? formatDay(r.closed_at.slice(0, 10)) : formatDay(r.opened_on)}</td>
                  <td className="hide-md">
                    {r.resolution ? RETURN_RESOLUTION[r.resolution] : <span className="muted">—</span>}
                    {r.resolution === 'rimborso' && r.refund_amount != null && <small className={`block ${r.refunded_on ? 'text-ok' : 'muted'}`}>{r.refunded_on ? t('{importo} · pagato', { importo: formatMoney(r.refund_amount, r.refund_currency || 'CHF') }) : t('{importo} · da pagare', { importo: formatMoney(r.refund_amount, r.refund_currency || 'CHF') })}</small>}
                  </td>
                  <td className="col-side"><ReturnBadge status={r.status} /></td>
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
