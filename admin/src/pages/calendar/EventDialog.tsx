import { useEffect, useState } from 'react';
import { Bell, CalendarDays, Trash2 } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import type { CalendarEvent, EventKind } from '../../lib/fatture';
import { Field, Spinner, Switch } from '../../ui/kit';
import { Modal, useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { t } from '../../lib/i18n';
import { dateKey, timeKey } from './dates';

/** Valori di partenza per un evento nuovo (giorno e ora cliccati). */
export interface EventSeed { date: string; time?: string; allDay?: boolean }

export function EventDialog({ open, event, seed, onClose, onSaved }: {
  open: boolean;
  event?: CalendarEvent | null;
  seed?: EventSeed | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<EventKind>('evento');
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTouched(false);
    if (event) {
      const s = new Date(event.starts_at);
      const e = event.ends_at ? new Date(event.ends_at) : null;
      setTitle(event.title);
      setKind(event.kind);
      setAllDay(event.all_day);
      setStartDate(dateKey(s));
      setStartTime(event.all_day ? '09:00' : timeKey(s));
      setEndDate(e ? dateKey(e) : '');
      setEndTime(e && !event.all_day ? timeKey(e) : '');
      setNotes(event.notes);
      setDone(event.done);
    } else {
      const time0 = seed?.time || '09:00';
      const [h, m] = time0.split(':').map(Number);
      setTitle('');
      setKind('evento');
      setAllDay(!!seed?.allDay);
      setStartDate(seed?.date || dateKey(new Date()));
      setStartTime(time0);
      setEndDate('');
      setEndTime(`${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      setNotes('');
      setDone(false);
    }
  }, [open, event, seed]);

  // inizio e fine come istanti (ora locale del browser)
  const start = startDate ? new Date(`${startDate}T${allDay ? '00:00' : startTime || '00:00'}`) : null;
  const hasEnd = kind === 'evento' && (allDay ? !!endDate && endDate !== startDate : !!endTime);
  const end = hasEnd ? new Date(`${endDate || startDate}T${allDay ? '00:00' : endTime}`) : null;
  const titleErr = touched && !title.trim() ? t('Il titolo è obbligatorio.') : null;
  const endErr = start && end && end < start ? t('La fine è prima dell\'inizio.') : null;

  async function save() {
    setTouched(true);
    if (!title.trim() || !start || Number.isNaN(start.getTime()) || endErr) return;
    setBusy(true);
    setError(null);
    const row = {
      title: title.trim(), kind, all_day: allDay, notes: notes.trim(), done: kind === 'promemoria' ? done : false,
      starts_at: start.toISOString(), ends_at: end ? end.toISOString() : null
    };
    const { error: err } = event
      ? await sb().from('calendar_events').update(row).eq('id', event.id)
      : await sb().from('calendar_events').insert(row);
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    toast.success(event ? t('Salvato') : kind === 'promemoria' ? t('Promemoria aggiunto') : t('Evento aggiunto'), row.title);
    onSaved();
  }

  async function remove() {
    if (!event) return;
    const ok = await confirm({ title: t('Eliminare «{titolo}»?', { titolo: event.title }), text: t('L\'elemento verrà tolto dal calendario. Non si può annullare.'), confirmLabel: t('Elimina'), danger: true });
    if (!ok) return;
    setBusy(true);
    const { error: err } = await sb().from('calendar_events').delete().eq('id', event.id);
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    toast.success(t('Eliminato dal calendario'));
    onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="md"
      title={event ? (event.kind === 'promemoria' ? t('Promemoria') : t('Evento')) : t('Nuovo nel calendario')}
      footer={<>
        {event && <button className="btn btn--danger-ghost" onClick={remove} disabled={busy}><Trash2 size={15} />{t('Elimina')}</button>}
        <span className="spacer" />
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        <button className="btn btn--primary" onClick={save} disabled={busy}>{busy && <Spinner size={15} />}{event ? t('Salva') : t('Aggiungi')}</button>
      </>}>
      <div className="stack">
        <div className="seg" role="radiogroup" aria-label={t('Tipo')}>
          <button type="button" role="radio" aria-checked={kind === 'evento'} className={`seg__btn${kind === 'evento' ? ' is-on' : ''}`} onClick={() => setKind('evento')}><CalendarDays size={15} />{t('Evento')}</button>
          <button type="button" role="radio" aria-checked={kind === 'promemoria'} className={`seg__btn${kind === 'promemoria' ? ' is-on' : ''}`} onClick={() => setKind('promemoria')}><Bell size={15} />{t('Promemoria')}</button>
        </div>
        <Field label={t('Titolo')} htmlFor="ev-title" required error={titleErr}>
          <input id="ev-title" className="input" value={title} maxLength={200} data-autofocus
            placeholder={kind === 'promemoria' ? t('Es. Richiamare il cliente per il preventivo') : t('Es. Consegna cerchi, appuntamento in officina')}
            onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Switch checked={allDay} onChange={setAllDay} label={t('Tutto il giorno')} />
        <div className="grid-2-tight">
          <Field label={kind === 'promemoria' ? t('Giorno') : t('Inizio')} htmlFor="ev-sd" required>
            <input id="ev-sd" className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          {!allDay && (
            <Field label={t('Ora')} htmlFor="ev-st">
              <input id="ev-st" className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
          )}
        </div>
        {kind === 'evento' && (
          <div className="grid-2-tight">
            <Field label={allDay ? t('Fino al (facoltativo)') : t('Fine (facoltativa)')} htmlFor="ev-ed" error={endErr} hint={allDay ? t('Per eventi di più giorni.') : t('Vuoto = un\'ora.')}>
              <input id="ev-ed" className="input" type="date" value={endDate || (allDay ? '' : startDate)} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
            {!allDay && (
              <Field label={t('Ora di fine')} htmlFor="ev-et">
                <input id="ev-et" className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </Field>
            )}
          </div>
        )}
        <Field label={t('Note')} htmlFor="ev-notes">
          <textarea id="ev-notes" className="input" rows={3} value={notes} maxLength={5000} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {kind === 'promemoria' && event && (
          <label className="check-inline"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />{t('Fatto')}</label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
