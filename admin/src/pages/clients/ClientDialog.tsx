import { useEffect, useState } from 'react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import type { Client } from '../../lib/fatture';
import { Field, Spinner } from '../../ui/kit';
import { Modal } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { t } from '../../lib/i18n';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Form = Pick<Client, 'name' | 'contact_person' | 'email' | 'phone' | 'address' | 'postal_code' | 'city' | 'country' | 'vat_number' | 'notes'>;
const EMPTY: Form = { name: '', contact_person: '', email: '', phone: '', address: '', postal_code: '', city: '', country: '', vat_number: '', notes: '' };

/** Crea o modifica un cliente. Restituisce il cliente salvato. */
export function ClientDialog({ open, client, onClose, onSaved }: {
  open: boolean;
  client?: Client | null;
  onClose: () => void;
  onSaved: (c: Client) => void;
}) {
  const toast = useToast();
  const [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF(client ? {
      name: client.name, contact_person: client.contact_person, email: client.email, phone: client.phone,
      address: client.address, postal_code: client.postal_code, city: client.city, country: client.country,
      vat_number: client.vat_number, notes: client.notes
    } : EMPTY);
    setError(null);
    setTouched(false);
  }, [open, client]);

  const set = (k: keyof Form) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const nameErr = touched && !f.name.trim() ? t('Il nome è obbligatorio.') : null;
  const mailErr = f.email.trim() && !EMAIL_RE.test(f.email.trim()) ? t('Indirizzo email non valido.') : null;

  async function save() {
    setTouched(true);
    setError(null);
    if (!f.name.trim() || mailErr) return;
    setBusy(true);
    const row = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as Form;
    const q = client
      ? sb().from('clients').update(row).eq('id', client.id).select().single()
      : sb().from('clients').insert(row).select().single();
    const { data, error: err } = await q;
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    toast.success(client ? t('Cliente aggiornato') : t('Cliente creato'), (data as Client).name);
    onSaved(data as Client);
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="lg"
      title={client ? t('Modifica cliente') : t('Nuovo cliente')}
      description={t('Questi dati finiscono nell\'intestazione delle fatture. Una fattura già emessa conserva quelli del giorno in cui è stata emessa.')}
      footer={<>
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        <button className="btn btn--primary" onClick={save} disabled={busy}>{busy && <Spinner size={15} />}{client ? t('Salva modifiche') : t('Crea cliente')}</button>
      </>}>
      <div className="stack">
        <div className="grid-2-tight">
          <Field label={t('Nome e cognome o ragione sociale')} htmlFor="cl-name" required error={nameErr}>
            <input id="cl-name" className="input" value={f.name} maxLength={160} onChange={(e) => set('name')(e.target.value)} data-autofocus />
          </Field>
          <Field label={t('Alla cortese attenzione di')} htmlFor="cl-ref" hint={t('Facoltativo: la persona di riferimento.')}>
            <input id="cl-ref" className="input" value={f.contact_person} maxLength={120} onChange={(e) => set('contact_person')(e.target.value)} />
          </Field>
          <Field label={t('Email')} htmlFor="cl-mail" error={mailErr}>
            <input id="cl-mail" className="input" type="email" value={f.email} maxLength={254} onChange={(e) => set('email')(e.target.value)} />
          </Field>
          <Field label={t('Telefono')} htmlFor="cl-tel">
            <input id="cl-tel" className="input" type="tel" value={f.phone} maxLength={40} onChange={(e) => set('phone')(e.target.value)} />
          </Field>
        </div>
        <Field label={t('Indirizzo')} htmlFor="cl-addr">
          <input id="cl-addr" className="input" value={f.address} maxLength={200} placeholder={t('Via e numero')} onChange={(e) => set('address')(e.target.value)} />
        </Field>
        <div className="grid-3-tight">
          <Field label={t('CAP')} htmlFor="cl-cap">
            <input id="cl-cap" className="input" value={f.postal_code} maxLength={12} onChange={(e) => set('postal_code')(e.target.value)} />
          </Field>
          <Field label={t('Località')} htmlFor="cl-city">
            <input id="cl-city" className="input" value={f.city} maxLength={100} onChange={(e) => set('city')(e.target.value)} />
          </Field>
          <Field label={t('Paese')} htmlFor="cl-country">
            <input id="cl-country" className="input" value={f.country} maxLength={60} placeholder={t('Italia, Svizzera…')} onChange={(e) => set('country')(e.target.value)} />
          </Field>
        </div>
        <Field label={t('Partita IVA / UID')} htmlFor="cl-vat" hint={t('Partita IVA, numero UID/IDE svizzero (CHE-…) o codice fiscale.')}>
          <input id="cl-vat" className="input" value={f.vat_number} maxLength={40} onChange={(e) => set('vat_number')(e.target.value)} />
        </Field>
        <Field label={t('Note interne')} htmlFor="cl-notes" hint={t('Visibili solo nel pannello, non vanno in fattura.')}>
          <textarea id="cl-notes" className="input" rows={3} value={f.notes} maxLength={5000} onChange={(e) => set('notes')(e.target.value)} />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
