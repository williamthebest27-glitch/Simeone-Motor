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
import { t, tp, tx, uiLang } from '../../lib/i18n';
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
    if (!r.data) { setError(t('Richiesta non trovata: potrebbe essere stata eliminata.')); return; }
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
    const m = mailCliente(req.locale);
    const subject = m.subject(req.number);
    const body = [
      m.hello(req.customer_name), '',
      m.thanks(req.number), '',
      m.items,
      ...items.map((it) => `- ${it.quantity} × ${it.product_name}${it.variant_label ? ` (${it.variant_label})` : ''}${it.sku ? ` [${it.sku}]` : ''}`),
      '', '', m.bye, 'Imperial Performance'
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
    toast.success(t('Stato: {stato}', { stato: REQUEST_STATUS[next] }));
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
    toast.success(t('Nota aggiunta'), t('Visibile solo nel pannello.'));
    void load();
  }

  async function deleteNote(n: RequestNote) {
    const ok = await confirm({ title: t('Eliminare la nota?'), text: t('La nota verrà eliminata definitivamente.'), confirmLabel: t('Elimina'), danger: true });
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
      title: open.length ? t('Creare un\'altra fattura?') : t('Creare la fattura?'),
      text: <>
        {open.length > 0 && <>{tx('Questa richiesta ha già <b>{elenco}</b>.', {
          elenco: open.map((f) => (f.number
            ? t('la fattura {n} ({stato})', { n: f.number, stato: INVOICE_STATUS[displayStatus(f)].toLowerCase() })
            : t('una bozza di fattura'))).join(', ')
        })}<br /><br /></>}
        {knownClient
          ? tx('Viene preparata una <b>bozza</b> per <b>{cliente}</b>, già in anagrafica con questa email, con {prodotti} ({pezzi}).', {
            cliente: knownClient.name, prodotti: tp(items.length, 'il prodotto richiesto', 'i {n} prodotti richiesti'), pezzi: tp(pieces, '1 pezzo', '{n} pezzi')
          })
          : tx('Viene preparata una <b>bozza</b> per <b>{cliente}</b>, che viene aggiunto ai clienti, con {prodotti} ({pezzi}).', {
            cliente: req!.customer_name, prodotti: tp(items.length, 'il prodotto richiesto', 'i {n} prodotti richiesti'), pezzi: tp(pieces, '1 pezzo', '{n} pezzi')
          })}
        {' '}{t('Prezzi: quelli visti dal cliente sul sito, con l\'IVA scorporata.')}
        {noPrice > 0 && <> {noPrice === 1
          ? tx('<b>1 prodotto è senza prezzo</b>: lo inserisci tu.')
          : tx('<b>{n} prodotti sono senza prezzo</b>: lo inserisci tu.', { n: noPrice })}</>}
        <br /><br />{t('Prima di emetterla puoi cambiare tutto; finché è una bozza si può anche eliminare.')}
      </>,
      confirmLabel: t('Crea bozza')
    });
    if (!ok) return;
    setCreatingInvoice(true);
    const { data, error: err } = await sb().rpc('create_invoice_from_request', { p_request_id: req!.id, p_lang: uiLang() });
    setCreatingInvoice(false);
    if (err) return toast.error(t('Fattura non creata'), errorMessage(err));
    toast.success(t('Bozza di fattura creata'), t('Controlla righe e prezzi, poi emettila.'));
    nav(`/fatture/${data as string}`);
  }

  async function remove() {
    const ok = await confirm({
      title: t('Eliminare la richiesta?'),
      text: tx('La richiesta <b>{numero}</b> di {cliente} verrà eliminata con note e cronologia. Non si può annullare. Per chiuderla mantenendo lo storico usa lo stato <b>{annullata}</b>.', {
        numero: req!.number, cliente: req!.customer_name, annullata: REQUEST_STATUS.cancelled
      }),
      confirmLabel: t('Elimina definitivamente'), danger: true
    });
    if (!ok) return;
    const { error: err } = await sb().from('requests').delete().eq('id', req!.id);
    if (err) return toast.error(err);
    toast.success(t('Richiesta eliminata'));
    window.dispatchEvent(new Event('sm:requests-changed'));
    nav('/richieste', { replace: true });
  }

  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(done); } catch { toast.error(t('Copia non riuscita')); }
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
          <Link to="/richieste" className="back"><ArrowLeft size={15} />{t('Richieste')}</Link>
          <h1 className="row-gap"><span className="mono">{req.number}</span><RequestBadge status={req.status} /></h1>
          <p>{t('Ricevuta {quando} · {data}', { quando: timeAgo(req.created_at), data: formatDateTime(req.created_at) })}{req.closed_at && ` · ${t('chiusa il {data}', { data: formatDateTime(req.closed_at) })}`}</p>
        </div>
        <div className="page-head__actions">
          <button className="btn" onClick={() => void createInvoice()} disabled={creatingInvoice || !items.length}
            title={items.length ? t('Bozza di fattura con il cliente e i prodotti di questa richiesta') : t('La richiesta non ha prodotti')}>
            {creatingInvoice ? <Spinner size={15} /> : <FilePlus size={15} />}{t('Crea fattura')}</button>
          <button className="btn" onClick={openMail}><MailOpen size={15} />{t('Apri nel programma di posta')}</button>
          <button className="btn btn--primary" onClick={() => setReplyOpen(true)} disabled={!emailCfg.clienti}
            title={emailCfg.clienti ? undefined : t('Disponibile quando il dominio email è configurato')}><Send size={15} />{t('Rispondi via email')}</button>
        </div>
      </div>
      {!emailCfg.clienti && (
        <div className="notice"><CircleAlert size={16} /><span>{tx('L\'invio diretto dal pannello si attiva quando configuri un dominio email (Resend). Per ora usa <b>{pulsante}</b>: il messaggio è già precompilato.', { pulsante: t('Apri nel programma di posta') })}</span></div>
      )}

      <div className="editor__grid">
        <div className="editor__main">
          <section className="card">
            <header className="card__head"><h2>{t('Prodotti richiesti')}</h2><span className="muted">{tp(items.reduce((s, i) => s + i.quantity, 0), '1 pezzo', '{n} pezzi')}</span></header>
            <div className="table-wrap table-wrap--flat">
              <table className="table table--cards">
                <thead><tr><th>{t('Prodotto')}</th><th className="hide-sm">{t('Codice')}</th><th className="num">{t('Q.tà')}</th><th className="num">{t('Prezzo listino')}</th></tr></thead>
                <tbody>
                  {items.map((it) => {
                    const p = it.product_id ? slugs[it.product_id] : null;
                    return (
                      <tr key={it.id}>
                        <td className="col-main">
                          <b className="block">{it.product_id ? <Link to={`/prodotti/${it.product_id}`}>{it.product_name}</Link> : it.product_name}</b>
                          <small className="muted">{it.variant_label || t('Misura da definire con il cliente')}</small>
                          {!it.product_id && <small className="muted block">{t('Prodotto non più presente nel catalogo')}</small>}
                          {p?.status === 'published' && <a className="muted-link small block" href={productPath(uiLang(), p.slug)} target="_blank" rel="noreferrer">{t('Pagina sul sito')} <ExternalLink size={11} /></a>}
                        </td>
                        <td className="hide-sm mono">{it.sku || '—'}</td>
                        <td className="num strong col-inline" data-label={t('Q.tà')}>{it.quantity}</td>
                        <td className="num col-inline">{it.unit_price != null ? <>
                          {formatPrice(it.unit_price, it.currency || 'CHF')}
                          {it.quantity > 1 && <small className="muted block">{t('tot. {importo}', { importo: formatPrice(Number(it.unit_price) * it.quantity, it.currency || 'CHF') })}</small>}
                          {shownPrice(it) && <small className="muted block" title={t('Prezzo mostrato al cliente sul sito, convertito con il cambio del giorno')}>{t('visto: {prezzo}', { prezzo: formatPrice(shownPrice(it)!.price, shownPrice(it)!.cur) })}</small>}
                        </> : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
                {total > 0 && <tfoot><tr><td colSpan={2} className="hide-sm" /><td className="num muted">{t('Totale indicativo')}</td><td className="num strong">{formatPrice(total, currency)}{converted != null && <small className="muted block">{t('visto: {prezzo}', { prezzo: formatPrice(converted, req.display_currency!) })}</small>}</td></tr></tfoot>}
              </table>
            </div>
            <p className="card__foot muted small">{t('Prezzi di listino al momento della richiesta: servono come riferimento per il preventivo.')}{req.display_currency && req.exchange_rate && items.some((it) => shownPrice(it)) ? ` ${t('«Visto» = prezzo mostrato al cliente in {valuta} (cambio BCE 1 EUR = {cambio} CHF).', { valuta: req.display_currency, cambio: Number(req.exchange_rate).toFixed(4) })}` : ''}</p>
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Messaggio del cliente')}</h2></header>
            <div className="card__body">
              {req.message ? <p className="prewrap">{req.message}</p> : <p className="muted">{t('Nessun messaggio.')}</p>}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2><StickyNote size={17} />{t('Note interne')}</h2><span className="lock"><Lock size={13} />{t('Mai visibili al cliente')}</span></header>
            <div className="card__body stack">
              <div className="note-new">
                <textarea className="input" rows={3} placeholder={t('Aggiungi una nota per il team (es. disponibilità verificata col fornitore)…')} value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} aria-label={t('Nuova nota interna')}
                  onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void addNote(); }} />
                <button className="btn btn--sm" onClick={addNote} disabled={!note.trim() || savingNote}>{savingNote ? <Spinner size={14} /> : null}{t('Aggiungi nota')}</button>
              </div>
              {notes.length ? (
                <ul className="notes">
                  {notes.map((n) => (
                    <li key={n.id}>
                      <div className="notes__head">
                        <b>{n.author_id ? names[n.author_id] || t('Utente rimosso') : t('Utente rimosso')}</b>
                        <small title={formatDateTime(n.created_at)}>{timeAgo(n.created_at)}</small>
                        {n.author_id === admin?.user_id && <button className="icon-btn icon-btn--sm" onClick={() => void deleteNote(n)} aria-label={t('Elimina nota')}><Trash2 size={14} /></button>}
                      </div>
                      <p className="prewrap">{n.body}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted small">{t('Nessuna nota.')}</p>}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2><History size={17} />{t('Cronologia')}</h2></header>
            <div className="card__body">
              <ul className="timeline">
                {events.map((ev) => <TimelineItem key={ev.id} ev={ev} names={names} invoices={invoices} />)}
              </ul>
            </div>
          </section>
        </div>

        <aside className="editor__side">
          <section className="card">
            <header className="card__head"><h2>{t('Stato')}</h2>{savingStatus && <Spinner size={15} />}</header>
            <div className="card__body">
              <div className="status-list" role="radiogroup" aria-label={t('Stato della richiesta')}>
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
              <header className="card__head"><h2><FileText size={16} />{invoices.length === 1 ? t('Fattura') : t('Fatture')}</h2></header>
              <div className="card__body">
                <ul className="paylist">
                  {invoices.map((f) => (
                    <li key={f.id}>
                      <div>
                        <Link to={`/fatture/${f.id}`}><b>{f.number ? t('Fattura {n}', { n: f.number }) : t('Bozza di fattura')}</b></Link>
                        <small className="muted">{formatMoney(f.total_amount, f.currency)}{f.status === 'emessa' && f.due_date ? ` · ${t('scade il {data}', { data: formatDay(f.due_date) })}` : ` · ${t('creata il {data}', { data: formatDay(f.created_at) })}`}</small>
                      </div>
                      <InvoiceBadge status={displayStatus(f)} />
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          <section className="card">
            <header className="card__head"><h2>{t('Cliente')}</h2></header>
            <div className="card__body">
              <dl className="meta">
                <div><dt>{t('Nome')}</dt><dd className="strong">{req.customer_name}</dd></div>
                <div><dt>{t('Email')}</dt><dd className="row-gap"><a href={`mailto:${req.email}`}><Mail size={13} /> {req.email}</a><button className="icon-btn icon-btn--sm" onClick={() => void copy(req.email, t('Indirizzo email copiato'))} aria-label={t('Copia email')}><Copy size={13} /></button></dd></div>
                <div><dt>{t('Telefono')}</dt><dd>{req.phone ? <span className="row-gap"><a href={`tel:${req.phone.replace(/\s+/g, '')}`}><Phone size={13} /> {req.phone}</a><button className="icon-btn icon-btn--sm" onClick={() => void copy(req.phone!, t('Numero di telefono copiato'))} aria-label={t('Copia telefono')}><Copy size={13} /></button></span> : <span className="muted">{t('Non indicato')}</span>}</dd></div>
                <div><dt>{t('Lingua')}</dt><dd>{LANG_NAME[req.locale] || req.locale}{req.locale !== 'it' && <small className="muted block">{t('Le email automatiche al cliente partono in questa lingua.')}</small>}</dd></div>
                {req.display_currency && <div><dt>{t('Valuta sul sito')}</dt><dd>{req.display_currency}{req.exchange_rate && <small className="muted block">{t('Cambio del giorno: 1 EUR = {cambio} CHF', { cambio: Number(req.exchange_rate).toFixed(4) })}</small>}</dd></div>}
                <div><dt>{t('Consenso privacy')}</dt><dd>{formatDateTime(req.privacy_consent_at)}</dd></div>
                {req.source_url && <div><dt>{t('Inviata dalla pagina')}</dt><dd><a className="muted-link small" href={req.source_url} target="_blank" rel="noreferrer">{req.source_url.replace(/^https?:\/\/[^/]+/, '') || '/'}</a></dd></div>}
              </dl>
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Avvisi email')}</h2></header>
            <div className="card__body small">
              <p className="row-gap">{emailCfg.notifiche ? '✓' : '—'} {t('Avviso all\'officina per le nuove richieste')}</p>
              <p className="row-gap">{emailCfg.clienti ? '✓' : '—'} {t('Conferma di ricezione al cliente')}</p>
              {!emailCfg.notifiche && <p className="muted">{t('Servizio email non ancora configurato.')}</p>}
            </div>
          </section>

          {isOwner && (
            <section className="card card--danger">
              <header className="card__head"><h2>{t('Zona pericolosa')}</h2></header>
              <div className="card__body stack">
                <button className="btn btn--danger-ghost" onClick={remove}><Trash2 size={15} />{t('Elimina richiesta')}</button>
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
  const who = ev.actor_id ? names[ev.actor_id] || t('Utente rimosso') : null;
  const d = ev.data as Record<string, string>;
  let text: ReactNode;
  switch (ev.type) {
    case 'created': text = t('Richiesta ricevuta dal sito'); break;
    case 'status_changed': text = tx('Stato: {da} → <b>{a}</b>', { da: REQUEST_STATUS[d.from as RequestStatus] || d.from, a: REQUEST_STATUS[d.to as RequestStatus] || d.to }); break;
    case 'note_added': text = t('Nota interna aggiunta'); break;
    case 'note_deleted': text = t('Nota interna eliminata'); break;
    case 'notification_sent': text = t('Avviso email inviato all\'officina'); break;
    case 'confirmation_sent': text = t('Conferma di ricezione inviata a {email}', { email: d.to ?? '' }); break;
    case 'email_sent': text = t('Email inviata al cliente: «{oggetto}»', { oggetto: d.subject ?? '' }); break;
    case 'email_failed': text = t('Email non inviata ({tipo}): {errore}', {
      tipo: d.kind === 'notification' ? t('avviso officina') : d.kind === 'confirmation' ? t('conferma cliente') : t('risposta'), errore: d.error ?? ''
    }); break;
    case 'mailto_opened': text = t('Risposta aperta nel programma di posta'); break;
    case 'invoice_created': {
      const inv = invoices.find((f) => f.id === d.invoice_id);
      text = <>{d.status === 'emessa' ? t('Fattura creata ed emessa') : t('Bozza di fattura creata')}
        {inv ? <> · <Link to={`/fatture/${inv.id}`}>{inv.number ? t('fattura {n}', { n: inv.number }) : t('apri la bozza')}</Link></> : <span className="muted"> {t('(poi eliminata)')}</span>}</>;
      break;
    }
    default: text = ev.type;
  }
  return (
    <li className={`timeline__item timeline__item--${ev.type}`}>
      <span className="timeline__dot" aria-hidden="true" />
      <div>
        <p>{text}</p>
        {ev.type === 'email_sent' && d.body && <details><summary>{t('Testo inviato')}</summary><p className="prewrap small">{d.body}</p></details>}
        <small className="muted">{who ? `${who} · ` : ''}{formatDateTime(ev.created_at)}</small>
      </div>
    </li>
  );
}

/* Testo di partenza delle risposte al cliente: nella lingua in cui il cliente
   ha scritto la richiesta (req.locale), non in quella del pannello. */
function mailCliente(locale: string) {
  switch (locale) {
    case 'de': return { subject: (n: string) => `Anfrage ${n} — Imperial Performance`, hello: (c: string) => `Guten Tag ${c}`, thanks: (n: string) => `Vielen Dank für Ihre Anfrage ${n}.`, items: 'Angefragte Produkte:', bye: 'Freundliche Grüsse' };
    case 'fr': return { subject: (n: string) => `Demande ${n} — Imperial Performance`, hello: (c: string) => `Bonjour ${c},`, thanks: (n: string) => `Merci pour votre demande ${n}.`, items: 'Produits demandés :', bye: 'Meilleures salutations' };
    case 'en': return { subject: (n: string) => `Request ${n} — Imperial Performance`, hello: (c: string) => `Hello ${c},`, thanks: (n: string) => `Thank you for your request ${n}.`, items: 'Requested products:', bye: 'Kind regards' };
    default: return { subject: (n: string) => `Richiesta ${n} — Imperial Performance`, hello: (c: string) => `Buongiorno ${c},`, thanks: (n: string) => `grazie per la richiesta ${n}.`, items: 'Prodotti richiesti:', bye: 'Cordiali saluti' };
  }
}

function ReplyDialog({ open, onClose, req, items, onSent }: { open: boolean; onClose: () => void; req: RequestRow; items: RequestItem[]; onSent: (markQuote: boolean) => void }) {
  const toast = useToast();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [markQuote, setMarkQuote] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const m = mailCliente(req.locale);
    setSubject(m.subject(req.number));
    setMessage([m.hello(req.customer_name), '', m.thanks(req.number), '',
      ...items.map((it) => `- ${it.quantity} × ${it.product_name}${it.variant_label ? ` (${it.variant_label})` : ''}`), '', '', m.bye, 'Imperial Performance'].join('\n'));
    setMarkQuote(true);
  }, [open, req, items]);

  async function send() {
    setBusy(true);
    try {
      await apiFetch('/api/admin/email', { method: 'POST', body: { request_id: req.id, subject, message } });
      toast.success(t('Email inviata'), t('A {email}', { email: req.email }));
      onSent(markQuote);
    } catch (e) {
      toast.error(t('Email non inviata'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="lg" title={t('Rispondi al cliente')} description={t('A: {nome} <{email}>', { nome: req.customer_name, email: req.email })}
      footer={<>
        <label className="check-inline"><input type="checkbox" checked={markQuote} onChange={(e) => setMarkQuote(e.target.checked)} />{t('Segna come «{stato}»', { stato: REQUEST_STATUS.quote_sent })}</label>
        <span className="spacer" />
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        <button className="btn btn--primary" onClick={send} disabled={busy || subject.trim().length < 3 || message.trim().length < 5}>{busy ? <Spinner size={15} /> : <Send size={15} />}{t('Invia')}</button>
      </>}>
      <div className="stack">
        <Field label={t('Oggetto')} htmlFor="r-subj"><input id="r-subj" className="input" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label={t('Messaggio')} htmlFor="r-msg" hint={t('Il messaggio viene salvato nella cronologia della richiesta.')}><textarea id="r-msg" className="input" rows={12} value={message} maxLength={10000} onChange={(e) => setMessage(e.target.value)} /></Field>
        {!items.length && <p className="muted small"><Package size={13} /> {t('Nessun prodotto nella richiesta.')}</p>}
      </div>
    </Modal>
  );
}
