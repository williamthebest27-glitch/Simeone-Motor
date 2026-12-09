/* Date del calendario, sempre nell'ora locale del browser. */
import { uiLang, uiLocale } from '../../lib/i18n';

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → «aaaa-mm-gg» (giorno locale). */
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Date → «hh:mm» (ora locale). */
export const timeKey = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** «aaaa-mm-gg» → mezzanotte locale. */
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  return x;
}

/** Lunedì della settimana. */
export function startOfWeek(d: Date): Date {
  const day = (d.getDay() + 6) % 7;
  return addDays(d, -day);
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const WEEKDAYS_IT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const WEEKDAYS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
/** Giorni della settimana abbreviati (da lunedì) nella lingua del pannello. */
export const weekdays = () => (uiLang() === 'de' ? WEEKDAYS_DE : WEEKDAYS_IT);

// mesi e giorni nella lingua del pannello: il formatter si crea al momento
export const monthLabel = (d: Date) =>
  new Intl.DateTimeFormat(uiLocale(), { month: 'long', year: 'numeric' }).format(d).replace(/^./, (c) => c.toUpperCase());
export const shortDay = (d: Date) => new Intl.DateTimeFormat(uiLocale(), { day: 'numeric', month: 'short' }).format(d);
