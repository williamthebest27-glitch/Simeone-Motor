/* ============================================================
   Gestionale: tipi, etichette e conti di clienti, fatture,
   pagamenti e calendario.

   Il database è l'autorità (trigger in
   supabase/migrations/20261206120000_gestionale_fatture.sql):
   qui si rifanno gli stessi conti solo per l'anteprima nel
   modulo, con gli stessi arrotondamenti, in interi (BigInt)
   per non perdere centesimi con i numeri in virgola mobile.
   ============================================================ */
import { labels, t } from './i18n-core.ts';

export type Currency = 'CHF' | 'EUR';
export const CURRENCIES: Currency[] = ['CHF', 'EUR'];

export type InvoiceStatus = 'bozza' | 'emessa' | 'pagata' | 'annullata';
/** lo stato come si mostra: «scaduta» = emessa, non saldata, scadenza passata */
export type DisplayStatus = InvoiceStatus | 'scaduta';

export const INVOICE_STATUS = labels<DisplayStatus>({
  bozza: 'Bozza',
  emessa: 'Emessa',
  scaduta: 'Scaduta',
  pagata: 'Pagata',
  annullata: 'Annullata'
});

export type PaymentMethod = 'bonifico' | 'contanti' | 'carta' | 'twint' | 'paypal' | 'altro';
export const PAYMENT_METHOD = labels<PaymentMethod>({
  bonifico: 'Bonifico',
  contanti: 'Contanti',
  carta: 'Carta',
  twint: 'TWINT',
  paypal: 'PayPal',
  // non «Altro»: nel dizionario «Altro» è il menu «Mehr»
  altro: 'Altro metodo'
});
export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD) as PaymentMethod[];

export interface Client {
  id: string;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  postal_code: string;
  city: string;
  country: string;
  vat_number: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ClientOverview extends Client {
  invoices_count: number;
  drafts_count: number;
  invoiced_chf: number;
  invoiced_eur: number;
  balance_chf: number;
  balance_eur: number;
  last_issue_date: string | null;
}

/** Copia del cliente dentro la fattura (fotografia al momento dell'emissione). */
export interface InvoiceCustomer {
  name?: string;
  contact_person?: string;
  address?: string;
  postal_code?: string;
  city?: string;
  country?: string;
  email?: string;
  phone?: string;
  vat_number?: string;
}

export interface InvoiceLine {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  /** sconto in percentuale (0–100); assente = nessuno sconto */
  discount?: number;
}

export interface VatGroup {
  rate: number;
  net: number;
  vat: number;
}

export interface Invoice {
  id: string;
  number: string | null;
  year: number | null;
  seq: number | null;
  status: InvoiceStatus;
  client_id: string;
  customer: InvoiceCustomer;
  issuer: InvoiceSettings;
  lines: InvoiceLine[];
  currency: Currency;
  issue_date: string | null;
  due_date: string | null;
  notes: string;
  net_amount: number;
  vat_amount: number;
  total_amount: number;
  vat_breakdown: VatGroup[];
  issued_at: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  /** richiesta d'acquisto da cui è nata (null se creata a mano o se la richiesta è stata eliminata) */
  request_id: string | null;
}

/** Fattura vista dal dettaglio di una richiesta. */
export type RequestInvoice = Pick<Invoice, 'id' | 'number' | 'status' | 'currency' | 'total_amount' | 'due_date' | 'created_at'>;

/** «Scaduta» = emessa, non saldata, scadenza passata (come invoice_overview). */
export function displayStatus(i: { status: InvoiceStatus; due_date: string | null }): DisplayStatus {
  return i.status === 'emessa' && i.due_date && i.due_date < todayIso() ? 'scaduta' : i.status;
}

export interface InvoiceOverview {
  id: string;
  number: string | null;
  year: number | null;
  seq: number | null;
  status: InvoiceStatus;
  display_status: DisplayStatus;
  client_id: string;
  client_name: string;
  currency: Currency;
  issue_date: string | null;
  due_date: string | null;
  net_amount: number;
  vat_amount: number;
  total_amount: number;
  paid_amount: number;
  balance: number;
  payments_count: number;
  paid_at: string | null;
  issued_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  invoice_id: string;
  paid_on: string;
  amount: number;
  method: PaymentMethod;
  notes: string;
  created_at: string;
  created_by: string | null;
}

export interface PaymentOverview extends Payment {
  invoice_number: string | null;
  invoice_status: InvoiceStatus;
  currency: Currency;
  client_id: string;
  client_name: string;
}

export type EventKind = 'evento' | 'promemoria';
export interface CalendarEvent {
  id: string;
  title: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  done: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** Dati di chi emette le fatture (riga unica invoice_settings.data). */
export interface InvoiceSettings {
  ragione_sociale?: string;
  indirizzo?: string;
  cap?: string;
  citta?: string;
  paese?: string;
  email?: string;
  telefono?: string;
  sito?: string;
  partita_iva?: string;
  codice_fiscale?: string;
  iban?: string;
  /** IBAN svizzero (CH/LI) per la QR-fattura dei clienti in Svizzera, se diverso da `iban` */
  iban_qr?: string;
  bic?: string;
  banca?: string;
  intestatario?: string;
  /** davanti al numero: «IP-» fa «IP-2026-001» */
  prefisso?: string;
  valuta?: Currency;
  /** aliquota proposta per le righe nuove */
  iva_predefinita?: number;
  /** stampata quando una fattura non ha IVA (es. regime forfettario, esportazione) */
  nota_iva?: string;
  scadenza_giorni?: number;
  note_piede?: string;
}

export interface InvoiceStats {
  drafts: number;
  open_count: number;
  overdue_count: number;
  open: Partial<Record<Currency, number>>;
  overdue: Partial<Record<Currency, number>>;
  paid_year: Partial<Record<Currency, number>>;
  paid_month: Partial<Record<Currency, number>>;
}

/** Valori usati finché i dati di fatturazione non dicono altro. */
export const DEFAULT_VAT = 22;
export const DEFAULT_DUE_DAYS = 30;

/* ---------------- importi e date ---------------- */

const moneyFmt = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «CHF 1’234.50»: su fatture e pagamenti i centesimi ci sono sempre. */
export function formatMoney(n: number | null | undefined, currency: string = 'CHF'): string {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return `${currency} ${moneyFmt.format(Number(n))}`;
}

/** Somme per valuta, come testo: «CHF 120.00 · EUR 40.00» (o «—»). */
export function formatByCurrency(m: Partial<Record<Currency, number>> | null | undefined, zero = '—'): string {
  const parts = CURRENCIES.filter((c) => Number(m?.[c]) > 0).map((c) => formatMoney(Number(m![c]), c));
  return parts.length ? parts.join(' · ') : zero;
}

/** Oggi in Svizzera/Italia come «aaaa-mm-gg». */
export function todayIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(new Date());
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** «2026-12-06» → «06.12.2026» (data di calendario, senza fuso). */
export function formatDay(iso: string | null | undefined): string {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

/** Numero da mostrare: le bozze non ne hanno ancora uno. */
export const invoiceLabel = (i: { number: string | null }) => i.number || t('Bozza');

/* ---------------- righe e totali ---------------- */

/** Una riga come la si scrive nel modulo: tutto testo, anche i numeri. */
export interface LineDraft {
  description: string;
  quantity: string;
  unit_price: string;
  vat_rate: string;
  /** sconto % (vuoto = nessuno) */
  discount: string;
}

/**
 * Da testo a intero scalato, arrotondato come round() di Postgres
 * (metà lontano dallo zero): «29,90» con 2 decimali → 2990n.
 * Accetta virgola o punto e gli apostrofi delle migliaia.
 */
export function parseScaled(text: string, decimals: number): bigint | null {
  const txt = text.trim().replace(/['’\s]/g, '').replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(txt)) return null;
  const neg = txt.startsWith('-');
  const [int, frac = ''] = txt.replace('-', '').split('.');
  const digits = (frac + '0'.repeat(decimals + 1)).slice(0, decimals + 1);
  let v = BigInt((int || '0') + digits.slice(0, decimals));
  if (Number(digits[decimals]) >= 5) v += 1n;
  return neg ? -v : v;
}

/** Divisione intera arrotondata a metà lontano dallo zero. */
function roundDiv(a: bigint, b: bigint): bigint {
  const neg = a < 0n;
  const abs = neg ? -a : a;
  const q = (abs * 2n + b) / (2n * b);
  return neg ? -q : q;
}

export interface LineCheck {
  ok: boolean;
  /** messaggio per la riga, se non valida */
  error?: string;
  /** importo della riga, sconto compreso */
  amountCents: bigint;
  /** importo della riga senza sconto */
  grossCents: bigint;
  rateHundredths: bigint;
}

/**
 * Importo in centesimi come invoice_totals():
 * round(quantità × prezzo × (100 − sconto) / 100, 2).
 * Interi scalati: q ×1000, p ×100, sconto ×100 → centesimi = q·p·(10000 − s) / 10⁷.
 */
function amountCents(q: bigint, p: bigint, d: bigint): bigint {
  return roundDiv(q * p * (10000n - d), 10_000_000n);
}

export function checkLine(l: LineDraft): LineCheck {
  const q = parseScaled(l.quantity, 3);
  const p = parseScaled(l.unit_price, 2);
  const r = l.vat_rate.trim() === '' ? 0n : parseScaled(l.vat_rate, 2);
  const d = (l.discount ?? '').trim() === '' ? 0n : parseScaled(l.discount, 2);
  const zero = { amountCents: 0n, grossCents: 0n, rateHundredths: 0n };
  if (!l.description.trim()) return { ok: false, error: t('Descrizione mancante'), ...zero };
  if (q === null || q <= 0n) return { ok: false, error: t('Quantità non valida'), ...zero };
  if (p === null) return { ok: false, error: t('Prezzo non valido'), ...zero };
  if (d === null || d < 0n || d > 10000n) return { ok: false, error: t('Sconto da 0 a 100%'), ...zero };
  if (r === null || r < 0n || r > 10000n) return { ok: false, error: t('IVA da 0 a 100'), ...zero };
  return { ok: true, amountCents: amountCents(q, p, d), grossCents: amountCents(q, p, 0n), rateHundredths: r };
}

export interface Totals {
  net: number;
  vat: number;
  total: number;
  groups: VatGroup[];
  /** somma delle righe prima degli sconti in percentuale */
  gross: number;
  /** quanto tolgono gli sconti in percentuale (0 se nessuna riga ne ha) */
  discount: number;
}

/**
 * Stesso conto del trigger: importo per riga (sconto compreso)
 * arrotondato al centesimo, IVA per aliquota arrotondata,
 * totale = somma. Le righe non valide non entrano nel conto.
 */
export function computeTotals(lines: LineDraft[]): Totals {
  const byRate = new Map<bigint, bigint>();
  let gross = 0n;
  let lineSum = 0n;
  for (const l of lines) {
    const c = checkLine(l);
    if (!c.ok) continue;
    byRate.set(c.rateHundredths, (byRate.get(c.rateHundredths) || 0n) + c.amountCents);
    gross += c.grossCents;
    lineSum += c.amountCents;
  }
  let net = 0n;
  let vat = 0n;
  const groups: VatGroup[] = [];
  for (const [rate, n] of [...byRate.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))) {
    const v = roundDiv(n * rate, 10000n);
    net += n;
    vat += v;
    groups.push({ rate: Number(rate) / 100, net: Number(n) / 100, vat: Number(v) / 100 });
  }
  return {
    net: Number(net) / 100, vat: Number(vat) / 100, total: Number(net + vat) / 100, groups,
    gross: Number(gross) / 100, discount: Number(gross - lineSum) / 100
  };
}

/** Da numero a testo scrivibile: 49 → «49», 29.9 → «29.90». */
export function priceText(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function lineToDraft(l: InvoiceLine): LineDraft {
  return {
    description: l.description, quantity: String(Number(l.quantity)), unit_price: priceText(Number(l.unit_price)), vat_rate: String(Number(l.vat_rate)),
    discount: Number(l.discount) > 0 ? String(Number(l.discount)) : ''
  };
}

/** Righe valide del modulo, nel formato salvato dal database (lo sconto solo se c'è). */
export function draftToLines(lines: LineDraft[]): InvoiceLine[] {
  return lines
    .filter((l) => l.description.trim() || l.unit_price.trim())
    .map((l) => {
      const d = (l.discount ?? '').trim() === '' ? 0 : Number(l.discount.replace(',', '.'));
      return {
        description: l.description.trim(),
        quantity: Number(l.quantity.replace(',', '.')),
        unit_price: Number(l.unit_price.replace(/['’\s]/g, '').replace(',', '.')),
        vat_rate: l.vat_rate.trim() === '' ? 0 : Number(l.vat_rate.replace(',', '.')),
        ...(d !== 0 ? { discount: d } : {})
      };
    });
}

/** Importo della riga salvata, sconto compreso. */
export function lineAmount(l: InvoiceLine): number {
  const d = Number(l.discount) > 0 ? parseScaled(String(l.discount), 2)! : 0n;
  return Number(amountCents(parseScaled(String(l.quantity), 3)!, parseScaled(String(l.unit_price), 2)!, d)) / 100;
}

/** Almeno una riga con sconto in percentuale: serve la colonna «Sconto». */
export const hasDiscount = (lines: { discount?: number | string }[]) => lines.some((l) => Number(l.discount) > 0);

/** «22» → «22%», «8.1» → «8.1%». */
export const formatRate = (r: number) => `${Number(r).toLocaleString('de-CH', { maximumFractionDigits: 2 })}%`;

/** Indirizzo su più righe, senza buchi. */
export function addressLines(c: { address?: string; postal_code?: string; city?: string; country?: string }): string[] {
  return [c.address || '', [c.postal_code, c.city].filter(Boolean).join(' '), c.country || ''].filter((s) => s.trim());
}
