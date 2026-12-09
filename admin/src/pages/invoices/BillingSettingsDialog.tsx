import { useEffect, useState } from 'react';
import { CircleCheck, Lock, QrCode } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { errorMessage } from '../../lib/errors';
import { CURRENCIES, DEFAULT_DUE_DAYS, DEFAULT_VAT, parseScaled, type Currency, type InvoiceSettings } from '../../lib/fatture';
import { normalizeIban, qrBillPossible, swissIbanValid } from '../../lib/qrfattura';
import { Field, Spinner } from '../../ui/kit';
import { Modal } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { t } from '../../lib/i18n';

/** Senza nome, indirizzo e IBAN la fattura esce senza intestazione né modo di pagarla. */
export function billingIncomplete(s: InvoiceSettings): boolean {
  return !s.ragione_sociale?.trim() || !s.indirizzo?.trim() || !s.iban?.trim();
}

type TextKey = Exclude<keyof InvoiceSettings, 'valuta' | 'iva_predefinita' | 'scadenza_giorni'>;
type Form = Record<TextKey, string> & { valuta: Currency; iva_predefinita: string; scadenza_giorni: string };

const TEXT_KEYS: TextKey[] = ['ragione_sociale', 'indirizzo', 'cap', 'citta', 'paese', 'email', 'telefono', 'sito', 'partita_iva',
  'codice_fiscale', 'iban', 'iban_qr', 'bic', 'banca', 'intestatario', 'prefisso', 'nota_iva', 'note_piede'];

function toForm(s: InvoiceSettings): Form {
  const f = Object.fromEntries(TEXT_KEYS.map((k) => [k, String(s[k] ?? '')])) as Record<TextKey, string>;
  return {
    ...f,
    valuta: s.valuta || 'CHF',
    iva_predefinita: s.iva_predefinita != null ? String(s.iva_predefinita) : '',
    scadenza_giorni: s.scadenza_giorni != null ? String(s.scadenza_giorni) : ''
  };
}

/**
 * Dati di chi emette le fatture: intestazione, coordinate bancarie,
 * numerazione e valori proposti. Li modifica solo il titolare; ogni
 * fattura emessa se ne porta dietro una copia.
 */
export function BillingSettingsDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (s: InvoiceSettings) => void }) {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setF(null);
    let alive = true;
    sb().from('invoice_settings').select('data').maybeSingle().then(({ data, error: err }) => {
      if (!alive) return;
      if (err) { setError(errorMessage(err)); return; }
      setF(toForm(((data as { data: InvoiceSettings } | null)?.data || {}) as InvoiceSettings));
    });
    return () => { alive = false; };
  }, [open]);

  const set = (k: keyof Form) => (v: string) => setF((p) => (p ? { ...p, [k]: v } : p));
  const ro = !isOwner;

  const vat = f?.iva_predefinita.trim() ? parseScaled(f.iva_predefinita, 2) : null;
  const vatErr = f?.iva_predefinita.trim() && (vat === null || vat < 0n || vat > 10000n) ? t('Da 0 a 100.') : null;
  const days = f?.scadenza_giorni.trim() ? Number(f.scadenza_giorni) : null;
  const daysErr = days !== null && (!Number.isInteger(days) || days < 0 || days > 365) ? t('Da 0 a 365 giorni.') : null;
  const prefErr = f && !/^[A-Za-z0-9/_-]{0,10}$/.test(f.prefisso.trim()) ? t('Massimo 10 caratteri fra lettere, numeri, «-», «/» e «_».') : null;
  const qrIbanErr = f?.iban_qr.trim() && !swissIbanValid(f.iban_qr) ? t('Serve un IBAN svizzero o del Liechtenstein (CH… / LI…) con le cifre giuste.') : null;
  // stessa regola della stampa: con questi dati la QR-fattura si può fare?
  const qrCheck = f ? qrBillPossible({
    iban: f.iban, iban_qr: f.iban_qr, intestatario: f.intestatario, ragione_sociale: f.ragione_sociale,
    indirizzo: f.indirizzo, cap: f.cap, citta: f.citta, paese: f.paese
  }) : null;

  async function save() {
    if (!f || vatErr || daysErr || prefErr || qrIbanErr) return;
    setBusy(true);
    setError(null);
    const data: InvoiceSettings = {};
    for (const k of TEXT_KEYS) { const v = f[k].trim(); if (v) data[k] = v; }
    if (data.iban) data.iban = data.iban.replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
    if (data.iban_qr) data.iban_qr = normalizeIban(data.iban_qr).replace(/(.{4})/g, '$1 ').trim();
    data.valuta = f.valuta;
    if (vat !== null) data.iva_predefinita = Number(vat) / 100;
    if (days !== null) data.scadenza_giorni = days;
    const { error: err, data: rows } = await sb().from('invoice_settings').update({ data }).eq('id', true).select('data');
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    if (!rows?.length) { setError(t('Salvataggio non riuscito: solo il titolare può cambiare i dati di fatturazione.')); return; }
    toast.success(t('Dati di fatturazione salvati'), t('Valgono per le fatture emesse da adesso in poi.'));
    onSaved(data);
  }

  const input = (k: TextKey, label: string, opts: { hint?: string; placeholder?: string; max?: number; type?: string; mono?: boolean; error?: string | null } = {}) => (
    <Field label={label} htmlFor={`bs-${k}`} hint={opts.hint} error={opts.error}>
      <input id={`bs-${k}`} className={`input${opts.mono ? ' mono' : ''}`} type={opts.type || 'text'} value={f![k]} maxLength={opts.max || 160}
        placeholder={opts.placeholder} readOnly={ro} onChange={(e) => set(k)(e.target.value)} />
    </Field>
  );

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="lg" title={t('Dati di fatturazione')}
      description={t('Intestazione, coordinate bancarie e numerazione. Ogni fattura emessa ne conserva una copia: cambiarli non tocca le fatture già emesse.')}
      footer={<>
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{ro ? t('Chiudi') : t('Annulla')}</button>
        {!ro && <button className="btn btn--primary" onClick={save} disabled={busy || !f || !!vatErr || !!daysErr || !!prefErr || !!qrIbanErr}>{busy && <Spinner size={15} />}{t('Salva')}</button>}
      </>}>
      {!f ? (error ? <p className="form-error" role="alert">{error}</p> : <div className="page-loader"><Spinner /></div>) : (
        <div className="stack">
          {ro && <p className="lock"><Lock size={13} />{t('Solo il titolare può modificare questi dati.')}</p>}
          <div className="divider-label">{t('Intestazione')}</div>
          <div className="grid-2-tight">
            {input('ragione_sociale', t('Ragione sociale'), { placeholder: 'Imperial Performance' })}
            {input('partita_iva', t('Partita IVA / UID'), { max: 40 })}
          </div>
          {input('indirizzo', t('Indirizzo'), { placeholder: t('Via e numero'), max: 200 })}
          <div className="grid-3-tight">
            {input('cap', t('CAP'), { max: 12 })}
            {input('citta', t('Località'), { max: 100 })}
            {input('paese', t('Paese'), { max: 60 })}
          </div>
          <div className="grid-3-tight">
            {input('email', t('Email'), { type: 'email', max: 254 })}
            {input('telefono', t('Telefono'), { max: 40 })}
            {input('sito', t('Sito web'), { max: 120 })}
          </div>
          {input('codice_fiscale', t('Codice fiscale'), { max: 40, hint: t('Facoltativo, se diverso dalla partita IVA.') })}

          <div className="divider-label">{t('Pagamento')}</div>
          <div className="grid-2-tight">
            {input('iban', 'IBAN', { mono: true, max: 42 })}
            {input('bic', 'BIC / SWIFT', { mono: true, max: 11 })}
            {input('banca', t('Banca'), { max: 120 })}
            {input('intestatario', t('Intestatario del conto'), { hint: t('Se diverso dalla ragione sociale.') })}
          </div>

          <div className="divider-label">{t('QR-fattura per i clienti in Svizzera')}</div>
          {input('iban_qr', t('IBAN svizzero per la QR-fattura'), {
            mono: true, max: 42, error: qrIbanErr, placeholder: 'CH.. .... .... .... .... .',
            hint: t('Conto svizzero (CH) o del Liechtenstein (LI) su cui i clienti in Svizzera pagano con la QR-fattura. Vuoto: si usa l\'IBAN qui sopra, se è svizzero. Con un QR-IBAN il riferimento è quello QR a 27 cifre.')
          })}
          {qrCheck && (qrCheck.ok
            ? <p className="notice notice--ok" style={{ margin: 0 }}><CircleCheck size={16} /><span>{t('Le fatture emesse per clienti con paese «Svizzera» avranno in fondo la QR-fattura per il bonifico. Le altre no.')}</span></p>
            : <p className="notice" style={{ margin: 0 }}><QrCode size={16} /><span>{qrCheck.reason} {t('Le fatture per la Svizzera usciranno senza QR-fattura.')}</span></p>)}

          <div className="divider-label">{t('Numerazione e valori proposti')}</div>
          <div className="grid-3-tight">
            {input('prefisso', t('Prefisso del numero'), { max: 10, hint: f.prefisso.trim() ? t('Esempio: {numero}', { numero: `${f.prefisso.trim()}${new Date().getFullYear()}-001` }) : t('Vuoto: {numero}', { numero: `${new Date().getFullYear()}-001` }), error: prefErr })}
            <Field label={t('Valuta proposta')} htmlFor="bs-valuta">
              <select id="bs-valuta" className="input select" value={f.valuta} disabled={ro} onChange={(e) => set('valuta')(e.target.value)}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('Scadenza (giorni)')} htmlFor="bs-days" error={daysErr} hint={t('Vuoto: {n}. 0 = a vista.', { n: DEFAULT_DUE_DAYS })}>
              <input id="bs-days" className="input num" inputMode="numeric" value={f.scadenza_giorni} readOnly={ro} onChange={(e) => set('scadenza_giorni')(e.target.value)} />
            </Field>
          </div>
          <div className="grid-2-tight">
            <Field label={t('IVA proposta per le righe nuove (%)')} htmlFor="bs-iva" error={vatErr}
              hint={t('Vuoto: {n}%. Si può cambiare su ogni riga. 0 se non applichi l\'IVA.', { n: DEFAULT_VAT })}>
              <input id="bs-iva" className="input num" inputMode="decimal" value={f.iva_predefinita} readOnly={ro} onChange={(e) => set('iva_predefinita')(e.target.value)} />
            </Field>
            {input('nota_iva', t('Nota quando l\'IVA è zero'), { max: 300, hint: t('Stampata sulle fatture senza IVA (es. regime forfettario, esportazione).') })}
          </div>
          <Field label={t('Nota a piè di pagina')} htmlFor="bs-note_piede" hint={t('Stampata in piccolo in fondo a ogni fattura.')}>
            <textarea id="bs-note_piede" className="input" rows={2} value={f.note_piede} maxLength={500} readOnly={ro} onChange={(e) => set('note_piede')(e.target.value)} />
          </Field>
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
      )}
    </Modal>
  );
}
