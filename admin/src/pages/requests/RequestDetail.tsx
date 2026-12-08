import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Mail, Phone, Copy, Send, StickyNote, Trash2, History, ExternalLink, MailOpen, Lock, Package, CircleAlert, FilePlus, FileText
} from 'lucide-react';
import { sb, appConfig } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { formatDateTime, formatPrice, productPath, REQUEST_STATUS, REQUEST_STATUS_ORDER, timeAgo } from '../../lib/format';
import { displayStatus, formatDay, formatMoney, INVOICE_STATUS, type RequestInvoice } from '../../lib/fatture';
import { LANG_NAME } from '../../ui/langTabs';
import type { RequestEvent, RequestItem, RequestNote, RequestRow, RequestStatus } from '../../lib/types';
import { ErrorState, Field, PageLoader, RequestBadge, Spinner } from '../../ui/kit';
import { InvoiceBadge } from '../../ui/gestionale';
import { Modal, useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';

export function RequestDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { admin, isOwner } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [req, setReq] = useState<RequestRow | null>(null);
  const [items, setItems] = useState<RequestItem[]>([]);
  const [notes, setNotes] = useState<RequestNote[]>([]);
  const [events, setEvents] = useState<RequestEvent[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [slugs, setSlugs] = useState<Record<string, { slug: string; status: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<RequestStatus>('new');
  const [savingStatus, setSavingStatus] = useState(false);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [invoices, setInvoices] = useState<RequestInvoice[]>([]);
  /** cliente in anagrafica con la stessa email (quello che userà la fattura) */
  const [knownClient, setKnownClient] = useState<{ id: string; name: string } | null>(null);
  const [creatingInvoice, setCreatingInvoice] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [r, i, n, e, u, f] = await Promise.all([
      sb().from('requests').select('*').eq('id', id).maybeSingle(),
      sb().from('request_items').select('*').eq('request_id', id).order('created_at'),
      sb().from('request_notes').select('*').eq('request_id', id).order('created_at', { ascending: false }),
      sb().from('request_events').select('*').eq('request_id', id).order('created_at', { ascending: false }),
      sb().from('admin_users').select('user_id, full_name, email'),
      sb().from('invoices').select('id, number, status, currency, total_amount, due_date, created_at').eq('request_id', id).order('created_at')
    ]);
    const err = r.error || i.error || n.error || e.error || u.error || f.error;
    if (err) { setError(errorMessage(err)); return; }
    if (!r.data) { setError('Richiesta non trovata: potrebbe essere stata eliminata.'); return; }
    setReq(r.data as RequestRow);
    setStatus((r.data as RequestRow).status);
    const its = (i.data || []) as RequestItem[];
    setItems(its);
    setNotes((n.data || []) as RequestNote[]);
    setEvents((e.data || []) as RequestEvent[]);
    setInvoices((f.data || []) as RequestInvoice[]);
    setNames(Object.fromEntries((u.data || []).map((x: { user_id: string; full_name: string; email: string }) => [x.user_id, x.full_name || x.email])));
    // stessa ricerca di create_invoice_from_request: email uguale, il più recente
    const { data: cl } = await sb().from('clients').select('id, name')
      .eq('email', (r.data as RequestRow).email.trim().toLowerCase()).order('updated_at', { ascending: false }).limit(1);
    setKnownClient((cl?.[0] as { id: string; name: string } | undefined) || null);
    const pids = [...new Set(its.map((x) => x.product_id).filter(Boolean))] as string[];
    if (pids.length) {
      const { data } = await sb().from('products').select('id, slug, status').in('id', pids);
      setSlugs(Object.fromEntries((data || []).map((p: { id: string; slug: string; status: string }) => [p.id, { slug: p.slug, status: p.status }])));
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const mailto = useMemo(() => {
    if (!req) return '';
    const subject = `Richiesta ${req.number} — Imperial Performance`;
    const body = [
      `Buongiorno ${req.customer_name},`, '',
      `grazie per la richiesta ${req.number}.`, '',
      'Prodotti richiesti:',
      ...items.map((it) => `- ${it.quantity} × ${it.product_name}${it.variant_label ? ` (${it.variant_label})` : ''}${it.sku ? ` [${it.sku}]` : ''}`),
      '', '', 'Cordiali saluti', 'Imperial Performance'
    ].join('\n');
    return `mailto:${encodeURIComponent(req.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }, [req, items]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!req) return <PageLoader />;

  async function saveStatus(next: RequestStatus) {
    setStatus(next);
    setSavingStatus(true);
    const { error: err } = await sb().from('requests').update({ status: next }).eq('id', req!.id);
    setSavingStatus(false);
    if (err) { setStatus(req!.status); return toast.error(err); }
    toast.success(`Stato: ${REQUEST_STATUS[next]}`);
    window.dispatchEvent(new Event('sm:requests-changed'));
    void load();
  }

  async function addNote() {
    if (!note.trim()) return;
    setSavingNote(true);
    const { error: err } = await sb().from('request_notes').insert({ request_id: req!.id, body: note.trim(), author_id: admin!.user_id });
    setSavingNote(false);
    if (err) return toast.error(err);
    setNote('');
    toast.success('Nota aggiunta', 'Visibile solo nel pannello.');
    void load();
  }

  async function deleteNote(n: RequestNote) {
    const ok = await confirm({ title: 'Eliminare la nota?', text: 'La nota verrà eliminata definitivamente.', confirmLabel: 'Elimina', danger: true });
    if (!ok) return;
    const { error: err } = await sb().from('request_notes').delete().eq('id', n.id);
    if (err) return toast.error(err);
    void load();
  }

  async function openMail() {
    await sb().from('request_events').insert({ request_id: req!.id, type: 'mailto_opened', actor_id: admin!.user_id, data: { to: req!.email } });
    window.location.href = mailto;
    setTimeout(() => void load(), 800);
  }

  /** Bozza di fattura con il cliente e i prodotti della richiesta (create_invoice_from_request). */
  async function createInvoice() {
    const open = invoices.filter((f) => f.status !== 'annullata');
    const noPrice = items.filter((it) => it.display_price == null).length;
    const pieces = items.reduce((s, it) => s + it.quantity, 0);
    const ok = await confirm({
      title: open.length ? 'Creare un\'altra fattura?' : 'Creare la fattura?',
      text: <>
        {open.length > 0 && <>Questa richiesta ha già{' '}
          <b>{open.map((f) => (f.number ? `la fattura ${f.number} (${INVOICE_STATUS[displayStatus(f)].toLowerCase()})` : 'una bozza di fattura')).join(', ')}</b>.<br /><br /></>}
        Viene preparata una <b>bozza</b> per{' '}
        {knownClient ? <><b>{knownClient.name}</b>, già in anagrafica con questa email,</> : <><b>{req!.customer_name}</b>, che viene aggiunto ai clienti,</>}
        {' '}con {items.length === 1 ? 'il prodotto richiesto' : `i ${items.length} prodotti richiesti`} ({pieces} {pieces === 1 ? 'pezzo' : 'pezzi'}).
        {' '}Prezzi: quelli visti dal cliente sul sito, con l'IVA scorporata.
        {noPrice > 0 && <> <b>{noPrice === 1 ? '1 prodotto è' : `${noPrice} prodotti sono`} senza prezzo</b>: lo inserisci tu.</>}
        <br /><br />Prima di emetterla puoi cambiare tutto; finché è una bozza si può anche eliminare.
      </>,
      confirmLabel: 'Crea bozza'
    });
    if (!ok) return;
    setCreatingInvoice(true);
    const { data, error: err } = await sb().rpc('create_invoice_from_request', { p_request_id: req!.id });
    setCreatingInvoice(false);
    if (err) return toast.error('Fattura non creata', errorMessage(err));
    toast.success('Bozza di fattura creata', 'Controlla righe e prezzi, poi emettila.');
    nav(`/fatture/${data as string}`);
  }

  async function remove() {
    const ok = await confirm({
      title: 'Eliminare la richiesta?',
      text: <>La richiesta <b>{req!.number}</b> di {req!.customer_name} verrà eliminata con note e cronologia. Non si può annullare. Per chiuderla mantenendo lo storico usa lo stato <b>Annullata</b>.</>,
      confirmLabel: 'Elimina definitivamente', danger: true
    });
    if (!ok) return;
    const { error: err } = await sb().from('requests').delete().eq('id', req!.id);
    if (err) return toast.error(err);
    toast.success('Richiesta eliminata');
    window.dispatchEvent(new Event('sm:requests-changed'));
    nav('/richieste', { replace: true });
  }

  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copiato`); } catch { toast.error('Copia non riuscita'); }
  };
  const total = items.reduce((s, it) => s + (it.unit_price != null ? Number(it.unit_price) * it.quantity : 0), 0);
  const currency = items.find((i) => i.currency)?.currency || 'CHF';
  // prezzo come l'ha visto il cliente, se in una valuta diversa dal listino
  const shownPrice = (it: RequestItem) =>
    it.display_price != null && it.display_currency && it.display_currency !== (it.currency || 'CHF') ? { price: Number(it.display_price), cur: it.display_currency } : null;
  const priced = items.filter((it) => it.unit_price != null);
  const converted = priced.length > 0 && priced.every((it) => shownPrice(it)?.cur === req.display_currency)
    ? priced.reduce((s, it) => s + shownPrice(it)!.price * it.quantity, 0) : null;
  const emailCfg = appConfig().email;

  return (
    <>
      <div className="page-head">
        <div className="page-head__txt">
          <Link to="/richieste" className="back"><ArrowLeft size={15} />Richieste</Link>
          <h1 className="row-gap"><span className="mono">{req.number}</span><RequestBadge status={req.status} /></h1>
          <p>Ricevuta {timeAgo(req.created_at)} · {formatDateTime(req.created_at)}{req.closed_at && ` · chiusa il ${formatDateTime(req.closed_at)}`}</p>
        </div>
        <div className="page-head__actions">
          <button className="btn" onClick={() => void createInvoice()} disabled={creatingInvoice || !items.length}
            title={items.length ? 'Bozza di fattura con il cliente e i prodotti di questa richiesta' : 'La richiesta non ha prodotti'}>
            {creatingInvoice ? <Spinner size={15} /> : <FilePlus size={15} />}Crea fattura</button>
          <button className="btn" onClick={openMail}><MailOpen size={15} />Apri nel programma di posta</button>
          <button className="btn btn--primary" onClick={() => setReplyOpen(true)} disabled={!emailCfg.clienti}
            title={emailCfg.clienti ? undefined : 'Disponibile quando il dominio email è configurato'}><Send size={15} />Rispondi via email</button>
        </div>
      </div>
      {!emailCfg.clienti && (
        <div className="notice"><CircleAlert size={16} /><span>L'invio diretto dal pannello si attiva quando configuri un dominio email (Resend). Per ora usa <b>Apri nel programma di posta</b>: il messaggio è già precompilato.</span></div>
      )}

      <div className="editor__grid">
        <div className="editor__main">
          <section className="card">
            <header className="card__head"><h2>Prodotti richiesti</h2><span className="muted">{items.reduce((s, i) => s + i.quantity, 0)} pezzi</span></header>
            <div className="table-wrap table-wrap--flat">
              <table className="table">
                <thead><tr><th>Prodotto</th><th className="hide-sm">Codice</th><th className="num">Q.tà</th><th className="num">Prezzo listino</th></tr></thead>
                <tbody>
                  {items.map((it) => {
                    const p = it.product_id ? slugs[it.product_id] : null;
                    return (
                      <tr key={it.id}>
                        <td>
                          <b className="block">{it.product_id ? <Link to={`/prodotti/${it.product_id}`}>{it.product_name}</Link> : it.product_name}</b>
                          <small className="muted">{it.variant_label || 'Misura da definire con il cliente'}</small>
                          {!it.product_id && <small className="muted block">Prodotto non più presente nel catalogo</small>}
                          {p?.status === 'published' && <a className="muted-link small block" href={productPath('it', p.slug)} target="_blank" rel="noreferrer">Pagina sul sito <ExternalLink size={11} /></a>}
                        </td>
                        <td className="hide-sm mono">{it.sku || '—'}</td>
                        <td className="num strong">{it.quantity}</td>
                        <td className="num">{it.unit_price != null ? <>
                          {formatPrice(it.unit_price, it.currency || 'CHF')}
                          {it.quantity > 1 && <small className="muted block">tot. {formatPrice(Number(it.unit_price) * it.quantity, it.currency || 'CHF')}</small>}
                          {shownPrice(it) && <small className="muted block" title="Prezzo mostrato al cliente sul sito, convertito con il cambio del giorno">visto: {formatPrice(shownPrice(it)!.price, shownPrice(it)!.cur)}</small>}
                        </> : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
                {total > 0 && <tfoot><tr><td colSpan={2} className="hide-sm" /><td className="num muted">Totale indicativo</td><td className="num strong">{formatPrice(total, currency)}{converted != null && <small className="muted block">visto: {formatPrice(converted, req.display_currency!)}</small>}</td></tr></tfoot>}
              </table>
            </div>
            <p className="card__foot muted small">Prezzi di listino al momento della richiesta: servono come riferimento per il preventivo.{req.display_currency && req.exchange_rate && items.some((it) => shownPrice(it)) ? ` «Visto» = prezzo mostrato al cliente in ${req.display_currency} (cambio BCE 1 EUR = ${Number(req.exchange_rate).toFixed(4)} CHF).` : ''}</p>
          </section>

          <section className="card">
            <header className="card__head"><h2>Messaggio del cliente</h2></header>
            <div className="card__body">
              {req.message ? <p className="prewrap">{req.message}</p> : <p className="muted">Nessun messaggio.</p>}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2><StickyNote size={17} />Note interne</h2><span className="lock"><Lock size={13} />Mai visibili al cliente</span></header>
            <div className="card__body stack">
              <div className="note-new">
                <textarea className="input" rows={3} placeholder="Aggiungi una nota per il team (es. disponibilità verificata col fornitore)…" value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} aria-label="Nuova nota interna"
                  onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void addNote(); }} />
                <button className="btn btn--sm" onClick={addNote} disabled={!note.trim() || savingNote}>{savingNote ? <Spinner size={14} /> : null}Aggiungi nota</button>
              </div>
              {notes.length ? (
                <ul className="notes">
                  {notes.map((n) => (
                    <li key={n.id}>
                      <div className="notes__head">
                        <b>{n.author_id ? names[n.author_id] || 'Utente rimosso' : 'Utente rimosso'}</b>
                        <small title={formatDateTime(n.created_at)}>{timeAgo(n.created_at)}</small>
                        {n.author_id === admin?.user_id && <button className="icon-btn icon-btn--sm" onClick={() => void deleteNote(n)} aria-label="Elimina nota"><Trash2 size={14} /></button>}
                      </div>
                      <p className="prewrap">{n.body}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted small">Nessuna nota.</p>}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2><History size={17} />Cronologia</h2></header>
            <div className="card__body">
              <ul className="timeline">
                {events.map((ev) => <TimelineItem key={ev.id} ev={ev} names={names} invoices={invoices} />)}
              </ul>
            </div>
          </section>
        </div>

        <aside className="editor__side">
          <section className="card">
            <header className="card__head"><h2>Stato</h2>{savingStatus && <Spinner size={15} />}</header>
            <div className="card__body">
              <div className="status-list" role="radiogroup" aria-label="Stato della richiesta">
                {REQUEST_STATUS_ORDER.map((s) => (
                  <label key={s} className={`status-opt${status === s ? ' is-on' : ''}`}>
                    <input type="radio" name="req-status" checked={status === s} disabled={savingStatus} onChange={() => void saveStatus(s)} />
                    <span className={`dot dot--${s}`} />{REQUEST_STATUS[s]}
                  </label>
                ))}
              </div>
            </div>
          </section>

          {invoices.length > 0 && (
            <section className="card">
              <header className="card__head"><h2><FileText size={16} />{invoices.length === 1 ? 'Fattura' : 'Fatture'}</h2></header>
              <div className="card__body">
                <ul className="paylist">
                  {invoices.map((f) => (
                    <li key={f.id}>
                      <div>
                        <Link to={`/fatture/${f.id}`}><b>{f.number ? `Fattura ${f.number}` : 'Bozza di fattura'}</b></Link>
                        <small className="muted">{formatMoney(f.total_amount, f.currency)}{f.status === 'emessa' && f.due_date ? ` · scade il ${formatDay(f.due_date)}` : ` · creata il ${formatDay(f.created_at)}`}</small>
                      </div>
                      <InvoiceBadge status={displayStatus(f)} />
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          <section className="card">
            <header className="card__head"><h2>Cliente</h2></header>
            <div className="card__body">
              <dl className="meta">
                <div><dt>Nome</dt><dd className="strong">{req.customer_name}</dd></div>
                <div><dt>Email</dt><dd className="row-gap"><a href={`mailto:${req.email}`}><Mail size={13} /> {req.email}</a><button className="icon-btn icon-btn--sm" onClick={() => void copy(req.email, 'Indirizzo')} aria-label="Copia email"><Copy size={13} /></button></dd></div>
                <div><dt>Telefono</dt><dd>{req.phone ? <span className="row-gap"><a href={`tel:${req.phone.replace(/\s+/g, '')}`}><Phone size={13} /> {req.phone}</a><button className="icon-btn icon-btn--sm" onClick={() => void copy(req.phone!, 'Numero')} aria-label="Copia telefono"><Copy size={13} /></button></span> : <span className="muted">Non indicato</span>}</dd></div>
                <div><dt>Lingua</dt><dd>{LANG_NAME[req.locale] || req.locale}{req.locale !== 'it' && <small className="muted block">Le email automatiche al cliente partono in questa lingua.</small>}</dd></div>
                {req.display_currency && <div><dt>Valuta sul sito</dt><dd>{req.display_currency}{req.exchange_rate && <small className="muted block">Cambio del giorno: 1 EUR = {Number(req.exchange_rate).toFixed(4)} CHF</small>}</dd></div>}
                <div><dt>Consenso privacy</dt><dd>{formatDateTime(req.privacy_consent_at)}</dd></div>
                {req.source_url && <div><dt>Inviata dalla pagina</dt><dd><a className="muted-link small" href={req.source_url} target="_blank" rel="noreferrer">{req.source_url.replace(/^https?:\/\/[^/]+/, '') || '/'}</a></dd></div>}
              </dl>
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>Avvisi email</h2></header>
            <div className="card__body small">
              <p className="row-gap">{emailCfg.notifiche ? '✓' : '—'} Avviso all'officina per le nuove richieste</p>
              <p className="row-gap">{emailCfg.clienti ? '✓' : '—'} Conferma di ricezione al cliente</p>
              {!emailCfg.notifiche && <p className="muted">Servizio email non ancora configurato.</p>}
            </div>
          </section>

          {isOwner && (
            <section className="card card--danger">
              <header className="card__head"><h2>Zona pericolosa</h2></header>
              <div className="card__body stack">
                <button className="btn btn--danger-ghost" onClick={remove}><Trash2 size={15} />Elimina richiesta</button>
              </div>
            </section>
          )}
        </aside>
      </div>

      <ReplyDialog open={replyOpen} onClose={() => setReplyOpen(false)} req={req} items={items}
        onSent={async (markQuote) => {
          setReplyOpen(false);
          if (markQuote && req.status !== 'quote_sent') await saveStatus('quote_sent'); else void load();
        }} />
    </>
  );
}

function TimelineItem({ ev, names, invoices }: { ev: RequestEvent; names: Record<string, string>; invoices: RequestInvoice[] }) {
  const who = ev.actor_id ? names[ev.actor_id] || 'Utente rimosso' : null;
  const d = ev.data as Record<string, string>;
  let text: ReactNode;
  switch (ev.type) {
    case 'created': text = 'Richiesta ricevuta dal sito'; break;
    case 'status_changed': text = <>Stato: {REQUEST_STATUS[d.from as RequestStatus] || d.from} → <b>{REQUEST_STATUS[d.to as RequestStatus] || d.to}</b></>; break;
    case 'note_added': text = 'Nota interna aggiunta'; break;
    case 'note_deleted': text = 'Nota interna eliminata'; break;
    case 'notification_sent': text = 'Avviso email inviato all\'officina'; break;
    case 'confirmation_sent': text = <>Conferma di ricezione inviata a {d.to}</>; break;
    case 'email_sent': text = <>Email inviata al cliente: «{d.subject}»</>; break;
    case 'email_failed': text = <>Email non inviata ({d.kind === 'notification' ? 'avviso officina' : d.kind === 'confirmation' ? 'conferma cliente' : 'risposta'}): {d.error}</>; break;
    case 'mailto_opened': text = 'Risposta aperta nel programma di posta'; break;
    case 'invoice_created': {
      const inv = invoices.find((f) => f.id === d.invoice_id);
      text = <>{d.status === 'emessa' ? 'Fattura creata ed emessa' : 'Bozza di fattura creata'}
        {inv ? <> · <Link to={`/fatture/${inv.id}`}>{inv.number ? `fattura ${inv.number}` : 'apri la bozza'}</Link></> : <span className="muted"> (poi eliminata)</span>}</>;
      break;
    }
    default: text = ev.type;
  }
  return (
    <li className={`timeline__item timeline__item--${ev.type}`}>
      <span className="timeline__dot" aria-hidden="true" />
      <div>
        <p>{text}</p>
        {ev.type === 'email_sent' && d.body && <details><summary>Testo inviato</summary><p className="prewrap small">{d.body}</p></details>}
        <small className="muted">{who ? `${who} · ` : ''}{formatDateTime(ev.created_at)}</small>
      </div>
    </li>
  );
}

function ReplyDialog({ open, onClose, req, items, onSent }: { open: boolean; onClose: () => void; req: RequestRow; items: RequestItem[]; onSent: (markQuote: boolean) => void }) {
  const toast = useToast();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [markQuote, setMarkQuote] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSubject(`Richiesta ${req.number} — Imperial Performance`);
    setMessage([`Buongiorno ${req.customer_name},`, '', `grazie per la richiesta ${req.number}.`, '',
      ...items.map((it) => `- ${it.quantity} × ${it.product_name}${it.variant_label ? ` (${it.variant_label})` : ''}`), '', '', 'Cordiali saluti', 'Imperial Performance'].join('\n'));
    setMarkQuote(true);
  }, [open, req, items]);

  async function send() {
    setBusy(true);
    try {
      await apiFetch('/api/admin/email', { method: 'POST', body: { request_id: req.id, subject, message } });
      toast.success('Email inviata', `A ${req.email}`);
      onSent(markQuote);
    } catch (e) {
      toast.error('Email non inviata', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="lg" title="Rispondi al cliente" description={`A: ${req.customer_name} <${req.email}>`}
      footer={<>
        <label className="check-inline"><input type="checkbox" checked={markQuote} onChange={(e) => setMarkQuote(e.target.checked)} />Segna come «Preventivo inviato»</label>
        <span className="spacer" />
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>Annulla</button>
        <button className="btn btn--primary" onClick={send} disabled={busy || subject.trim().length < 3 || message.trim().length < 5}>{busy ? <Spinner size={15} /> : <Send size={15} />}Invia</button>
      </>}>
      <div className="stack">
        <Field label="Oggetto" htmlFor="r-subj"><input id="r-subj" className="input" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Messaggio" htmlFor="r-msg" hint="Il messaggio viene salvato nella cronologia della richiesta."><textarea id="r-msg" className="input" rows={12} value={message} maxLength={10000} onChange={(e) => setMessage(e.target.value)} /></Field>
        {!items.length && <p className="muted small"><Package size={13} /> Nessun prodotto nella richiesta.</p>}
      </div>
    </Modal>
  );
}
