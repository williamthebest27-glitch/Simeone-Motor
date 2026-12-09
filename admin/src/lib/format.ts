import type { AdminRole, Availability, Badge, Lang, ProductStatus, RequestStatus } from './types';
import { labels, t, uiLang, uiLocale } from './i18n';

/* Etichette tradotte quando si leggono (lingua del pannello): si usano come mappe normali. */
export const PRODUCT_STATUS = labels<ProductStatus>({
  draft: 'Bozza',
  published: 'Pubblicato',
  archived: 'Archiviato'
});

export const AVAILABILITY = labels<Availability>({
  in_stock: 'Disponibile',
  on_order: 'Su ordinazione',
  unavailable: 'Non disponibile'
});

export const REQUEST_STATUS = labels<RequestStatus>({
  new: 'Nuova',
  in_progress: 'In lavorazione',
  quote_sent: 'Preventivo inviato',
  awaiting_reply: 'In attesa di risposta',
  closed: 'Conclusa',
  cancelled: 'Annullata'
});
export const REQUEST_STATUS_ORDER: RequestStatus[] = ['new', 'in_progress', 'quote_sent', 'awaiting_reply', 'closed', 'cancelled'];

type BadgeKey = Exclude<Badge, null>;
export const BADGE = labels<BadgeKey>({
  new: 'Novità',
  sale: 'In offerta',
  clearance: 'Liquidazione'
});

export const ROLE = labels<AdminRole>({
  owner: 'Titolare',
  staff: 'Staff'
});

/* Formati di data nella lingua del pannello (formato svizzero: 09.12.2026),
   creati al momento e tenuti da parte per lingua. */
const formatter = new Map<string, Intl.DateTimeFormat | Intl.RelativeTimeFormat>();
function dateFmt(withTime: boolean): Intl.DateTimeFormat {
  const loc = uiLocale();
  const key = `${loc}|${withTime ? 'dt' : 'd'}`;
  let f = formatter.get(key) as Intl.DateTimeFormat | undefined;
  if (!f) {
    f = new Intl.DateTimeFormat(loc, withTime
      ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: '2-digit', year: 'numeric' });
    formatter.set(key, f);
  }
  return f;
}
function relFmt(): Intl.RelativeTimeFormat {
  const lang = uiLang();
  const key = `${lang}|rel`;
  let f = formatter.get(key) as Intl.RelativeTimeFormat | undefined;
  if (!f) {
    f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    formatter.set(key, f);
  }
  return f;
}

export const formatDate = (s: string | null | undefined) => (s ? dateFmt(false).format(new Date(s)) : '—');
export const formatDateTime = (s: string | null | undefined) => (s ? dateFmt(true).format(new Date(s)) : '—');

export function timeAgo(s: string | null | undefined): string {
  if (!s) return '—';
  const diff = (new Date(s).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return t('adesso');
  if (abs < 3600) return relFmt().format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return relFmt().format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 7) return relFmt().format(Math.round(diff / 86400), 'day');
  return formatDate(s);
}

/** Percorso della pagina prodotto sul sito, nella lingua scelta (lo slug è uguale per tutte). */
export const PRODUCT_SEG: Record<Lang, string> = { it: 'prodotti', de: 'produkte', fr: 'produits', en: 'products' };
export const productPath = (lang: Lang, slug: string) => `/${lang}/${PRODUCT_SEG[lang]}/${encodeURIComponent(slug)}`;

export function formatPrice(n: number | null | undefined, currency = 'CHF'): string {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  return `${currency} ${new Intl.NumberFormat('de-CH', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v)}`;
}

export function formatBytes(n: number | null | undefined): string {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/×/g, 'x')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150)
    .replace(/-+$/, '');
}

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function initials(name: string, email = ''): string {
  const src = name.trim() || email;
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

/** Escape per i filtri ilike di PostgREST. */
export function likeTerm(q: string): string {
  return `%${q.trim().toLowerCase().replace(/[%_\\]/g, (m) => '\\' + m)}%`;
}

/** Attributi che possono contenere più valori separati da ", ". */
export const LISTA_ATTR = new Set(['foratura', 'diametro', 'larghezza', 'foro_centrale']);

export function formatSpecValue(v: unknown, unit = '', key = ''): string {
  if (v == null || v === '') return '';
  let s = String(v);
  if (key === 'foratura') s = s.replace(/x/gi, '×');
  if (!unit) return s;
  const conUnita = (x: string) => (unit === '"' || unit === 'J' ? `${x}${unit}` : `${x} ${unit}`);
  // un elenco ("19, 20" = set con due diametri) prende l'unità su ogni valore
  return LISTA_ATTR.has(key) ? s.split(', ').map(conUnita).join(', ') : conUnita(s);
}
