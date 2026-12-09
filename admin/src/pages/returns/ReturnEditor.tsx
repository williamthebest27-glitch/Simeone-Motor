import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageSquarePlus, Plus, Save, Trash2, UserPlus } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';
import {
  CURRENCIES, formatDay, formatMoney, parseScaled, PAYMENT_METHOD, PAYMENT_METHODS, priceText, todayIso,
  type Client, type Currency, type InvoiceLine, type InvoiceOverview, type PaymentMethod
} from '../../lib/fatture';
import {
  addMonthsIso, DEFAULT_WARRANTY_MONTHS, draftToItems, emptyItem, itemBlank, itemError, itemToDraft,
  RETURN_KIND, RETURN_REASON, RETURN_REASONS, RETURN_RESOLUTION, RETURN_RESOLUTIONS, RETURN_STATUS, RETURN_STATUS_HINT, RETURN_STATUSES,
  returnEventText, type ItemDraft, type ReturnEvent, type ReturnKind, type ReturnOverview, type ReturnReason, type ReturnResolution, type ReturnStatus
} from '../../lib/resi';
import { L, t, tp, tx } from '../../lib/i18n';
import { ErrorState, Field, PageLoader, Spinner } from '../../ui/kit';
import { useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { ReturnBadge, WarrantyBadge } from '../../ui/gestionale';
import { ClientDialog } from '../clients/ClientDialog';

interface FormState {
  kind: ReturnKind;
  status: ReturnStatus;
  client_id: string;
  invoice_id: string;
  opened_on: string;
  reason: ReturnReason;
  reason_details: string;
  items: ItemDraft[];
  purchase_date: string;
  warranty_months: string;
  resolution: ReturnResolution;
  resolution_details: string;
  decision_notes: string;
  shipped_on: string;
  tracking: string;
  refund_amount: string;
  refund_currency: Currency;
  refund_method: PaymentMethod;
  refunded_on: string;
  notes: string;
}

type InvoiceOption = Pick<InvoiceOverview, 'id' | 'number' | 'status' | 'currency' | 'issue_date' | 'total_amount' | 'paid_amount'> & { lines: InvoiceLine[] };

// testi tradotti con t() quando si mostrano
const DETAILS_LABEL: Record<Exclude<ReturnResolution, '' | 'rimborso'>, { label: string; placeholder: string }> = {
  sostituzione: { label: L('Prodotto sostitutivo'), placeholder: L('Es. Cerchio 19" BBS nuovo, stesso codice') },
  riparazione: { label: L('Intervento eseguito'), placeholder: L('Es. Sostituita la valvola, test al banco superato') },
  buono: { label: L('Buono emesso'), placeholder: L('Es. Buono BN-2026-014 da CHF 150, valido 12 mesi') }
};

export function ReturnEditor() {
  const { id } = useParams();
  const isNew = !id;
  const [params] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { isOwner } = useAuth();

  const [ret, setRet] = useState<ReturnOverview | null>(null);
  const [events, setEvents] = useState<ReturnEvent[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [clients, setClients] = useState<Client[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [otherRefunds, setOtherRefunds] = useState(0);
  const [form, setForm] = useState<FormState | null>(null);
  const snapshot = useRef('');
  const leaving = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [clientDialog, setClientDialog] = useState(false);
  const [note, setNote] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [c, r, e, u] = await Promise.all([
      sb().from('clients').select('*').order('name').limit(2000),
      !isNew ? sb().from('return_overview').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      !isNew ? sb().from('return_events').select('*').eq('return_id', id).order('at') : Promise.resolve({ data: [], error: null }),
      sb().from('admin_users').select('user_id, full_name, email')
    ]);
    const err = c.error || r.error || e.error || u.error;
    if (err) { setError(errorMessage(err)); return; }
    setClients((c.data || []) as Client[]);
    setNames(Object.fromEntries((u.data || []).map((x: { user_id: string; full_name: string; email: string }) => [x.user_id, x.full_name || x.email])));
    const src = r.data as ReturnOverview | null;
    if (!isNew && !src) { setError(t('Pratica non trovata: potrebbe essere stata eliminata.')); return; }
    let f: FormState;
    if (src) {
      f = {
        kind: src.kind, status: src.status, client_id: src.client_id, invoice_id: src.invoice_id || '', opened_on: src.opened_on,
        reason: src.reason, reason_details: src.reason_details, items: src.items.length ? src.items.map(itemToDraft) : [emptyItem()],
        purchase_date: src.purchase_date || '', warranty_months: src.warranty_months == null ? '' : String(src.warranty_months),
        resolution: src.resolution, resolution_details: src.resolution_details, decision_notes: src.decision_notes,
        shipped_on: src.shipped_on || '', tracking: src.tracking,
        refund_amount: src.refund_amount == null ? '' : priceText(Number(src.refund_amount)),
        refund_currency: src.refund_currency || src.invoice_currency || 'CHF', refund_method: src.refund_method || 'bonifico',
        refunded_on: src.refunded_on || '', notes: src.notes
      };
      setEvents((e.data || []) as ReturnEvent[]);
    } else {
      // nuova: per un cliente (?cliente=) o una fattura (?fattura=)
      f = {
        kind: params.get('tipo') === 'garanzia' ? 'garanzia' : 'reso', status: 'aperta',
        client_id: params.get('cliente') || '', invoice_id: params.get('fattura') || '', opened_on: todayIso(),
        reason: 'difettoso', reason_details: '', items: [emptyItem()], purchase_date: '', warranty_months: String(DEFAULT_WARRANTY_MONTHS),
        resolution: '', resolution_details: '', decision_notes: '', shipped_on: '', tracking: '',
        refund_amount: '', refund_currency: 'CHF', refund_method: 'bonifico', refunded_on: '', notes: ''
      };
      setEvents([]);
    }
    setRet(src);
    setForm(f);
    snapshot.current = JSON.stringify(f);
    leaving.current = false;
    setShowErrors(false);
  }, [id, isNew, params]);

  useEffect(() => { void load(); }, [load]);

  // fatture emesse del cliente scelto (con le righe, per ricopiare i prodotti)
  const clientId = form?.client_id || '';
  const linkedId = form?.invoice_id || '';
  useEffect(() => {
    if (!clientId) { setInvoices([]); return; }
    let alive = true;
    void (async () => {
      const [ov, li] = await Promise.all([
        sb().from('invoice_overview').select('id, number, status, currency, issue_date, total_amount, paid_amount')
          .eq('client_id', clientId).neq('status', 'bozza').order('issue_date', { ascending: false }).limit(300),
        sb().from('invoices').select('id, lines').eq('client_id', clientId).neq('status', 'bozza').limit(300)
      ]);
      if (!alive) return;
      if (ov.error || li.error) { toast.error(t('Fatture del cliente non caricate'), errorMessage(ov.error || li.error)); return; }
      const lines = new Map(((li.data || []) as { id: string; lines: InvoiceLine[] }[]).map((x) => [x.id, x.lines]));
      setInvoices(((ov.data || []) as Omit<InvoiceOption, 'lines'>[]).map((x) => ({ ...x, lines: lines.get(x.id) || [] })));
    })();
    return () => { alive = false; };
  }, [clientId, toast]);

  // rimborsi già fatti sulla stessa fattura da altre pratiche
  useEffect(() => {
    if (!linkedId) { setOtherRefunds(0); return; }
    let alive = true;
    void (async () => {
      let x = sb().from('returns').select('refund_amount').eq('invoice_id', linkedId).neq('status', 'rifiutata').not('refund_amount', 'is', null);
      if (id) x = x.neq('id', id);
      const { data, error: err } = await x;
      if (!alive || err) return;
      setOtherRefunds(((data || []) as { refund_amount: number }[]).reduce((s, r) => Math.round((s + Number(r.refund_amount)) * 100) / 100, 0));
    })();
    return () => { alive = false; };
  }, [linkedId, id]);

  const dirty = !!form && JSON.stringify(form) !== snapshot.current;

  /* ---------- protezione modifiche non salvate ---------- */
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !leaving.current && dirty && !saving && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ title: t('Uscire senza salvare?'), text: t('Hai modifiche non salvate alla pratica: andranno perse.'), confirmLabel: t('Esci senza salvare'), danger: true })
      .then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!form) return <PageLoader />;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((p) => (p ? { ...p, [k]: v } : p));
  const setItem = (i: number, k: keyof ItemDraft, v: string) =>
    setForm((p) => (p ? { ...p, items: p.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) } : p));
  const addItem = (it: ItemDraft = emptyItem()) => setForm((p) => {
    if (!p) return p;
    // una riga vuota in fondo si riusa
    const items = p.items.length && itemBlank(p.items[p.items.length - 1]) && it.description ? p.items.slice(0, -1) : p.items;
    return { ...p, items: [...items, it] };
  });
  const removeItem = (i: number) => setForm((p) => (p ? { ...p, items: p.items.length > 1 ? p.items.filter((_, j) => j !== i) : [emptyItem()] } : p));

  const setClient = (cid: string) => setForm((p) => (p ? { ...p, client_id: cid, invoice_id: cid === p.client_id ? p.invoice_id : '' } : p));
  const setInvoice = (iid: string) => setForm((p) => {
    if (!p) return p;
    const inv = invoices.find((x) => x.id === iid);
    return { ...p, invoice_id: iid, purchase_date: p.purchase_date || inv?.issue_date || '', refund_currency: inv?.currency || p.refund_currency };
  });
  // cambiando esito si tolgono i dati che non c'entrano più
  const setResolution = (r: ReturnResolution) => setForm((p) => (p ? {
    ...p, resolution: r,
    ...(r !== 'rimborso' ? { refund_amount: '', refunded_on: '' } : {}),
    ...(r !== 'sostituzione' && r !== 'riparazione' ? { shipped_on: '', tracking: '' } : {}),
    ...(r === 'rimborso' || r === '' ? { resolution_details: '' } : {})
  } : p));

  const invoice = invoices.find((x) => x.id === form.invoice_id) || null;
  const today = todayIso();
  const locked = ret?.refunded_on != null && ret.status === 'chiusa';

  /* ---------- controlli prima del salvataggio ---------- */
  const filledItems = form.items.filter((i) => !itemBlank(i));
  const itemErrors = form.items.map((i) => (itemBlank(i) ? null : itemError(i)));
  const refundCents = form.refund_amount.trim() ? parseScaled(form.refund_amount, 2) : null;
  const refundInvalid = !!form.refund_amount.trim() && (refundCents === null || refundCents <= 0n);
  const refund = refundCents !== null && refundCents > 0n ? Number(refundCents) / 100 : null;
  const maxRefund = invoice ? Math.max(0, Math.round((Number(invoice.paid_amount) - otherRefunds) * 100) / 100) : null;
  const months = form.warranty_months.trim();
  const monthsInvalid = form.kind === 'garanzia' && !!months && (!/^\d{1,3}$/.test(months) || Number(months) > 120);
  const warrantyUntil = form.kind === 'garanzia' && form.purchase_date && months && !monthsInvalid ? addMonthsIso(form.purchase_date, Number(months)) : null;
  const warrantyStatus = warrantyUntil ? (form.opened_on <= warrantyUntil ? 'in' : 'out') : null;

  const problems: { field: string; text: string }[] = [];
  const need = (field: string, text: string) => problems.push({ field, text });
  if (!form.client_id) need('client', t('Scegli il cliente.'));
  if (!filledItems.length) need('items', t('Indica almeno un prodotto reso.'));
  if (itemErrors.some(Boolean)) need('items', t('Correggi i prodotti segnati in rosso.'));
  if (!form.opened_on) need('opened', t('Indica la data della richiesta.'));
  else if (form.opened_on > today) need('opened', t('La data della richiesta non può essere nel futuro.'));
  if (form.purchase_date && form.opened_on && form.purchase_date > form.opened_on) need('purchase', t('La data d\'acquisto è dopo la richiesta.'));
  if (monthsInvalid) need('months', t('I mesi di garanzia sono un numero da 0 a 120.'));
  if (form.resolution === 'rimborso') {
    if (refundInvalid) need('refund', t('Importo del rimborso non valido.'));
    if (refund != null && maxRefund != null && refund > maxRefund) need('refund', t('Si possono rimborsare al massimo {importo} (incassato sulla fattura meno gli altri rimborsi).', { importo: formatMoney(maxRefund, invoice!.currency) }));
    if (form.refunded_on && refund == null) need('refund', t('Indica l\'importo rimborsato.'));
    if (form.refunded_on && form.refunded_on > today) need('refunded', t('La data del rimborso non può essere nel futuro.'));
  }
  if (form.shipped_on && form.shipped_on > today) need('shipped', t('La data di spedizione non può essere nel futuro.'));
  if ((form.status === 'approvata' || form.status === 'chiusa') && !form.resolution) need('resolution', t('Scegli l\'esito prima di approvare o chiudere.'));
  if (form.status === 'rifiutata' && !form.decision_notes.trim()) need('decision', t('Scrivi il motivo del rifiuto.'));
  if (form.status === 'chiusa') {
    if (form.resolution === 'rimborso' && !form.refunded_on) need('refunded', t('Per chiudere registra il rimborso pagato (importo e data).'));
    if ((form.resolution === 'sostituzione' || form.resolution === 'riparazione') && !form.shipped_on) need('shipped', t('Per chiudere indica quando il prodotto è stato spedito o consegnato.'));
    if (form.resolution === 'buono' && !form.resolution_details.trim()) need('details', t('Per chiudere indica il buono emesso.'));
  }
  const bad = (field: string) => showErrors && problems.some((p) => p.field === field);
  const errOf = (field: string) => (showErrors ? problems.find((p) => p.field === field)?.text || null : null);

  async function save() {
    if (!form) return;
    setShowErrors(true);
    if (problems.length) { toast.error(t('Pratica non salvata'), problems[0].text); return; }
    setSaving(true);
    const isRefund = form.resolution === 'rimborso' && refund != null;
    const row = {
      kind: form.kind, status: form.status, client_id: form.client_id, invoice_id: form.invoice_id || null,
      opened_on: form.opened_on, reason: form.reason, reason_details: form.reason_details.trim(), items: draftToItems(form.items),
      purchase_date: form.purchase_date || null,
      warranty_months: form.kind === 'garanzia' && months ? Number(months) : null,
      resolution: form.resolution, resolution_details: form.resolution_details.trim(), decision_notes: form.decision_notes.trim(),
      shipped_on: form.shipped_on || null, tracking: form.tracking.trim(),
      refund_amount: isRefund ? refund : null,
      refund_currency: isRefund ? (invoice?.currency || form.refund_currency) : null,
      refund_method: isRefund ? form.refund_method : null,
      refunded_on: form.resolution === 'rimborso' ? form.refunded_on || null : null,
      notes: form.notes.trim()
    };
    const res = isNew
      ? await sb().from('returns').insert(row).select('id, number').single()
      : await sb().from('returns').update(row).eq('id', ret!.id).select('id, number').single();
    setSaving(false);
    if (res.error) { toast.error(t('Pratica non salvata'), errorMessage(res.error)); return; }
    const saved = res.data as { id: string; number: string };
    toast.success(isNew ? t('Pratica {n} aperta', { n: saved.number }) : t('Pratica salvata'));
    snapshot.current = JSON.stringify(form);
    if (isNew) { leaving.current = true; nav(`/resi/${saved.id}`, { replace: true }); }
    else void load();
  }

  async function remove() {
    const ok = await confirm({ title: t('Eliminare la pratica {n}?', { n: ret!.number }), text: t('La pratica e il suo storico verranno eliminati. Il numero non verrà riusato. Non si può annullare.'), confirmLabel: t('Elimina pratica'), danger: true });
    if (!ok) return;
    const { error: err } = await sb().from('returns').delete().eq('id', ret!.id);
    if (err) return toast.error(err);
    leaving.current = true;
    toast.success(t('Pratica {n} eliminata', { n: ret!.number }));
    nav('/resi', { replace: true });
  }

  async function addNote() {
    if (!note.trim() || !ret) return;
    setNoteBusy(true);
    const { error: err } = await sb().from('return_events').insert({ return_id: ret.id, kind: 'nota', text: note.trim() });
    setNoteBusy(false);
    if (err) return toast.error(err);
    setNote('');
    const { data } = await sb().from('return_events').select('*').eq('return_id', ret.id).order('at');
    setEvents((data || []) as ReturnEvent[]);
  }

  const client = clients.find((c) => c.id === form.client_id) || null;
  const linkable = invoices.filter((x) => x.status === 'emessa' || x.status === 'pagata' || x.id === form.invoice_id);
  const resolutionDetails = form.resolution && form.resolution !== 'rimborso' ? DETAILS_LABEL[form.resolution] : null;

  return (
    <>
      <div className="page-head">
        <div className="page-head__txt">
          <Link to="/resi" className="back"><ArrowLeft size={15} />{t('Resi e garanzie')}</Link>
          <h1 className="row-gap">{isNew ? t('Nuova richiesta') : tx('Pratica {n}', { n: <span className="mono">{ret!.number}</span> })}{ret && <ReturnBadge status={ret.status} />}</h1>
          <p>
            {isNew ? t('Il numero RMA lo assegna il database al salvataggio.')
              : `${RETURN_KIND[ret!.kind]} · ${ret!.client_name} · ${t('aperta il {data}', { data: formatDay(ret!.opened_on) })}${ret!.closed_at ? ` · ${t('conclusa il {data}', { data: formatDay(ret!.closed_at.slice(0, 10)) })}` : ''}`}
            {dirty && <span className="unsaved"> · {t('Modifiche non salvate')}</span>}
          </p>
        </div>
        <div className="page-head__actions">
          <button className="btn btn--primary" onClick={() => void save()} disabled={saving || (!dirty && !isNew)}>{saving ? <Spinner size={15} /> : <Save size={15} />}{isNew ? t('Apri pratica') : t('Salva')}</button>
        </div>
      </div>

      <div className="editor__grid">
        <div className="editor__main">
          {/* ---------- richiesta ---------- */}
          <section className="card">
            <header className="card__head">
              <h2>{t('Richiesta di reso')}</h2>
              {client && <Link to={`/clienti/${client.id}`} className="link-more">{t('Scheda cliente')}</Link>}
            </header>
            <div className="card__body stack">
              <div className="seg" role="radiogroup" aria-label={t('Tipo di pratica')}>
                {(['reso', 'garanzia'] as ReturnKind[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={form.kind === k} className={`seg__btn${form.kind === k ? ' is-on' : ''}`} onClick={() => set('kind', k)}>
                    {RETURN_KIND[k]}
                  </button>
                ))}
              </div>
              <Field label={t('Cliente')} required error={errOf('client')}>
                <div className="input-group">
                  <select className={`input select${bad('client') ? ' is-invalid' : ''}`} value={form.client_id} onChange={(e) => setClient(e.target.value)} aria-label={t('Cliente')}>
                    <option value="">{clients.length ? t('Scegli il cliente…') : t('Nessun cliente: creane uno')}</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.city ? ` · ${c.city}` : ''}</option>)}
                  </select>
                  <button className="btn" type="button" onClick={() => setClientDialog(true)}><UserPlus size={15} />{t('Nuovo')}</button>
                </div>
              </Field>
              <div className="grid-2-tight">
                <Field label={t('Fattura d\'acquisto')} htmlFor="rma-inv" hint={form.client_id && !linkable.length ? t('Il cliente non ha fatture emesse.') : t('Facoltativa: serve per il rimborso e la data d\'acquisto.')}>
                  <select id="rma-inv" className="input select" value={form.invoice_id} disabled={!form.client_id} onChange={(e) => setInvoice(e.target.value)}>
                    <option value="">{t('Nessuna fattura')}</option>
                    {linkable.map((x) => <option key={x.id} value={x.id}>{x.number} · {formatDay(x.issue_date)} · {formatMoney(x.total_amount, x.currency)}{x.status === 'annullata' ? ` (${t('annullata')})` : ''}</option>)}
                  </select>
                </Field>
                <Field label={t('Richiesta arrivata il')} htmlFor="rma-open" required error={errOf('opened')}>
                  <input id="rma-open" className={`input${bad('opened') ? ' is-invalid' : ''}`} type="date" value={form.opened_on} max={today} onChange={(e) => set('opened_on', e.target.value)} />
                </Field>
              </div>
              <div className="grid-2-tight">
                <Field label={t('Motivo del reso')} htmlFor="rma-reason" required>
                  <select id="rma-reason" className="input select" value={form.reason} onChange={(e) => set('reason', e.target.value as ReturnReason)}>
                    {RETURN_REASONS.map((r) => <option key={r} value={r}>{RETURN_REASON[r]}</option>)}
                  </select>
                </Field>
              </div>
              <Field label={t('Cosa racconta il cliente')} htmlFor="rma-reason-d">
                <textarea id="rma-reason-d" className="input" rows={3} value={form.reason_details} maxLength={2000}
                  placeholder={t('Es. Dopo 300 km il cerchio vibra oltre i 120 km/h; foto ricevute via email il 3 dicembre.')}
                  onChange={(e) => set('reason_details', e.target.value)} />
              </Field>
            </div>
          </section>

          {/* ---------- prodotti ---------- */}
          <section className="card">
            <header className="card__head"><h2>{t('Prodotti resi')}</h2><span className="muted">{tp(filledItems.length, '1 prodotto', '{n} prodotti')}</span></header>
            <div className="card__body stack">
              {invoice && invoice.lines.length > 0 && (
                <div className="stack" style={{ gap: 6 }}>
                  <small className="muted">{t('Dalle righe della fattura {n}:', { n: invoice.number ?? '' })}</small>
                  <div className="chips">
                    {invoice.lines.map((l, i) => (
                      <button key={i} type="button" className="chip" onClick={() => addItem({ description: l.description, code: '', quantity: String(Math.max(1, Math.round(Number(l.quantity)))), defect: '' })}>
                        <Plus size={12} /> {l.description.length > 48 ? `${l.description.slice(0, 48)}…` : l.description}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="items" role="list" aria-label={t('Prodotti resi')}>
                {form.items.map((it, i) => {
                  const err = showErrors ? itemErrors[i] : null;
                  return (
                    <div key={i} role="listitem" className={`items__row${err ? ' is-invalid' : ''}`}>
                      <input className="input" value={it.description} maxLength={300} placeholder={t('Prodotto (es. Cerchio 19" BBS CI-R)')} aria-label={t('Prodotto {n}', { n: i + 1 })} onChange={(e) => setItem(i, 'description', e.target.value)} />
                      <input className="input mono" value={it.code} maxLength={60} placeholder={t('Codice / SKU')} aria-label={t('Codice prodotto {n}', { n: i + 1 })} onChange={(e) => setItem(i, 'code', e.target.value)} />
                      <input className="input num" inputMode="numeric" value={it.quantity} aria-label={t('Quantità prodotto {n}', { n: i + 1 })} onChange={(e) => setItem(i, 'quantity', e.target.value)} />
                      <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeItem(i)} aria-label={t('Togli prodotto {n}', { n: i + 1 })}><Trash2 size={15} /></button>
                      <input className="input items__defect" value={it.defect} maxLength={1000} placeholder={t('Difetto riscontrato (es. crepa sul canale interno, numero di serie…)')} aria-label={t('Difetto prodotto {n}', { n: i + 1 })} onChange={(e) => setItem(i, 'defect', e.target.value)} />
                      {err && <small className="field__error items__err">{err}</small>}
                    </div>
                  );
                })}
              </div>
              <div className="row-gap">
                <button type="button" className="btn btn--sm" onClick={() => addItem()}><Plus size={14} />{t('Aggiungi prodotto')}</button>
                {errOf('items') && <small className="field__error">{errOf('items')}</small>}
              </div>
            </div>
          </section>

          {/* ---------- esito ---------- */}
          <section className="card">
            <header className="card__head"><h2>{t('Esito')}</h2><span className="muted">{t('Rimborso, sostituzione, riparazione o buono')}</span></header>
            <div className="card__body stack">
              {locked && <p className="notice notice--ok" style={{ margin: 0 }}>{t('Rimborso pagato e pratica chiusa: per correggere l\'esito riapri prima la pratica.')}</p>}
              <div className="seg seg--wrap" role="radiogroup" aria-label={t('Esito')}>
                <button type="button" role="radio" aria-checked={!form.resolution} className={`seg__btn${!form.resolution ? ' is-on' : ''}`} disabled={locked} onClick={() => setResolution('')}>{t('Da decidere')}</button>
                {RETURN_RESOLUTIONS.map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={form.resolution === r} className={`seg__btn${form.resolution === r ? ' is-on' : ''}`} disabled={locked} onClick={() => setResolution(r)}>{RETURN_RESOLUTION[r]}</button>
                ))}
              </div>
              {errOf('resolution') && <small className="field__error">{errOf('resolution')}</small>}

              {form.resolution === 'rimborso' && (
                <>
                  <div className="grid-2-tight">
                    <Field label={t('Importo da rimborsare ({valuta})', { valuta: invoice?.currency || form.refund_currency })} htmlFor="rma-refund" error={errOf('refund')}
                      hint={maxRefund != null && !errOf('refund')
                        ? (otherRefunds
                          ? t('Al massimo {importo}: incassato sulla fattura meno gli altri rimborsi.', { importo: formatMoney(maxRefund, invoice!.currency) })
                          : t('Al massimo {importo}: incassato sulla fattura.', { importo: formatMoney(maxRefund, invoice!.currency) }))
                        : undefined}>
                      <input id="rma-refund" className={`input num${bad('refund') ? ' is-invalid' : ''}`} inputMode="decimal" placeholder="0.00" value={form.refund_amount} disabled={locked}
                        onChange={(e) => set('refund_amount', e.target.value)} />
                    </Field>
                    {!invoice ? (
                      <Field label={t('Valuta')} htmlFor="rma-cur">
                        <select id="rma-cur" className="input select" value={form.refund_currency} disabled={locked} onChange={(e) => set('refund_currency', e.target.value as Currency)}>
                          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </Field>
                    ) : (
                      <Field label={t('Metodo')} htmlFor="rma-method">
                        <select id="rma-method" className="input select" value={form.refund_method} disabled={locked} onChange={(e) => set('refund_method', e.target.value as PaymentMethod)}>
                          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD[m]}</option>)}
                        </select>
                      </Field>
                    )}
                  </div>
                  <div className="grid-2-tight">
                    {!invoice && (
                      <Field label={t('Metodo')} htmlFor="rma-method">
                        <select id="rma-method" className="input select" value={form.refund_method} disabled={locked} onChange={(e) => set('refund_method', e.target.value as PaymentMethod)}>
                          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD[m]}</option>)}
                        </select>
                      </Field>
                    )}
                    <Field label={t('Rimborso pagato il')} htmlFor="rma-refunded" error={errOf('refunded')} hint={!form.refunded_on ? t('Vuoto finché il rimborso non è stato pagato.') : undefined}>
                      <input id="rma-refunded" className={`input${bad('refunded') ? ' is-invalid' : ''}`} type="date" value={form.refunded_on} max={today} min={form.opened_on || undefined} disabled={locked}
                        onChange={(e) => set('refunded_on', e.target.value)} />
                    </Field>
                  </div>
                  {!form.refunded_on && !locked && <div className="chips"><button type="button" className="chip" onClick={() => set('refunded_on', today)}>{t('Pagato oggi')}</button></div>}
                </>
              )}

              {resolutionDetails && (
                <Field label={t(resolutionDetails.label)} htmlFor="rma-details" error={errOf('details')}>
                  <textarea id="rma-details" className={`input${bad('details') ? ' is-invalid' : ''}`} rows={2} maxLength={2000} placeholder={t(resolutionDetails.placeholder)}
                    value={form.resolution_details} onChange={(e) => set('resolution_details', e.target.value)} />
                </Field>
              )}

              {(form.resolution === 'sostituzione' || form.resolution === 'riparazione') && (
                <div className="grid-2-tight">
                  <Field label={form.resolution === 'sostituzione' ? t('Sostituto spedito/consegnato il') : t('Riconsegnato al cliente il')} htmlFor="rma-shipped" error={errOf('shipped')}>
                    <input id="rma-shipped" className={`input${bad('shipped') ? ' is-invalid' : ''}`} type="date" value={form.shipped_on} max={today} onChange={(e) => set('shipped_on', e.target.value)} />
                  </Field>
                  <Field label={t('Numero di spedizione')} htmlFor="rma-track">
                    <input id="rma-track" className="input mono" value={form.tracking} maxLength={120} placeholder={t('Facoltativo')} onChange={(e) => set('tracking', e.target.value)} />
                  </Field>
                </div>
              )}

              <Field label={form.status === 'rifiutata' ? t('Motivo del rifiuto') : t('Esito della verifica')} htmlFor="rma-decision" required={form.status === 'rifiutata'} error={errOf('decision')}>
                <textarea id="rma-decision" className={`input${bad('decision') ? ' is-invalid' : ''}`} rows={2} maxLength={2000}
                  placeholder={form.status === 'rifiutata' ? t('Es. Danno da urto, non coperto dalla garanzia.') : t('Es. Difetto di fabbricazione confermato dal fornitore.')}
                  value={form.decision_notes} onChange={(e) => set('decision_notes', e.target.value)} />
              </Field>
            </div>
          </section>

          {/* ---------- storico ---------- */}
          {ret && (
            <section className="card">
              <header className="card__head"><h2>{t('Storico')}</h2><span className="muted">{tp(events.length, '1 passaggio', '{n} passaggi')}</span></header>
              <div className="card__body stack">
                <ol className="timeline">
                  {events.map((ev) => {
                    const [head, ...rest] = ev.text.split('\n');
                    return (
                      <li key={ev.id} className={ev.kind === 'stato' || ev.kind === 'creata' ? 'is-key' : ''}>
                        <b>{ev.kind === 'nota' ? t('Nota') : returnEventText(head)}</b>
                        <small>{formatDateTime(ev.at)}{ev.actor ? ` · ${names[ev.actor] || t('Utente rimosso')}` : ''}</small>
                        {ev.kind === 'nota' ? <p>{ev.text}</p> : rest.length > 0 && <p>{rest.join('\n')}</p>}
                      </li>
                    );
                  })}
                </ol>
                <div className="stack" style={{ gap: 8 }}>
                  <textarea className="input" rows={2} maxLength={2000} value={note} placeholder={t('Aggiungi una nota allo storico (telefonata, accordi col cliente, risposta del fornitore…)')} aria-label={t('Nuova nota')} onChange={(e) => setNote(e.target.value)} />
                  <div className="row-gap">
                    <button className="btn btn--sm" onClick={() => void addNote()} disabled={!note.trim() || noteBusy}>{noteBusy ? <Spinner size={14} /> : <MessageSquarePlus size={14} />}{t('Aggiungi nota')}</button>
                    <small className="muted">{t('Lo storico non si modifica: le note restano come scritte.')}</small>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="editor__side">
          <section className="card">
            <header className="card__head"><h2>{t('Stato')}</h2></header>
            <div className="card__body stack">
              <div role="radiogroup" aria-label={t('Stato della pratica')} className="stack" style={{ gap: 6 }}>
                {RETURN_STATUSES.map((s) => (
                  <label key={s} className="check-inline" style={{ alignItems: 'flex-start' }}>
                    <input type="radio" name="rma-status" checked={form.status === s} onChange={() => set('status', s)} style={{ marginTop: 3 }} />
                    <span><b className="strong">{RETURN_STATUS[s]}</b><small className="muted block">{RETURN_STATUS_HINT[s]}</small></span>
                  </label>
                ))}
              </div>
              {form.status !== (ret?.status || 'aperta') && <small className="unsaved">{t('Lo stato cambia quando salvi.')}</small>}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Acquisto e garanzia')}</h2></header>
            <div className="card__body stack">
              <Field label={t('Data d\'acquisto o consegna')} htmlFor="rma-purchase" error={errOf('purchase')} hint={invoice && !form.purchase_date ? t('Se vuota: quella della fattura ({data}).', { data: formatDay(invoice.issue_date) }) : undefined}>
                <input id="rma-purchase" className={`input${bad('purchase') ? ' is-invalid' : ''}`} type="date" value={form.purchase_date} max={form.opened_on || today} onChange={(e) => set('purchase_date', e.target.value)} />
              </Field>
              {form.kind === 'garanzia' && (
                <>
                  <Field label={t('Mesi di garanzia')} htmlFor="rma-months" error={errOf('months')}
                    hint={t('24 mesi è la garanzia legale per i consumatori nell\'UE; per clienti con partita IVA o prodotti specifici può essere diversa.')}>
                    <input id="rma-months" className={`input num${bad('months') ? ' is-invalid' : ''}`} inputMode="numeric" value={form.warranty_months} onChange={(e) => set('warranty_months', e.target.value)} />
                  </Field>
                  <WarrantyBadge status={warrantyStatus} until={warrantyUntil} />
                </>
              )}
            </div>
          </section>

          <section className="card">
            <header className="card__head"><h2>{t('Note interne')}</h2></header>
            <div className="card__body">
              <textarea className="input" rows={4} maxLength={5000} value={form.notes} placeholder={t('Non le vede il cliente.')} aria-label={t('Note interne')} onChange={(e) => set('notes', e.target.value)} />
            </div>
          </section>

          {ret && isOwner && (
            <section className="card card--danger">
              <header className="card__head"><h2>{t('Elimina')}</h2></header>
              <div className="card__body stack">
                <p className="muted small">{ret.refunded_on ? t('La pratica ha un rimborso pagato: non si elimina, resta come traccia.') : t('Eliminare la pratica toglie anche il suo storico.')}</p>
                <button className="btn btn--danger-ghost" onClick={remove} disabled={saving || !!ret.refunded_on}><Trash2 size={15} />{t('Elimina pratica')}</button>
              </div>
            </section>
          )}
        </aside>
      </div>

      <ClientDialog open={clientDialog} onClose={() => setClientDialog(false)} onSaved={(c) => {
        setClientDialog(false);
        setClients((l) => [...l.filter((x) => x.id !== c.id), c].sort((a, b) => a.name.localeCompare(b.name, 'it')));
        setClient(c.id);
      }} />
    </>
  );
}
