import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Banknote, Pencil, Plus, Search, Trash2, Wallet, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { errorMessage } from '../../lib/errors';
import { likeTerm } from '../../lib/format';
import {
  formatByCurrency, formatDay, formatMoney, PAYMENT_METHOD, PAYMENT_METHODS, todayIso,
  type Currency, type InvoiceStats, type Payment, type PaymentMethod, type PaymentOverview
} from '../../lib/fatture';
import { EmptyState, ErrorState, PageHeader, Pagination, useDebounced } from '../../ui/kit';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { StatTile } from '../../ui/gestionale';
import { PaymentDialog } from './PaymentDialog';
import { t, tp, tx, uiLocale } from '../../lib/i18n';

const PAGE_SIZE = 30;

export function PaymentList() {
  const [params, setParams] = useSearchParams();
  const { isOwner } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const q = params.get('q') || '';
  const method = (params.get('metodo') || '') as PaymentMethod | '';
  const month = params.get('mese') || '';
  const page = Math.max(1, Number(params.get('pagina')) || 1);
  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [rows, setRows] = useState<PaymentOverview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [sum, setSum] = useState<Partial<Record<Currency, number>>>({});
  const [stats, setStats] = useState<InvoiceStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ payment?: Payment } | null>(null);

  const set = useCallback((patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    if (resetPage) next.delete('pagina');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => { if (dq !== q) set({ q: dq || null }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setError(null);
    // stessi filtri per l'elenco e per il totale dei movimenti filtrati
    const filtered = (cols: string, opts?: { count: 'exact' }) => {
      let x = sb().from('payment_overview').select(cols, opts);
      if (q) x = x.ilike('search_text', likeTerm(q));
      if (method) x = x.eq('method', method);
      if (month) {
        const [y, m] = month.split('-').map(Number);
        const end = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
        x = x.gte('paid_on', `${month}-01`).lt('paid_on', end);
      }
      return x;
    };
    const from = (page - 1) * PAGE_SIZE;
    const [list, sums, st] = await Promise.all([
      filtered('*', { count: 'exact' }).order('paid_on', { ascending: false }).order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1),
      filtered('amount, currency').limit(5000),
      sb().rpc('invoice_stats')
    ]);
    const err = list.error || sums.error || st.error;
    if (err) { setError(errorMessage(err)); return; }
    setRows((list.data || []) as unknown as PaymentOverview[]);
    setTotal(list.count || 0);
    const s: Partial<Record<Currency, number>> = {};
    for (const r of (sums.data || []) as unknown as { amount: number; currency: Currency }[]) {
      s[r.currency] = Math.round(((s[r.currency] || 0) + Number(r.amount)) * 100) / 100;
    }
    setSum(s);
    setStats(st.data as InvoiceStats);
  }, [q, method, month, page]);

  useEffect(() => { void load(); }, [load]);

  async function remove(p: PaymentOverview) {
    const ok = await confirm({
      title: t('Eliminare il pagamento?'),
      text: tx('Il pagamento di <b>{importo}</b> del {data} sulla fattura <b>{fattura}</b> verrà eliminato e il saldo della fattura ricalcolato.', {
        importo: formatMoney(p.amount, p.currency), data: formatDay(p.paid_on), fattura: p.invoice_number || ''
      }),
      confirmLabel: t('Elimina pagamento'), danger: true
    });
    if (!ok) return;
    const { error: err } = await sb().from('payments').delete().eq('id', p.id);
    if (err) return toast.error(err);
    toast.success(t('Pagamento eliminato'));
    void load();
  }

  // ultimi 18 mesi per il filtro (nomi dei mesi nella lingua del pannello)
  const monthFmt = new Intl.DateTimeFormat(uiLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const months = Array.from({ length: 18 }, (_, i) => {
    const [y, m] = todayIso().split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return { value: d.toISOString().slice(0, 7), label: monthFmt.format(d) };
  });
  const filteredView = !!(q || method || month);

  return (
    <>
      <PageHeader title={t('Pagamenti')} subtitle={t('Gli incassi registrati sulle fatture, parziali compresi.')}
        actions={<button className="btn btn--primary" onClick={() => setDialog({})}><Plus size={16} />{t('Registra pagamento')}</button>} />

      {stats && (
        <section className="kpis" aria-label={t('Riepilogo incassi')}>
          <StatTile icon={<Wallet size={18} />} label={t('Incassato questo mese')} value={formatByCurrency(stats.paid_month, '0.00')} accent />
          <StatTile icon={<Wallet size={18} />} label={t('Incassato nel {anno}', { anno: todayIso().slice(0, 4) })} value={formatByCurrency(stats.paid_year, '0.00')} />
          <StatTile icon={<Banknote size={18} />} label={tp(stats.open_count, 'Ancora da incassare · 1 fattura', 'Ancora da incassare · {n} fatture')} value={formatByCurrency(stats.open, '0.00')} />
          <StatTile icon={<Banknote size={18} />} label={filteredView ? t('Totale movimenti filtrati') : t('Totale movimenti')} value={formatByCurrency(sum, '0.00')} />
        </section>
      )}

      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" placeholder={t('Cerca per numero fattura, cliente o note…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Cerca pagamenti')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
        <select className="input select" value={method} onChange={(e) => set({ metodo: e.target.value || null })} aria-label={t('Metodo')}>
          <option value="">{t('Tutti i metodi')}</option>
          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD[m]}</option>)}
        </select>
        <select className="input select" value={month} onChange={(e) => set({ mese: e.target.value || null })} aria-label={t('Mese')}>
          <option value="">{t('Tutti i mesi')}</option>
          {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : !rows ? (
        <div className="table-skel">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
      ) : !rows.length ? (
        filteredView ? <EmptyState icon={<Search size={22} />} title={t('Nessun pagamento trovato')} text={t('Prova con altri filtri.')} action={<button className="btn" onClick={() => { setSearch(''); set({ q: null, metodo: null, mese: null }); }}>{t('Mostra tutti')}</button>} />
          : <EmptyState icon={<Wallet size={22} />} title={t('Ancora nessun pagamento')} text={t('Registra un pagamento quando un cliente salda una fattura emessa, anche solo in parte.')} action={<button className="btn btn--primary" onClick={() => setDialog({})}><Plus size={16} />{t('Registra pagamento')}</button>} />
      ) : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead>
              <tr>
                <th>{t('Data')}</th>
                <th>{t('Fattura')}</th>
                <th className="hide-sm">{t('Cliente')}</th>
                <th className="hide-md">{t('Metodo')}</th>
                <th className="hide-md">{t('Note')}</th>
                <th className="num">{t('Importo')}</th>
                <th className="col-actions" aria-label={t('Azioni')} />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="nowrap col-inline">{formatDay(p.paid_on)}</td>
                  <td className="col-main"><Link to={`/fatture/${p.invoice_id}`} className="mono strong">{p.invoice_number}</Link>{p.invoice_status === 'pagata' && <small className="muted block">{t('saldata')}</small>}</td>
                  <td className="hide-sm card-show col-inline"><Link to={`/clienti/${p.client_id}`} className="muted-link">{p.client_name}</Link></td>
                  <td className="hide-md">{PAYMENT_METHOD[p.method]}</td>
                  <td className="hide-md"><span className="truncate-2">{p.notes || <span className="muted">—</span>}</span></td>
                  <td className="num strong col-inline">{formatMoney(p.amount, p.currency)}</td>
                  <td className="col-actions nowrap">
                    <button className="icon-btn icon-btn--sm" onClick={() => setDialog({ payment: p })} aria-label={t('Modifica pagamento')}><Pencil size={14} /></button>
                    {isOwner && <button className="icon-btn icon-btn--sm icon-btn--danger" onClick={() => void remove(p)} aria-label={t('Elimina pagamento')}><Trash2 size={14} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(n) => set({ pagina: String(n) }, false)} />
        </div>
      )}

      <PaymentDialog open={!!dialog} payment={dialog?.payment || null} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); void load(); }} />
    </>
  );
}
