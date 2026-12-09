import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Ban, CircleAlert, Copy, Lock, Pencil, Percent, Plus, Printer, QrCode, RotateCcw, Save, Send, Trash2, UserPlus, Wallet
} from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { errorMessage } from '../../lib/errors';
import {
  addDaysIso, addressLines, checkLine, computeTotals, CURRENCIES, DEFAULT_DUE_DAYS, DEFAULT_VAT, draftToLines, formatDay,
  formatMoney, formatRate, hasDiscount, lineAmount, lineToDraft, parseScaled, PAYMENT_METHOD, todayIso,
  type Client, type Currency, type Invoice, type InvoiceCustomer, type InvoiceOverview, type InvoiceSettings, type LineDraft, type Payment
} from '../../lib/fatture';
import { isSwissCustomer, qrBillPossible } from '../../lib/qrfattura';
import { t, tp, tx } from '../../lib/i18n';
import { ErrorState, Field, PageLoader, Spinner } from '../../ui/kit';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { InvoiceBadge } from '../../ui/gestionale';
import { ClientDialog } from '../clients/ClientDialog';
import { PaymentDialog } from '../payments/PaymentDialog';
import { BillingSettingsDialog, billingIncomplete } from './BillingSettingsDialog';

interface FormState {
  client_id: string;
  currency: Currency;
  issue_date: string;
  due_date: string;
  notes: string;
  lines: LineDraft[];
  /** richiesta d'acquisto collegata (le copie la ereditano; finché è bozza si può scollegare) */
  request_id: string | null;
}

const emptyLine = (vat: number): LineDraft => ({ description: '', quantity: '1', unit_price: '', vat_rate: String(vat), discount: '' });

export function InvoiceEditor() {
  const { id } = useParams();
  const isNew = !id;
  const [params] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { isOwner } = useAuth();

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [overview, setOverview] = useState<InvoiceOverview | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [settings, setSettings] = useState<InvoiceSettings>({});
  const [form, setForm] = useState<FormState | null>(null);
  const snapshot = useRef('');
  /** uscita voluta (dopo un salvataggio o un'eliminazione): niente avviso */
  const leaving = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [clientDialog, setClientDialog] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [payDialog, setPayDialog] = useState<{ payment?: Payment } | null>(null);
  /** numero della richiesta collegata, per il link */
  const [requestNumber, setRequestNumber] = useState<string | null>(null);
  /** «Sconto su tutte le righe» */
  const [bulkDiscount, setBulkDiscount] = useState('');

  const vatDefault = settings.iva_predefinita ?? DEFAULT_VAT;

  const load = useCallback(async () => {
    setError(null);
    const fromId = isNew ? params.get('da') : id;
    const [c, s, inv, ov, pay] = await Promise.all([
      sb().from('clients').select('*').order('name').limit(2000),
      sb().from('invoice_settings').select('data').maybeSingle(),
      fromId ? sb().from('invoices').select('*').eq('id', fromId).maybeSingle() : Promise.resolve({ data: null, error: null }),
      !isNew ? sb().from('invoice_overview').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      !isNew ? sb().from('payments').select('*').eq('invoice_id', id).order('paid_on').order('created_at') : Promise.resolve({ data: [], error: null })
    ]);
    const err = c.error || s.error || inv.error || ov.error || pay.error;
    if (err) { setError(errorMessage(err)); return; }
    const st = ((s.data as { data: InvoiceSettings } | null)?.data || {}) as InvoiceSettings;
    setClients((c.data || []) as Client[]);
    setSettings(st);
    const src = inv.data as Invoice | null;
    if (!isNew && !src) { setError(t('Fattura non trovata: potrebbe essere stata eliminata.')); return; }
    const today = todayIso();
    const dueDays = st.scadenza_giorni ?? DEFAULT_DUE_DAYS;
    let f: FormState;
    if (!isNew && src) {
      f = {
        client_id: src.client_id, currency: src.currency, issue_date: src.issue_date || '', due_date: src.due_date || '', notes: src.notes,
        lines: src.lines.length ? src.lines.map(lineToDraft) : [emptyLine(st.iva_predefinita ?? DEFAULT_VAT)],
        request_id: src.request_id
      };
      setInvoice(src);
      setOverview(ov.data as InvoiceOverview);
      setPayments((pay.data || []) as Payment[]);
    } else {
      // nuova: vuota, per un cliente (?cliente=) o copiata da un'altra (?da=)
      f = {
        client_id: src?.client_id || params.get('cliente') || '',
        currency: src?.currency || st.valuta || 'CHF',
        issue_date: today,
        due_date: dueDays > 0 ? addDaysIso(today, dueDays) : '',
        notes: src?.notes || '',
        lines: src?.lines.length ? src.lines.map(lineToDraft) : [emptyLine(st.iva_predefinita ?? DEFAULT_VAT)],
        request_id: src?.request_id || null
      };
      setInvoice(null);
      setOverview(null);
      setPayments([]);
    }
    let reqNumber: string | null = null;
    if (f.request_id) {
      const rq = await sb().from('requests').select('number').eq('id', f.request_id).maybeSingle();
      reqNumber = (rq.data as { number: string } | null)?.number || null;
    }
    setRequestNumber(reqNumber);
    setForm(f);
    snapshot.current = JSON.stringify(f);
    leaving.current = false;
    setShowErrors(false);
  }, [id, isNew, params]);

  useEffect(() => { void load(); }, [load]);

  const status = invoice?.status;
  const canEditAll = isNew || status === 'bozza';
  const canEditContent = canEditAll || status === 'emessa';
  const dirty = !!form && JSON.stringify(form) !== snapshot.current;

  /* ---------- protezione modifiche non salvate ---------- */
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !leaving.current && dirty && !saving && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ title: t('Uscire senza salvare?'), text: t('Hai modifiche non salvate alla fattura: andranno perse.'), confirmLabel: t('Esci senza salvare'), danger: true })
      .then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const totals = useMemo(() => computeTotals(form?.lines || []), [form?.lines]);
  const client = clients.find((c) => c.id === form?.client_id) || null;

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!form) return <PageLoader />;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((p) => (p ? { ...p, [k]: v } : p));
  const setLine = (i: number, k: keyof LineDraft, v: string) =>
    setForm((p) => (p ? { ...p, lines: p.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) } : p));
  const addLine = () => setForm((p) => (p ? { ...p, lines: [...p.lines, emptyLine(vatDefault)] } : p));
  const removeLine = (i: number) => setForm((p) => (p ? { ...p, lines: p.lines.length > 1 ? p.lines.filter((_, j) => j !== i) : [emptyLine(vatDefault)] } : p));
  /** Stesso sconto % su tutte le righe con prezzo positivo (le righe di sconto in importo, negative, restano come sono). */
  const applyDiscountToAll = () => {
    const raw = bulkDiscount.trim();
    const d = raw === '' ? 0n : parseScaled(raw, 2);
    if (d === null || d < 0n || d > 10000n) { toast.error(t('Sconto non valido'), t('Scrivi una percentuale da 0 a 100.')); return; }
    const value = d === 0n ? '' : raw.replace(',', '.');
    const eligible = (l: LineDraft) => !!l.description.trim() && (parseScaled(l.unit_price || '0', 2) ?? 0n) > 0n;
    if (!form?.lines.some(eligible)) { toast.info(t('Nessuna riga da scontare'), t('Servono righe con descrizione e prezzo.')); return; }
    setForm((p) => (p ? { ...p, lines: p.lines.map((l) => (eligible(l) ? { ...l, discount: value } : l)) } : p));
    toast.success(d === 0n ? t('Sconti tolti da tutte le righe') : t('Sconto del {n}% su tutte le righe', { n: value }));
    setBulkDiscount('');
  };

  // righe compilate (una riga del tutto vuota si ignora)
  const filled = form.lines.filter((l) => l.description.trim() || l.unit_price.trim());
  const lineErrors = form.lines.map((l) => (l.description.trim() || l.unit_price.trim() ? checkLine(l).error || null : null));
  const problems: string[] = [];
  if (!form.client_id) problems.push(t('Scegli il cliente.'));
  if (!filled.length) problems.push(t('Aggiungi almeno una riga.'));
  if (lineErrors.some(Boolean)) problems.push(t('Correggi le righe segnate in rosso.'));
  if (form.due_date && form.issue_date && form.due_date < form.issue_date) problems.push(t('La scadenza è prima della data di emissione.'));
  if (totals.total < 0) problems.push(t('Il totale non può essere negativo.'));
  // righe arrivate dalla richiesta senza prezzo (prodotti «prezzo su richiesta»)
  const zeroPrice = form.request_id && canEditAll
    ? form.lines.filter((l) => l.description.trim() && parseScaled(l.unit_price || '0', 2) === 0n).length : 0;

  async function save(emit = false) {
    if (!form) return;
    setShowErrors(true);
    if (problems.length) { toast.error(t('Fattura non salvata'), problems[0]); return; }
    if (emit && totals.total <= 0) { toast.error(t('Fattura non emessa'), t('Il totale deve essere maggiore di zero.')); return; }
    if (emit) {
      const incompleto = billingIncomplete(settings);
      const ok = await confirm({
        title: t('Emettere la fattura?'),
        text: <>
          {tx('La fattura riceve il <b>prossimo numero progressivo</b> del {anno}, con data di emissione <b>{data}</b>.', {
            anno: form.issue_date ? form.issue_date.slice(0, 4) : new Date().getFullYear(), data: formatDay(form.issue_date || todayIso())
          })}
          {' '}{t('Dopo l\'emissione numero, data, cliente e valuta non si cambiano più e la fattura non si elimina: si può solo annullare.')}
          {incompleto && <><br /><br />{tx('<b>Attenzione:</b> i dati di fatturazione (intestazione, IBAN) non sono completi e la fattura verrebbe emessa senza.')}</>}
        </>,
        confirmLabel: t('Emetti fattura')
      });
      if (!ok) return;
    }
    setSaving(true);
    const lines = draftToLines(form.lines);
    let res;
    if (isNew) {
      res = await sb().from('invoices').insert({
        client_id: form.client_id, currency: form.currency, issue_date: form.issue_date || null, due_date: form.due_date || null,
        notes: form.notes.trim(), lines, status: emit ? 'emessa' : 'bozza', request_id: form.request_id
      }).select('id, number').single();
    } else if (status === 'bozza') {
      res = await sb().from('invoices').update({
        client_id: form.client_id, currency: form.currency, issue_date: form.issue_date || null, due_date: form.due_date || null,
        notes: form.notes.trim(), lines, status: emit ? 'emessa' : 'bozza', request_id: form.request_id
      }).eq('id', invoice!.id).select('id, number').single();
    } else {
      // emessa: si correggono righe, scadenza e note
      res = await sb().from('invoices').update({ lines, due_date: form.due_date || null, notes: form.notes.trim() })
        .eq('id', invoice!.id).select('id, number').single();
    }
    setSaving(false);
    if (res.error) { toast.error(t('Fattura non salvata'), errorMessage(res.error)); return; }
    const saved = res.data as { id: string; number: string | null };
    toast.success(emit ? t('Fattura {n} emessa', { n: saved.number || '' }) : isNew ? t('Bozza salvata') : t('Fattura salvata'),
      emit ? t('Ora puoi stamparla o salvarla in PDF.') : undefined);
    snapshot.current = JSON.stringify(form);
    if (isNew) { leaving.current = true; nav(`/fatture/${saved.id}`, { replace: true }); }
    else void load();
  }

  async function removeDraft() {
    const ok = await confirm({ title: t('Eliminare la bozza?'), text: t('La bozza non ha ancora un numero: eliminarla non lascia buchi nella numerazione. Non si può annullare.'), confirmLabel: t('Elimina bozza'), danger: true });
    if (!ok) return;
    const { error: err } = await sb().from('invoices').delete().eq('id', invoice!.id);
    if (err) return toast.error(err);
    leaving.current = true;
    toast.success(t('Bozza eliminata'));
    nav('/fatture', { replace: true });
  }

  async function cancelInvoice() {
    const ok = await confirm({
      title: t('Annullare la fattura {n}?', { n: invoice!.number || '' }),
      text: t('Resta in elenco con il suo numero, segnata come annullata, e non si potrà più modificare. Se serve una fattura corretta, duplicala.'),
      confirmLabel: t('Annulla la fattura'), danger: true
    });
    if (!ok) return;
    const { error: err } = await sb().from('invoices').update({ status: 'annullata' }).eq('id', invoice!.id);
    if (err) return toast.error(err);
    toast.success(t('Fattura {n} annullata', { n: invoice!.number || '' }));
    void load();
  }

  async function removePayment(p: Payment) {
    const ok = await confirm({
      title: t('Eliminare il pagamento?'),
      text: tx('Il pagamento di <b>{importo}</b> del {data} verrà eliminato e il saldo della fattura ricalcolato.', { importo: formatMoney(p.amount, invoice!.currency), data: formatDay(p.paid_on) }),
      confirmLabel: t('Elimina pagamento'), danger: true
    });
    if (!ok) return;
    const { error: err } = await sb().from('payments').delete().eq('id', p.id);
    if (err) return toast.error(err);
    toast.success(t('Pagamento eliminato'));
    void load();
  }

  const customer: InvoiceCustomer | null = invoice && invoice.status !== 'bozza' ? invoice.customer : client;
  const showTotals = canEditContent ? totals : {
    ...computeTotals(invoice!.lines.map(lineToDraft)),
    net: Number(invoice!.net_amount), vat: Number(invoice!.vat_amount), total: Number(invoice!.total_amount),
    groups: (invoice!.vat_breakdown || []).map((g) => ({ rate: Number(g.rate), net: Number(g.net), vat: Number(g.vat) }))
  };
  // QR-fattura: solo per clienti in Svizzera; i dati del conto sono quelli copiati all'emissione
  const swiss = isSwissCustomer(customer);
  const qrCheck = swiss ? qrBillPossible(invoice && invoice.status !== 'bozza' ? invoice.issuer || {} : settings) : null;
  const title = isNew ? (params.get('da') ? t('Nuova fattura (copia)') : t('Nuova fattura')) : invoice!.number ? t('Fattura {n}', { n: invoice!.number }) : t('Bozza di fattura');

  return (
    <>
      <div className="page-head">
        <div className="page-head__txt">
          <Link to="/fatture" className="back"><ArrowLeft size={15} />{t('Fatture')}</Link>
          <h1 className="row-gap">{title}{overview && <InvoiceBadge status={overview.display_status} partial={Number(overview.paid_amount) > 0} />}</h1>
          <p>
            {isNew ? t('Il numero lo assegna il database quando emetti la fattura: finché è una bozza puoi cambiarla o eliminarla.')
              : status === 'bozza' ? t('Bozza: nessun numero finché non la emetti.')
              : [
                t('Emessa il {data}', { data: formatDay(invoice!.issue_date) }),
                invoice!.due_date && t('scadenza {data}', { data: formatDay(invoice!.due_date) }),
                invoice!.paid_at && t('pagata il {data}', { data: formatDay(invoice!.paid_at) })
              ].filter(Boolean).join(' · ')}
            {dirty && <span className="unsaved"> · {t('Modifiche non salvate')}</span>}
          </p>
        </div>
        <div className="page-head__actions">
          {!isNew && <a className="btn" href={`/admin/fatture/${invoice!.id}/stampa`} target="_blank" rel="noreferrer"
            onClick={(e) => { if (dirty) { e.preventDefault(); toast.info(t('Salva prima le modifiche'), t('La stampa mostra la fattura salvata.')); } }}><Printer size={15} />{t('Stampa / PDF')}</a>}
          {!isNew && <Link className="btn" to={`/fatture/nuova?da=${invoice!.id}`}><Copy size={15} />{t('Duplica')}</Link>}
          {(status === 'emessa' || status === 'pagata') && <Link className="btn" to={`/resi/nuovo?cliente=${invoice!.client_id}&fattura=${invoice!.id}`}><RotateCcw size={15} />{t('Reso / garanzia')}</Link>}
          {canEditAll && <button className="btn" onClick={() => void save(false)} disabled={saving || (!dirty && !isNew)}>{saving ? <Spinner size={15} /> : <Save size={15} />}{t('Salva bozza')}</button>}
          {canEditAll && <button className="btn btn--primary" onClick={() => void save(true)} disabled={saving}><Send size={15} />{t('Emetti fattura')}</button>}
          {status === 'emessa' && <button className="btn btn--primary" onClick={() => void save(false)} disabled={saving || !dirty}>{saving ? <Spinner size={15} /> : <Save size={15} />}{t('Salva modifiche')}</button>}
        </div>
      </div>

      {billingIncomplete(settings) && canEditAll && (
        <div className="notice"><CircleAlert size={16} /><span>{tx('I dati di fatturazione (ragione sociale, indirizzo, IBAN) non sono completi: finiscono in testa e in fondo a ogni fattura emessa. {link}', {
          link: <button className="linklike strong" onClick={() => setBillingOpen(true)}>{t('Completali')}</button>
        })}</span></div>
      )}
      {zeroPrice > 0 && (
        <div className="notice"><CircleAlert size={16} /><span>{zeroPrice === 1
          ? tx('1 riga arrivata dalla richiesta {richiesta} <b>senza prezzo</b> (prodotti con prezzo su richiesta): inseriscilo prima di emettere la fattura.', { richiesta: requestNumber || '' })
          : tx('{n} righe arrivate dalla richiesta {richiesta} <b>senza prezzo</b> (prodotti con prezzo su richiesta): inseriscilo prima di emettere la fattura.', { n: zeroPrice, richiesta: requestNumber || '' })}</span></div>
      )}
      {status === 'annullata' && (
        <div className="notice"><Ban size={16} /><span>{t('Fattura annullata il {data}: resta in elenco con il suo numero e non si modifica più.', { data: invoice!.cancelled_at ? formatDay(invoice!.cancelled_at.slice(0, 10)) : '—' })}</span></div>
      )}
      {status === 'pagata' && (
        <div className="notice notice--ok"><Lock size={16} /><span>{t('Fattura pagata: le righe sono bloccate. Per correggerle, il titolare può eliminare i pagamenti.')}</span></div>
      )}

      <div className="editor__grid">
        <div className="editor__main">
          <section className="card">
            <header className="card__head">
              <h2>{t('Cliente')}</h2>
              {client && <Link to={`/clienti/${client.id}`} className="link-more">{t('Scheda cliente')}</Link>}
            </header>
            <div className="card__body stack">
              {canEditAll ? (
                <div className="input-group">
                  <select className={`input select${showErrors && !form.client_id ? ' is-invalid' : ''}`} value={form.client_id} onChange={(e) => set('client_id', e.target.value)} aria-label={t('Cliente')}>
                    <option value="">{clients.length ? t('Scegli il cliente…') : t('Nessun cliente: creane uno')}</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.city ? ` · ${c.city}` : ''}</option>)}
                  </select>
                  <button className="btn" type="button" onClick={() => setClientDialog(true)}><UserPlus size={15} />{t('Nuovo')}</button>
                </div>
              ) : null}
              {customer ? (
                <div className="customer">
                  <b>{customer.name}</b>
                  {customer.contact_person && <span>{t('c.a. {persona}', { persona: customer.contact_person })}</span>}
                  {addressLines(customer).map((l) => <span key={l}>{l}</span>)}
                  {customer.vat_number && <span className="muted">{t('P. IVA / UID: {n}', { n: customer.vat_number })}</span>}
                  {customer.email && <span className="muted">{customer.email}</span>}
                  {invoice && invoice.status !== 'bozza' && <small className="muted">{t('Dati copiati al momento dell\'emissione.')}</small>}
                  {canEditAll && client && !addressLines(client).length && <small className="field__error">{t('Il cliente non ha un indirizzo: completalo nella scheda.')}</small>}
                </div>
              ) : !canEditAll ? <p className="muted">—</p> : null}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Righe')}</h2><span className="muted">{tp(filled.length, '1 riga', '{n} righe')}</span></header>
            {canEditContent && status !== 'pagata' ? (
              <div className="card__body">
                <div className="lines" role="table" aria-label={t('Righe della fattura')}>
                  <div className="lines__head" role="row">
                    <span role="columnheader">{t('Descrizione')}</span>
                    <span role="columnheader" className="num">{t('Q.tà')}</span>
                    <span role="columnheader" className="num">{t('Prezzo')}</span>
                    <span role="columnheader" className="num">{t('Sconto %')}</span>
                    <span role="columnheader" className="num">{t('IVA %')}</span>
                    <span role="columnheader" className="num">{t('Importo')}</span>
                    <span />
                  </div>
                  {form.lines.map((l, i) => {
                    const chk = checkLine(l);
                    const err = showErrors ? lineErrors[i] : null;
                    return (
                      <div key={i} className={`lines__row${err ? ' is-invalid' : ''}`} role="row">
                        <input className="input" value={l.description} maxLength={500} placeholder={t('Es. Cerchio 19" BBS, montaggio, spedizione…')} aria-label={t('Descrizione riga {n}', { n: i + 1 })} onChange={(e) => setLine(i, 'description', e.target.value)} />
                        <input className="input num" inputMode="decimal" value={l.quantity} aria-label={t('Quantità riga {n}', { n: i + 1 })} onChange={(e) => setLine(i, 'quantity', e.target.value)} />
                        <input className="input num" inputMode="decimal" value={l.unit_price} placeholder="0.00" aria-label={t('Prezzo unitario riga {n}', { n: i + 1 })} onChange={(e) => setLine(i, 'unit_price', e.target.value)} />
                        <input className="input num" inputMode="decimal" value={l.discount} placeholder={t('Sconto')} aria-label={t('Sconto % riga {n}', { n: i + 1 })} onChange={(e) => setLine(i, 'discount', e.target.value)} />
                        <input className="input num" inputMode="decimal" value={l.vat_rate} aria-label={t('IVA % riga {n}', { n: i + 1 })} onChange={(e) => setLine(i, 'vat_rate', e.target.value)} />
                        <span className="num lines__amount">
                          {chk.ok ? formatMoney(Number(chk.amountCents) / 100, form.currency) : '—'}
                          {chk.ok && chk.grossCents !== chk.amountCents && <small className="muted lines__was">{formatMoney(Number(chk.grossCents) / 100, form.currency)}</small>}
                        </span>
                        <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeLine(i)} aria-label={t('Togli riga {n}', { n: i + 1 })}><Trash2 size={15} /></button>
                        {err && <small className="field__error lines__err">{err}</small>}
                      </div>
                    );
                  })}
                </div>
                <div className="lines__foot">
                  <button type="button" className="btn btn--sm" onClick={addLine}><Plus size={14} />{t('Aggiungi riga')}</button>
                  <form className="lines__bulk" onSubmit={(e) => { e.preventDefault(); applyDiscountToAll(); }}>
                    <label htmlFor="inv-bulk-discount" className="small">{t('Sconto su tutte le righe')}</label>
                    <input id="inv-bulk-discount" className="input num" inputMode="decimal" placeholder="%" value={bulkDiscount}
                      onChange={(e) => setBulkDiscount(e.target.value)} />
                    <button type="submit" className="btn btn--sm"><Percent size={14} />{t('Applica')}</button>
                  </form>
                  <small className="muted">{t('Prezzi unitari senza IVA. Sconto in % per riga; per uno sconto in importo fisso usa una riga con prezzo negativo.')}</small>
                </div>
              </div>
            ) : (
              <div className="table-wrap table-wrap--flat">
                <table className="table table--cards">
                  <thead><tr><th>{t('Descrizione')}</th><th className="num">{t('Q.tà')}</th><th className="num">{t('Prezzo')}</th>{hasDiscount(invoice!.lines) && <th className="num">{t('Sconto')}</th>}<th className="num hide-sm">{t('IVA')}</th><th className="num">{t('Importo')}</th></tr></thead>
                  <tbody>
                    {invoice!.lines.map((l, i) => (
                      <tr key={i} className="no-hover">
                        <td className="prewrap col-main">{l.description}</td>
                        <td className="num col-inline" data-label={t('Q.tà')}>{Number(l.quantity)}</td>
                        <td className="num col-inline">{formatMoney(l.unit_price, invoice!.currency)}</td>
                        {hasDiscount(invoice!.lines) && <td className="num col-inline" data-label={t('Sconto')}>{Number(l.discount) > 0 ? `−${formatRate(Number(l.discount))}` : '—'}</td>}
                        <td className="num hide-sm">{formatRate(l.vat_rate)}</td>
                        <td className="num strong col-side">{formatMoney(lineAmount(l), invoice!.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Note in fattura')}</h2><span className="muted">{t('Stampate in fondo al documento')}</span></header>
            <div className="card__body">
              {canEditContent ? (
                <textarea className="input" rows={3} value={form.notes} maxLength={2000} aria-label={t('Note in fattura')}
                  placeholder={t('Es. condizioni di pagamento, riferimento dell\'ordine, garanzia…')} onChange={(e) => set('notes', e.target.value)} />
              ) : form.notes ? <p className="prewrap">{form.notes}</p> : <p className="muted">{t('Nessuna nota.')}</p>}
            </div>
          </section>
        </div>

        <aside className="editor__side">
          <section className="card">
            <header className="card__head"><h2>{t('Documento')}</h2></header>
            <div className="card__body stack">
              <Field label={t('Numero')}>
                <div className="input input--static mono">{invoice?.number || t('Assegnato all\'emissione')}</div>
              </Field>
              {form.request_id && (
                <Field label={t('Richiesta d\'acquisto')} hint={canEditAll ? t('Prezzi della richiesta: quelli visti dal cliente sul sito, con l\'IVA scorporata.') : undefined}>
                  <div className="input input--static row-gap">
                    <Link to={`/richieste/${form.request_id}`} className="mono">{requestNumber || t('Apri la richiesta')}</Link>
                    {canEditAll && <><span className="spacer" /><button type="button" className="linklike small" onClick={() => set('request_id', null)}
                      title={t('La fattura non risulterà più legata a questa richiesta')}>{t('Scollega')}</button></>}
                  </div>
                </Field>
              )}
              <div className="grid-2-tight">
                <Field label={t('Data emissione')} htmlFor="inv-issue">
                  <input id="inv-issue" className="input" type="date" value={form.issue_date} disabled={!canEditAll}
                    onChange={(e) => set('issue_date', e.target.value)} />
                </Field>
                <Field label={t('Scadenza')} htmlFor="inv-due">
                  <input id="inv-due" className={`input${showErrors && form.due_date && form.issue_date && form.due_date < form.issue_date ? ' is-invalid' : ''}`}
                    type="date" value={form.due_date} min={form.issue_date || undefined} disabled={!canEditContent} onChange={(e) => set('due_date', e.target.value)} />
                </Field>
              </div>
              {canEditContent && (
                <div className="chips" aria-label={t('Scadenza rapida')}>
                  {[0, 10, 30, 60].map((d) => (
                    <button key={d} type="button" className="chip" onClick={() => set('due_date', addDaysIso(form.issue_date || todayIso(), d))}>
                      {d === 0 ? t('A vista') : t('{n} giorni', { n: d })}
                    </button>
                  ))}
                  {form.due_date && <button type="button" className="chip" onClick={() => set('due_date', '')}>{t('Nessuna')}</button>}
                </div>
              )}
              <Field label={t('Valuta')} htmlFor="inv-cur">
                <select id="inv-cur" className="input select" value={form.currency} disabled={!canEditAll} onChange={(e) => set('currency', e.target.value as Currency)}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              {customer && (
                <div className="qr-status">
                  <QrCode size={16} aria-hidden="true" />
                  {!swiss ? <small className="muted">{customer.country
                    ? t('QR-fattura: no, solo per clienti in Svizzera (paese del cliente: {paese}).', { paese: customer.country })
                    : t('QR-fattura: no, solo per clienti in Svizzera (paese del cliente non indicato).')}</small>
                    : qrCheck?.ok ? <small>{status === 'bozza' || isNew
                      ? tx('<b>QR-fattura svizzera</b> in fondo alla stampa, quando la fattura è emessa.')
                      : tx('<b>QR-fattura svizzera</b> in fondo alla stampa.')}</small>
                    : <small className="text-danger">{qrCheck?.reason}{(isNew || status === 'bozza') && <> <button className="linklike strong" onClick={() => setBillingOpen(true)}>{t('Completa i dati')}</button></>}</small>}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Totali')}</h2></header>
            <div className="card__body">
              <dl className="totals">
                {showTotals.discount !== 0 && <>
                  <div><dt>{t('Prima dello sconto')}</dt><dd>{formatMoney(showTotals.gross, form.currency)}</dd></div>
                  <div className="totals__discount"><dt>{t('Sconto')}</dt><dd>−{formatMoney(showTotals.discount, form.currency)}</dd></div>
                </>}
                <div><dt>{t('Imponibile')}</dt><dd>{formatMoney(showTotals.net, form.currency)}</dd></div>
                {showTotals.groups.filter((g) => g.rate > 0).map((g) => (
                  <div key={g.rate}><dt>{t('IVA {aliquota} su {importo}', { aliquota: formatRate(g.rate), importo: formatMoney(g.net, form.currency) })}</dt><dd>{formatMoney(g.vat, form.currency)}</dd></div>
                ))}
                {showTotals.groups.length > 0 && showTotals.groups.every((g) => g.rate === 0) && <div><dt>{t('IVA')}</dt><dd>{formatMoney(0, form.currency)}</dd></div>}
                <div className="totals__grand"><dt>{t('Totale')}</dt><dd>{formatMoney(showTotals.total, form.currency)}</dd></div>
                {overview && status !== 'bozza' && status !== 'annullata' && <>
                  <div><dt>{t('Pagato')}</dt><dd>{formatMoney(overview.paid_amount, form.currency)}</dd></div>
                  <div className="totals__due"><dt>{t('Saldo')}</dt><dd>{formatMoney(overview.balance, form.currency)}</dd></div>
                </>}
              </dl>
            </div>
          </section>

          {invoice && (status === 'emessa' || status === 'pagata') && (
            <section className="card">
              <header className="card__head">
                <h2><Wallet size={16} />{t('Pagamenti')}</h2>
                {status === 'emessa' && <button className="btn btn--sm" onClick={() => setPayDialog({})} disabled={dirty} title={dirty ? t('Salva prima le modifiche') : undefined}><Plus size={14} />{t('Registra')}</button>}
              </header>
              <div className="card__body">
                {payments.length ? (
                  <ul className="paylist">
                    {payments.map((p) => (
                      <li key={p.id}>
                        <div>
                          <b>{formatMoney(p.amount, invoice.currency)}</b>
                          <small className="muted">{formatDay(p.paid_on)} · {PAYMENT_METHOD[p.method]}{p.notes ? ` · ${p.notes}` : ''}</small>
                        </div>
                        <button className="icon-btn icon-btn--sm" onClick={() => setPayDialog({ payment: p })} aria-label={t('Modifica pagamento')}><Pencil size={14} /></button>
                        {isOwner && <button className="icon-btn icon-btn--sm icon-btn--danger" onClick={() => void removePayment(p)} aria-label={t('Elimina pagamento')}><Trash2 size={14} /></button>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="muted small">{t('Nessun pagamento registrato. Un pagamento minore del totale resta parziale; quando il saldo arriva a zero la fattura passa a «Pagata».')}</p>}
              </div>
            </section>
          )}

          {invoice && (status === 'bozza' || status === 'emessa') && (
            <section className="card card--danger">
              <header className="card__head"><h2>{status === 'bozza' ? t('Elimina') : t('Annullamento')}</h2></header>
              <div className="card__body stack">
                {status === 'bozza' ? (
                  <button className="btn btn--danger-ghost" onClick={removeDraft} disabled={saving}><Trash2 size={15} />{t('Elimina bozza')}</button>
                ) : (
                  <>
                    <p className="muted small">{t('Una fattura emessa non si elimina: si annulla e resta in elenco con il suo numero.')}</p>
                    <button className="btn btn--danger-ghost" onClick={cancelInvoice} disabled={saving || payments.length > 0}
                      title={payments.length ? t('Elimina prima i pagamenti registrati') : undefined}><Ban size={15} />{t('Annulla fattura')}</button>
                    {payments.length > 0 && <small className="muted">{t('Ha pagamenti registrati: per annullarla vanno eliminati prima.')}</small>}
                  </>
                )}
              </div>
            </section>
          )}
        </aside>
      </div>

      <ClientDialog open={clientDialog} onClose={() => setClientDialog(false)} onSaved={(c) => {
        setClientDialog(false);
        setClients((l) => [...l.filter((x) => x.id !== c.id), c].sort((a, b) => a.name.localeCompare(b.name, 'it')));
        set('client_id', c.id);
      }} />
      <BillingSettingsDialog open={billingOpen} onClose={() => setBillingOpen(false)} onSaved={(s) => { setSettings(s); setBillingOpen(false); }} />
      {overview && (
        <PaymentDialog open={!!payDialog} invoice={overview} payment={payDialog?.payment || null}
          onClose={() => setPayDialog(null)} onSaved={() => { setPayDialog(null); void load(); }} />
      )}
    </>
  );
}
