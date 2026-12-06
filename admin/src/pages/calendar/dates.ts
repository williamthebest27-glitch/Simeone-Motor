/* Date del calendario, sempre nell'ora locale del browser. */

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

export const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

const monthFmt = new Intl.DateTimeFormat('it-CH', { month: 'long', year: 'numeric' });
const dayFmt = new Intl.DateTimeFormat('it-CH', { day: 'numeric', month: 'short' });
export const monthLabel = (d: Date) => monthFmt.format(d).replace(/^./, (c) => c.toUpperCase());
export const shortDay = (d: Date) => dayFmt.format(d);
