import { useEffect, useMemo, useState } from 'react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import {
  formatDay, formatMoney, parseScaled, PAYMENT_METHOD, PAYMENT_METHODS, priceText, todayIso,
  type InvoiceOverview, type Payment, type PaymentMethod
} from '../../lib/fatture';
import { Field, Spinner } from '../../ui/kit';
import { Modal } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { t } from '../../lib/i18n';

/**
 * Registra o corregge un pagamento.
 *  - da una fattura: `invoice` fissa la fattura;
 *  - dalla pagina Pagamenti: si sceglie fra le fatture con saldo aperto;
 *  - con `payment`: modifica di un pagamento esistente.
 * Il saldo lo controlla anche il database (trigger): qui si
 * propone il residuo e si avvisa prima di salvare.
 */
export function PaymentDialog({ open, invoice, payment, onClose, onSaved }: {
  open: boolean;
  invoice?: InvoiceOverview | null;
  payment?: Payment | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [openInvoices, setOpenInvoices] = useState<InvoiceOverview[] | null>(null);
  const [invoiceId, setInvoiceId] = useState('');
  const [current, setCurrent] = useState<InvoiceOverview | null>(null);
  const [paidOn, setPaidOn] = useState(todayIso());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bonifico');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // fatture fra cui scegliere (solo quando non è già fissata)
  useEffect(() => {
    if (!open) return;
    setError(null);
    if (payment) {
      setInvoiceId(payment.invoice_id);
      setPaidOn(payment.paid_on);
      setAmount(priceText(Number(payment.amount)));
      setMethod(payment.method);
      setNotes(payment.notes);
    } else {
      setInvoiceId(invoice?.id || '');
      setPaidOn(todayIso());
      setAmount(invoice ? priceText(Number(invoice.balance)) : '');
      setMethod('bonifico');
      setNotes('');
    }
    if (invoice || payment) { setOpenInvoices(null); return; }
    let alive = true;
    sb().from('invoice_overview').select('*').eq('status', 'emessa').gt('balance', 0)
      .order('due_date', { ascending: true, nullsFirst: false }).order('seq').limit(500)
      .then(({ data, error: err }) => {
        if (!alive) return;
        if (err) { setError(errorMessage(err)); setOpenInvoices([]); return; }
        setOpenInvoices((data || []) as InvoiceOverview[]);
      });
    return () => { alive = false; };
  }, [open, invoice, payment]);

  // dati aggiornati della fattura scelta (saldo)
  useEffect(() => {
    if (!open || !invoiceId) { setCurrent(null); return; }
    if (invoice && invoice.id === invoiceId) { setCurrent(invoice); return; }
    const fromList = openInvoices?.find((i) => i.id === invoiceId);
    if (fromList) { setCurrent(fromList); if (!payment) setAmount(priceText(Number(fromList.balance))); return; }
    let alive = true;
    sb().from('invoice_overview').select('*').eq('id', invoiceId).maybeSingle().then(({ data }) => {
      if (alive) setCurrent((data as InvoiceOverview) || null);
    });
    return () => { alive = false; };
  }, [open, invoiceId, invoice, openInvoices, payment]);

  // saldo disponibile per questo pagamento (in modifica, il suo importo torna disponibile)
  const available = useMemo(() => {
    if (!current) return null;
    return Number(current.balance) + (payment ? Number(payment.amount) : 0);
  }, [current, payment]);

  const cents = parseScaled(amount, 2);
  const amountErr = amount.trim() === '' ? null
    : cents === null || cents <= 0n ? t('Importo non valido.')
    : available != null && Number(cents) / 100 > available + 1e-9 ? t('Supera il saldo della fattura ({saldo}).', { saldo: formatMoney(available, current?.currency) })
    : null;
  const valid = !!invoiceId && cents !== null && cents > 0n && !amountErr && !!paidOn;

  async function save() {
    if (!valid) return;
    setBusy(true);
    setError(null);
    const row = { paid_on: paidOn, amount: Number(cents) / 100, method, notes: notes.trim() };
    const { error: err } = payment
      ? await sb().from('payments').update(row).eq('id', payment.id)
      : await sb().from('payments').insert({ ...row, invoice_id: invoiceId });
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    const saldato = available != null && Math.abs(available - Number(cents) / 100) < 0.005;
    toast.success(payment ? t('Pagamento aggiornato') : t('Pagamento registrato'),
      saldato ? t('La fattura {n} risulta pagata.', { n: current?.number || '' }) : t('Fattura {n}: pagamento parziale.', { n: current?.number || '' }));
    onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="md"
      title={payment ? t('Modifica pagamento') : t('Registra pagamento')}
      description={current ? t('Fattura {n} · {cliente}', { n: current.number || '', cliente: current.client_name }) : t('Scegli la fattura pagata.')}
      footer={<>
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        <button className="btn btn--primary" onClick={save} disabled={busy || !valid}>{busy && <Spinner size={15} />}{payment ? t('Salva') : t('Registra')}</button>
      </>}>
      <div className="stack">
        {!invoice && !payment && (
          <Field label={t('Fattura')} htmlFor="pay-inv" required hint={openInvoices && !openInvoices.length ? t('Nessuna fattura emessa con un saldo da incassare.') : t('Solo le fatture emesse con un saldo aperto.')}>
            <select id="pay-inv" className="input select" value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} disabled={!openInvoices}>
              <option value="">{openInvoices ? t('Scegli una fattura…') : t('Caricamento…')}</option>
              {(openInvoices || []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.number} · {i.client_name} · {t('saldo {importo}', { importo: formatMoney(i.balance, i.currency) })}{i.due_date ? ` · ${t('scade {data}', { data: formatDay(i.due_date) })}` : ''}
                </option>
              ))}
            </select>
          </Field>
        )}
        {current && (
          <div className="paybox">
            <div><span>{t('Totale fattura')}</span><b>{formatMoney(current.total_amount, current.currency)}</b></div>
            <div><span>{t('Già pagato')}</span><b>{formatMoney(Number(current.paid_amount) - (payment ? Number(payment.amount) : 0), current.currency)}</b></div>
            <div><span>{t('Saldo')}</span><b className="paybox__due">{formatMoney(available, current.currency)}</b></div>
          </div>
        )}
        <div className="grid-2-tight">
          <Field label={t('Data del pagamento')} htmlFor="pay-date" required>
            <input id="pay-date" className="input" type="date" value={paidOn} max={todayIso()} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label={current ? t('Importo ({valuta})', { valuta: current.currency }) : t('Importo')} htmlFor="pay-amount" required error={amountErr}
            hint={available != null && !amountErr ? t('Un importo minore del saldo registra un pagamento parziale.') : undefined}>
            <input id="pay-amount" className="input num" inputMode="decimal" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
          </Field>
        </div>
        <Field label={t('Metodo')} htmlFor="pay-method">
          <select id="pay-method" className="input select" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD[m]}</option>)}
          </select>
        </Field>
        <Field label={t('Note')} htmlFor="pay-notes" hint={t('Facoltativo: riferimento del bonifico, chi ha pagato…')}>
          <textarea id="pay-notes" className="input" rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
