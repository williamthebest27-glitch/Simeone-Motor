import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlarmClock, FileText, Plus, Receipt, Search, Settings2, Wallet, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { likeTerm } from '../../lib/format';
import {
  formatByCurrency, formatDay, formatMoney, invoiceLabel, todayIso,
  type DisplayStatus, type InvoiceOverview, type InvoiceSettings, type InvoiceStats
} from '../../lib/fatture';
import { EmptyState, ErrorState, PageHeader, Pagination, useDebounced } from '../../ui/kit';
import { InvoiceBadge, StatTile } from '../../ui/gestionale';
import { BillingSettingsDialog, billingIncomplete } from './BillingSettingsDialog';
import { L, t, tp, tx } from '../../lib/i18n';

const PAGE_SIZE = 25;
type Tab = '' | DisplayStatus;
const TABS: { key: Tab; label: string }[] = [
  { key: '', label: L('Tutte') },
  { key: 'bozza', label: L('Bozze') },
  { key: 'emessa', label: L('Da incassare') },
  { key: 'scaduta', label: L('Scadute') },
  { key: 'pagata', label: L('Pagate') },
  { key: 'annullata', label: L('Annullate') }
];

export function InvoiceList() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const tab = (params.get('stato') || '') as Tab;
  const q = params.get('q') || '';
  const page = Math.max(1, Number(params.get('pagina')) || 1);
  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [rows, setRows] = useState<InvoiceOverview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [stats, setStats] = useState<InvoiceStats | null>(null);
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [billingOpen, setBillingOpen] = useState(false);

  const set = useCallback((patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    if (resetPage) next.delete('pagina');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => { if (dq !== q) set({ q: dq || null }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setError(null);
    let query = sb().from('invoice_overview').select('*', { count: 'exact' });
    // «Da incassare» = emesse non saldate, scadute comprese
    if (tab === 'emessa') query = query.eq('status', 'emessa');
    else if (tab) query = query.eq('display_status', tab);
    if (q) query = query.ilike('search_text', likeTerm(q));
    query = query.order('issue_date', { ascending: false, nullsFirst: true })
      .order('seq', { ascending: false, nullsFirst: true })
      .order('created_at', { ascending: false });
    const from = (page - 1) * PAGE_SIZE;
    const [list, st, cfg, ...cnt] = await Promise.all([
      query.range(from, from + PAGE_SIZE - 1),
      sb().rpc('invoice_stats'),
      sb().from('invoice_settings').select('data').maybeSingle(),
      ...(['bozza', 'scaduta', 'pagata', 'annullata'] as const).map((s) =>
        sb().from('invoice_overview').select('id', { count: 'exact', head: true }).eq('display_status', s)),
      sb().from('invoice_overview').select('id', { count: 'exact', head: true }).eq('status', 'emessa'),
      sb().from('invoice_overview').select('id', { count: 'exact', head: true })
    ]);
    const err = list.error || st.error || cfg.error;
    if (err) { setError(errorMessage(err)); return; }
    setRows((list.data || []) as InvoiceOverview[]);
    setTotal(list.count || 0);
    setStats(st.data as InvoiceStats);
    setSettings(((cfg.data as { data: InvoiceSettings } | null)?.data || {}) as InvoiceSettings);
    const [b, sc, pg, an, em, all] = cnt.map((r) => r.count || 0);
    setCounts({ bozza: b, scaduta: sc, pagata: pg, annullata: an, emessa: em, all });
  }, [tab, q, page]);

  useEffect(() => { void load(); }, [load]);

  const today = todayIso();
  const year = today.slice(0, 4);

  return (
    <>
      <PageHeader title={t('Fatture')} subtitle={t('Crea, emetti e stampa le fatture; segui chi deve ancora pagare.')}
        actions={<>
          <button className="btn" onClick={() => setBillingOpen(true)}><Settings2 size={16} />{t('Dati di fatturazione')}</button>
          <Link className="btn btn--primary" to="/fatture/nuova"><Plus size={16} />{t('Nuova fattura')}</Link>
        </>} />

      {settings && billingIncomplete(settings) && (
        <div className="notice"><Settings2 size={16} /><span>{tx('Completa i {link} (ragione sociale, indirizzo, IBAN): finiscono su ogni fattura che emetti.', {
          link: <button className="linklike strong" onClick={() => setBillingOpen(true)}>{t('dati di fatturazione')}</button>
        })}</span></div>
      )}

      {stats && (
        <section className="kpis" aria-label={t('Riepilogo fatture')}>
          <StatTile icon={<Receipt size={18} />} label={tp(stats.open_count, 'Da incassare · 1 fattura', 'Da incassare · {n} fatture')} value={formatByCurrency(stats.open, '0.00')} accent={stats.open_count > 0} />
          <StatTile icon={<AlarmClock size={18} />} label={t('Scadute · {n}', { n: stats.overdue_count })} value={formatByCurrency(stats.overdue, '0.00')} />
          <StatTile icon={<Wallet size={18} />} label={t('Incassato questo mese')} value={formatByCurrency(stats.paid_month, '0.00')} />
          <StatTile icon={<Wallet size={18} />} label={t('Incassato nel {anno}', { anno: year })} value={formatByCurrency(stats.paid_year, '0.00')} />
        </section>
      )}

      <div className="tabs tabs--scroll" role="tablist" aria-label={t('Stato')}>
        {TABS.map((tb) => (
          <button key={tb.key} role="tab" aria-selected={tab === tb.key} className={`tab${tab === tb.key ? ' is-active' : ''}`} onClick={() => set({ stato: tb.key || null })}>
            {t(tb.label)}<span className={`tab__count${tb.key === 'scaduta' && counts.scaduta ? ' tab__count--hot' : ''}`}>{counts[tb.key || 'all'] ?? '·'}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" placeholder={t('Cerca per numero, cliente, descrizione delle righe o note…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Cerca fatture')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : !rows ? (
        <div className="table-skel">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
      ) : !rows.length ? (
        q || tab ? <EmptyState icon={<Search size={22} />} title={t('Nessuna fattura trovata')} text={t('Prova con un altro stato o un\'altra ricerca.')} action={<button className="btn" onClick={() => { setSearch(''); set({ q: null, stato: null }); }}>{t('Mostra tutte')}</button>} />
          : <EmptyState icon={<FileText size={22} />} title={t('Ancora nessuna fattura')} text={t('La prima fattura che emetti riceve il numero {numero}.', { numero: `${settings?.prefisso || ''}${year}-001` })} action={<Link className="btn btn--primary" to="/fatture/nuova"><Plus size={16} />{t('Nuova fattura')}</Link>} />
      ) : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead>
              <tr>
                <th>{t('Numero')}</th>
                <th>{t('Cliente')}</th>
                <th className="hide-sm">{t('Emessa')}</th>
                <th className="hide-md">{t('Scadenza')}</th>
                <th className="num">{t('Totale')}</th>
                <th className="num hide-sm">{t('Saldo')}</th>
                <th>{t('Stato')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`is-link${r.status === 'annullata' ? ' is-off' : ''}`} onClick={() => nav(`/fatture/${r.id}`)}>
                  <td className="col-main"><Link to={`/fatture/${r.id}`} className={`mono strong${r.status === 'annullata' ? ' strike' : ''}${!r.number ? ' muted' : ''}`} onClick={(e) => e.stopPropagation()}>{invoiceLabel(r)}</Link></td>
                  <td className="col-inline"><b className="block">{r.client_name}</b></td>
                  <td className="hide-sm">{formatDay(r.issue_date)}</td>
                  <td className={`hide-md${r.display_status === 'scaduta' ? ' text-danger' : ''}`}>{r.due_date ? formatDay(r.due_date) : <span className="muted">—</span>}</td>
                  <td className="num strong col-inline">{formatMoney(r.total_amount, r.currency)}</td>
                  <td className="num hide-sm">{r.status === 'emessa' ? formatMoney(r.balance, r.currency) : <span className="muted">—</span>}</td>
                  <td className="col-side"><InvoiceBadge status={r.display_status} partial={Number(r.paid_amount) > 0 && r.status === 'emessa'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(n) => set({ pagina: String(n) }, false)} />
        </div>
      )}

      <BillingSettingsDialog open={billingOpen} onClose={() => setBillingOpen(false)} onSaved={(s) => { setSettings(s); setBillingOpen(false); }} />
    </>
  );
}
