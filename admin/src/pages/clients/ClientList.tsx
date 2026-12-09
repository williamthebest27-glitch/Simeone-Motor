import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Contact, Plus, Search, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { likeTerm } from '../../lib/format';
import { formatByCurrency, type Client, type ClientOverview } from '../../lib/fatture';
import { EmptyState, ErrorState, PageHeader, Pagination, useDebounced } from '../../ui/kit';
import { t, tp } from '../../lib/i18n';
import { ClientDialog } from './ClientDialog';

const PAGE_SIZE = 25;

export function ClientList() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const q = params.get('q') || '';
  const page = Math.max(1, Number(params.get('pagina')) || 1);
  const [search, setSearch] = useState(q);
  const dq = useDebounced(search, 300);
  const [rows, setRows] = useState<ClientOverview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (dq === q) return;
    const next = new URLSearchParams(params);
    if (dq) next.set('q', dq); else next.delete('q');
    next.delete('pagina');
    setParams(next, { replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setError(null);
    let query = sb().from('client_overview').select('*', { count: 'exact' });
    if (q) query = query.ilike('search_text', likeTerm(q));
    const from = (page - 1) * PAGE_SIZE;
    const { data, count, error: err } = await query.order('name').order('id').range(from, from + PAGE_SIZE - 1);
    if (err) { setError(errorMessage(err)); return; }
    setRows((data || []) as ClientOverview[]);
    setTotal(count || 0);
  }, [q, page]);

  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <PageHeader title={t('Clienti')} subtitle={t('L\'anagrafica di chi ricevi fatture e pagamenti.')}
        actions={<button className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} />{t('Nuovo cliente')}</button>} />

      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden="true" />
          <input className="input" placeholder={t('Cerca per nome, referente, email, telefono, località o partita IVA…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Cerca clienti')} />
          {search && <button className="search__clear" onClick={() => setSearch('')} aria-label={t('Cancella ricerca')}><X size={14} /></button>}
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : !rows ? (
        <div className="table-skel">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skel-row" />)}</div>
      ) : !rows.length ? (
        q ? <EmptyState icon={<Search size={22} />} title={t('Nessun cliente trovato')} text={t('Prova con un\'altra ricerca.')} action={<button className="btn" onClick={() => setSearch('')}>{t('Mostra tutti')}</button>} />
          : <EmptyState icon={<Contact size={22} />} title={t('Ancora nessun cliente')} text={t('Crea il primo cliente: ti servirà per emettere le fatture.')} action={<button className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} />{t('Nuovo cliente')}</button>} />
      ) : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead>
              <tr>
                <th>{t('Cliente')}</th>
                <th className="hide-sm">{t('Contatti')}</th>
                <th className="hide-md">{t('Località')}</th>
                <th className="hide-md">{t('P. IVA / UID')}</th>
                <th className="num hide-sm">{t('Fatture')}</th>
                <th className="num">{t('Da incassare')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="is-link" onClick={() => nav(`/clienti/${c.id}`)}>
                  <td className="col-main">
                    <Link to={`/clienti/${c.id}`} className="strong" onClick={(e) => e.stopPropagation()}>{c.name}</Link>
                    {c.contact_person && <small className="muted block">{t('c.a. {persona}', { persona: c.contact_person })}</small>}
                  </td>
                  <td className="hide-sm card-show">
                    {c.email ? <span className="block">{c.email}</span> : null}
                    {c.phone ? <small className="muted">{c.phone}</small> : null}
                    {!c.email && !c.phone && <span className="muted">—</span>}
                  </td>
                  <td className="hide-md">{[c.postal_code, c.city].filter(Boolean).join(' ') || <span className="muted">—</span>}{c.country && <small className="muted block">{c.country}</small>}</td>
                  <td className="hide-md mono">{c.vat_number || <span className="muted">—</span>}</td>
                  <td className="num hide-sm">{c.invoices_count}{c.drafts_count > 0 && <small className="muted block">{tp(c.drafts_count, '+1 bozza', '+{n} bozze')}</small>}</td>
                  <td className="num col-side">{formatByCurrency({ CHF: c.balance_chf, EUR: c.balance_eur })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(n) => { const next = new URLSearchParams(params); next.set('pagina', String(n)); setParams(next, { replace: true }); }} />
        </div>
      )}

      <ClientDialog open={creating} onClose={() => setCreating(false)} onSaved={(c: Client) => { setCreating(false); nav(`/clienti/${c.id}`); }} />
    </>
  );
}
