import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, FileText, Mail, Pencil, Phone, Plus, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';
import {
  addressLines, formatByCurrency, formatDay, formatMoney, invoiceLabel, PAYMENT_METHOD,
  type ClientOverview, type InvoiceOverview, type PaymentOverview
} from '../../lib/fatture';
import { RETURN_KIND, RETURN_RESOLUTION, type ReturnOverview } from '../../lib/resi';
import { EmptyState, ErrorState, PageLoader } from '../../ui/kit';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { InvoiceBadge, ReturnBadge, StatTile } from '../../ui/gestionale';
import { ClientDialog } from './ClientDialog';

export function ClientDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { isOwner } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [client, setClient] = useState<ClientOverview | null>(null);
  const [invoices, setInvoices] = useState<InvoiceOverview[]>([]);
  const [payments, setPayments] = useState<PaymentOverview[]>([]);
  const [returns, setReturns] = useState<ReturnOverview[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [c, i, p, r] = await Promise.all([
      sb().from('client_overview').select('*').eq('id', id).maybeSingle(),
      sb().from('invoice_overview').select('*').eq('client_id', id)
        .order('issue_date', { ascending: false, nullsFirst: true }).order('seq', { ascending: false, nullsFirst: true }).limit(500),
      sb().from('payment_overview').select('*').eq('client_id', id).order('paid_on', { ascending: false }).limit(500),
      sb().from('return_overview').select('*').eq('client_id', id).order('opened_on', { ascending: false }).order('seq', { ascending: false }).limit(500)
    ]);
    const err = c.error || i.error || p.error || r.error;
    if (err) { setError(errorMessage(err)); return; }
    if (!c.data) { setError('Cliente non trovato: potrebbe essere stato eliminato.'); return; }
    setClient(c.data as ClientOverview);
    setInvoices((i.data || []) as InvoiceOverview[]);
    setPayments((p.data || []) as PaymentOverview[]);
    setReturns((r.data || []) as ReturnOverview[]);
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!client) return <PageLoader />;

  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copiato`); } catch { toast.error('Copia non riuscita'); }
  };

  async function remove() {
    if (invoices.length) {
      toast.error('Cliente non eliminabile', 'Ha delle fatture collegate: le fatture emesse restano per sempre, le bozze vanno eliminate prima.');
      return;
    }
    if (returns.length) {
      toast.error('Cliente non eliminabile', 'Ha delle pratiche di reso o garanzia collegate.');
      return;
    }
    const ok = await confirm({ title: 'Eliminare il cliente?', text: <>Il cliente <b>{client!.name}</b> verrà eliminato dall'anagrafica. Non si può annullare.</>, confirmLabel: 'Elimina cliente', danger: true });
    if (!ok) return;
    const { error: err } = await sb().from('clients').delete().eq('id', client!.id);
    if (err) return toast.error(err);
    toast.success('Cliente eliminato');
    nav('/clienti', { replace: true });
  }

  const paidTotal = payments.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.currency]: Math.round(((acc[p.currency] || 0) + Number(p.amount)) * 100) / 100 }), {});
  const addr = addressLines(client);

  return (
    <>
      <div className="page-head">
        <div className="page-head__txt">
          <Link to="/clienti" className="back"><ArrowLeft size={15} />Clienti</Link>
          <h1>{client.name}</h1>
          <p>Cliente dal {formatDateTime(client.created_at)}{client.last_issue_date ? ` · ultima fattura del ${formatDay(client.last_issue_date)}` : ''}</p>
        </div>
        <div className="page-head__actions">
          <button className="btn" onClick={() => setEditing(true)}><Pencil size={15} />Modifica</button>
          <Link className="btn btn--primary" to={`/fatture/nuova?cliente=${client.id}`}><Plus size={15} />Nuova fattura</Link>
        </div>
      </div>

      <section className="kpis kpis--3" aria-label="Riepilogo cliente">
        <StatTile icon={<FileText size={18} />} label={`Fatturato · ${client.invoices_count} ${client.invoices_count === 1 ? 'fattura' : 'fatture'}`} value={formatByCurrency({ CHF: client.invoiced_chf, EUR: client.invoiced_eur }, '0.00')} />
        <StatTile icon={<Wallet size={18} />} label="Incassato" value={formatByCurrency(paidTotal, '0.00')} />
        <StatTile icon={<Wallet size={18} />} label="Da incassare" value={formatByCurrency({ CHF: client.balance_chf, EUR: client.balance_eur }, '0.00')} accent={client.balance_chf > 0 || client.balance_eur > 0} />
      </section>

      <div className="editor__grid">
        <div className="editor__main">
          <section className="card">
            <header className="card__head">
              <h2><FileText size={16} />Fatture</h2>
              <Link to={`/fatture/nuova?cliente=${client.id}`} className="link-more"><Plus size={14} />Nuova</Link>
            </header>
            {invoices.length ? (
              <div className="table-wrap table-wrap--flat">
                <table className="table">
                  <thead><tr><th>Numero</th><th className="hide-sm">Emessa</th><th className="hide-sm">Scadenza</th><th className="num">Totale</th><th className="num hide-sm">Saldo</th><th>Stato</th></tr></thead>
                  <tbody>
                    {invoices.map((r) => (
                      <tr key={r.id} className={`is-link${r.status === 'annullata' ? ' is-off' : ''}`} onClick={() => nav(`/fatture/${r.id}`)}>
                        <td><Link to={`/fatture/${r.id}`} className={`mono strong${!r.number ? ' muted' : ''}`} onClick={(e) => e.stopPropagation()}>{invoiceLabel(r)}</Link></td>
                        <td className="hide-sm">{formatDay(r.issue_date)}</td>
                        <td className={`hide-sm${r.display_status === 'scaduta' ? ' text-danger' : ''}`}>{formatDay(r.due_date)}</td>
                        <td className="num strong">{formatMoney(r.total_amount, r.currency)}</td>
                        <td className="num hide-sm">{r.status === 'emessa' ? formatMoney(r.balance, r.currency) : <span className="muted">—</span>}</td>
                        <td><InvoiceBadge status={r.display_status} partial={Number(r.paid_amount) > 0 && r.status === 'emessa'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={<FileText size={22} />} title="Nessuna fattura" text="Le fatture di questo cliente compariranno qui." action={<Link className="btn" to={`/fatture/nuova?cliente=${client.id}`}><Plus size={15} />Nuova fattura</Link>} />}
          </section>

          <section className="card">
            <header className="card__head"><h2><Wallet size={16} />Pagamenti</h2><span className="muted">{payments.length}</span></header>
            {payments.length ? (
              <div className="table-wrap table-wrap--flat">
                <table className="table">
                  <thead><tr><th>Data</th><th>Fattura</th><th className="hide-sm">Metodo</th><th className="hide-md">Note</th><th className="num">Importo</th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id} className="no-hover">
                        <td className="nowrap">{formatDay(p.paid_on)}</td>
                        <td><Link to={`/fatture/${p.invoice_id}`} className="mono strong">{p.invoice_number}</Link></td>
                        <td className="hide-sm">{PAYMENT_METHOD[p.method]}</td>
                        <td className="hide-md"><span className="truncate-2">{p.notes || <span className="muted">—</span>}</span></td>
                        <td className="num strong">{formatMoney(p.amount, p.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="card__body muted small">Nessun pagamento registrato.</p>}
          </section>

          <section className="card">
            <header className="card__head">
              <h2><RotateCcw size={16} />Resi e garanzie</h2>
              <Link to={`/resi/nuovo?cliente=${client.id}`} className="link-more"><Plus size={14} />Nuova richiesta</Link>
            </header>
            {returns.length ? (
              <div className="table-wrap table-wrap--flat">
                <table className="table">
                  <thead><tr><th>Numero</th><th className="hide-sm">Tipo</th><th className="hide-md">Prodotti</th><th className="hide-sm">Aperta il</th><th className="hide-sm">Esito</th><th>Stato</th></tr></thead>
                  <tbody>
                    {returns.map((r) => (
                      <tr key={r.id} className="is-link" onClick={() => nav(`/resi/${r.id}`)}>
                        <td><Link to={`/resi/${r.id}`} className="mono strong" onClick={(e) => e.stopPropagation()}>{r.number}</Link></td>
                        <td className="hide-sm">{RETURN_KIND[r.kind]}</td>
                        <td className="hide-md"><span className="truncate">{r.items[0]?.description}{r.items.length > 1 ? ` +${r.items.length - 1}` : ''}</span></td>
                        <td className="hide-sm nowrap">{formatDay(r.opened_on)}</td>
                        <td className="hide-sm">{r.resolution ? RETURN_RESOLUTION[r.resolution] : <span className="muted">—</span>}</td>
                        <td><ReturnBadge status={r.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="card__body muted small">Nessuna richiesta di reso o garanzia.</p>}
          </section>
        </div>

        <aside className="editor__side">
          <section className="card">
            <header className="card__head"><h2>Anagrafica</h2><button className="icon-btn icon-btn--sm" onClick={() => setEditing(true)} aria-label="Modifica anagrafica"><Pencil size={14} /></button></header>
            <div className="card__body">
              <dl className="meta">
                <div><dt>Nome / ragione sociale</dt><dd className="strong">{client.name}</dd></div>
                {client.contact_person && <div><dt>Referente</dt><dd>{client.contact_person}</dd></div>}
                <div><dt>Indirizzo</dt><dd>{addr.length ? addr.map((l) => <span key={l} className="block">{l}</span>) : <span className="muted">Non indicato</span>}</dd></div>
                <div><dt>Email</dt><dd>{client.email ? <span className="row-gap"><a href={`mailto:${client.email}`}><Mail size={13} /> {client.email}</a><button className="icon-btn icon-btn--sm" onClick={() => void copy(client.email, 'Indirizzo')} aria-label="Copia email"><Copy size={13} /></button></span> : <span className="muted">Non indicata</span>}</dd></div>
                <div><dt>Telefono</dt><dd>{client.phone ? <a href={`tel:${client.phone.replace(/\s+/g, '')}`}><Phone size={13} /> {client.phone}</a> : <span className="muted">Non indicato</span>}</dd></div>
                <div><dt>Partita IVA / UID</dt><dd className="mono">{client.vat_number || <span className="muted">—</span>}</dd></div>
                {client.notes && <div><dt>Note interne</dt><dd className="prewrap">{client.notes}</dd></div>}
              </dl>
            </div>
          </section>

          {isOwner && (
            <section className="card card--danger">
              <header className="card__head"><h2>Zona pericolosa</h2></header>
              <div className="card__body stack">
                <p className="muted small">{invoices.length || returns.length ? 'Il cliente ha fatture o pratiche di reso collegate e non si può eliminare.' : 'Eliminare il cliente è definitivo.'}</p>
                <button className="btn btn--danger-ghost" onClick={remove} disabled={invoices.length > 0 || returns.length > 0}><Trash2 size={15} />Elimina cliente</button>
              </div>
            </section>
          )}
        </aside>
      </div>

      <ClientDialog open={editing} client={client} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void load(); }} />
    </>
  );
}
