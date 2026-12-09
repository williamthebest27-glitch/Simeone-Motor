/* ============================================================
   QR-fattura svizzera (Swiss QR Code, Implementation Guidelines
   QR-bill v2.3), ripresa dal gestionale LyamFlow.

   Solo per le fatture a clienti in SVIZZERA: le altre si pagano
   con il bonifico normale e non hanno la sezione pagamento.

   Il codice contiene 31 righe in ordine fisso: tipo, versione,
   IBAN, chi incassa (indirizzo strutturato: dal 21.11.2025 le
   banche rifiutano quello a righe libere), sette righe vuote,
   importo e valuta, chi paga, riferimento, messaggio, «EPD».
   Il riferimento dipende dall'IBAN: QR-IBAN (IID 30000–31999) →
   riferimento QR a 27 cifre; IBAN normale → riferimento
   creditore ISO 11649 («RF…») ricavato dal numero di fattura.
   ============================================================ */
import QRCode from 'qrcode';
import type { Currency, InvoiceCustomer, InvoiceSettings } from './fatture';
import { t } from './i18n-core.ts';

export type RefType = 'QRR' | 'SCOR' | 'NON';

export interface QrAddress {
  name: string;
  street: string;
  number: string;
  zip: string;
  city: string;
  country: string;
}

export interface QrBill {
  /** il testo dentro il quadrato */
  payload: string;
  /** IBAN a gruppi di quattro, come si stampa */
  ibanPrinted: string;
  refType: RefType;
  /** riferimento spaziato per la lettura (vuoto se non c'è) */
  refPrinted: string;
  creditor: QrAddress;
  /** null quando l'indirizzo di chi paga non è completo: riquadro da compilare a mano */
  debtor: QrAddress | null;
  /** «1800.00» */
  amount: string;
  currency: Currency;
  message: string;
}

export type QrResult = { ok: true; qr: QrBill } | { ok: false; reason: string };

/* ---------------- IBAN ---------------- */

export const normalizeIban = (v: string) => v.replace(/\s+/g, '').toUpperCase();
export const formatIban = (v: string) => normalizeIban(v).replace(/(.{4})/g, '$1 ').trim();

/** IBAN svizzero o del Liechtenstein con le cifre di controllo giuste (mod 97). */
export function swissIbanValid(v: string): boolean {
  const iban = normalizeIban(v);
  if (!/^(CH|LI)\d{7}[0-9A-Z]{12}$/.test(iban)) return false;
  return mod97(iban.slice(4) + iban.slice(0, 4)) === 1;
}

function mod97(text: string): number {
  let rest = 0;
  for (const ch of text) {
    const n = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const digit of n) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest;
}

/** Un QR-IBAN ha il numero d'istituto fra 30000 e 31999: solo lui ammette il riferimento QR. */
export function isQrIban(v: string): boolean {
  const iid = Number(normalizeIban(v).slice(4, 9));
  return iid >= 30000 && iid <= 31999;
}

/* ---------------- riferimenti ---------------- */

const CARRY = [
  [0, 9, 4, 6, 8, 2, 7, 1, 3, 5],
  [9, 4, 6, 8, 2, 7, 1, 3, 5, 0],
  [4, 6, 8, 2, 7, 1, 3, 5, 0, 9],
  [6, 8, 2, 7, 1, 3, 5, 0, 9, 4],
  [8, 2, 7, 1, 3, 5, 0, 9, 4, 6],
  [2, 7, 1, 3, 5, 0, 9, 4, 6, 8],
  [7, 1, 3, 5, 0, 9, 4, 6, 8, 2],
  [1, 3, 5, 0, 9, 4, 6, 8, 2, 7],
  [3, 5, 0, 9, 4, 6, 8, 2, 7, 1],
  [5, 0, 9, 4, 6, 8, 2, 7, 1, 3]
];

/** Cifra di controllo delle polizze svizzere (modulo 10 ricorsivo). */
export function mod10Recursive(digits: string): number {
  let carry = 0;
  for (const ch of digits) carry = CARRY[carry][Number(ch)];
  return (10 - carry) % 10;
}

/** Riferimento QR: 26 cifre ricavate dal numero + la cifra di controllo. */
export function qrReference(invoiceNumber: string): string {
  const digits = (invoiceNumber.replace(/\D/g, '') || '1').slice(-26).padStart(26, '0');
  return digits + mod10Recursive(digits);
}

/** Riferimento creditore ISO 11649: «RF» + due cifre di controllo + il numero. */
export function creditorReference(invoiceNumber: string): string {
  const base = invoiceNumber.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 21) || '1';
  return `RF${String(98 - mod97(`${base}RF00`)).padStart(2, '0')}${base}`;
}

function spaceReference(ref: string, type: RefType): string {
  if (type === 'NON') return '';
  if (type === 'QRR') return ref.replace(/^(\d{2})(\d{5})(\d{5})(\d{5})(\d{5})(\d{5})$/, '$1 $2 $3 $4 $5 $6');
  return ref.replace(/(.{4})/g, '$1 ').trim();
}

/* ---------------- indirizzi ---------------- */

const COUNTRIES: Record<string, string> = {
  svizzera: 'CH', schweiz: 'CH', suisse: 'CH', switzerland: 'CH', svizra: 'CH',
  liechtenstein: 'LI',
  italia: 'IT', italy: 'IT', italien: 'IT', italie: 'IT',
  germania: 'DE', deutschland: 'DE', germany: 'DE', allemagne: 'DE',
  francia: 'FR', france: 'FR', frankreich: 'FR',
  austria: 'AT', osterreich: 'AT', autriche: 'AT'
};

/** «Svizzera», «Schweiz», «CH»… → codice ISO a due lettere (vuoto se non lo riconosce). */
export function countryCode(name: string | undefined): string {
  const clean = (name || '').trim();
  if (/^[A-Za-z]{2}$/.test(clean)) return clean.toUpperCase();
  const key = clean.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]/g, '');
  return COUNTRIES[key] ?? '';
}

/** La fattura va a un cliente in Svizzera? Solo queste hanno la QR-fattura. */
export const isSwissCustomer = (c: InvoiceCustomer | null | undefined) => countryCode(c?.country) === 'CH';

/** «Via Cannata 53» → via «Via Cannata», civico «53» (se non c'è un civico resta tutto nella via). */
export function splitStreet(line: string): { street: string; number: string } {
  const clean = line.trim().replace(/\s+/g, ' ');
  const m = /^(.*?)[\s,]+(\d+[a-zA-Z]?(?:\s?[-/]\s?\d+[a-zA-Z]?)?)$/.exec(clean);
  if (!m) return { street: clean.slice(0, 70), number: '' };
  return { street: m[1].trim().slice(0, 70), number: m[2].replace(/\s/g, '').slice(0, 16) };
}

/** Righe dell'indirizzo come si stampano sulla polizza. */
export function addressPrinted(a: QrAddress): string[] {
  const street = a.number ? `${a.street} ${a.number}` : a.street;
  const place = a.country && a.country !== 'CH' ? `${a.country}-${a.zip} ${a.city}` : `${a.zip} ${a.city}`;
  return [a.name, street, place.trim()].filter(Boolean);
}

const cut = (v: string | undefined, max: number) => (v || '').trim().replace(/[\r\n]+/g, ' ').slice(0, max);

/* ---------------- dati di fatturazione ---------------- */

/** Il conto per la QR-fattura: l'IBAN svizzero dedicato o, in mancanza, l'IBAN principale se è svizzero. */
export function qrIbanOf(s: InvoiceSettings): string {
  const dedicated = normalizeIban(s.iban_qr || '');
  if (dedicated) return dedicated;
  const main = normalizeIban(s.iban || '');
  return /^(CH|LI)/.test(main) ? main : '';
}

/** I dati di fatturazione bastano per la QR-fattura? Stessa regola per impostazioni e stampa. */
export function qrBillPossible(s: InvoiceSettings): { ok: true } | { ok: false; reason: string } {
  const iban = qrIbanOf(s);
  if (!iban) return { ok: false, reason: t('Per la QR-fattura serve un IBAN svizzero (CH o LI) nei dati di fatturazione.') };
  if (!swissIbanValid(iban)) return { ok: false, reason: t('L\'IBAN per la QR-fattura non è un IBAN svizzero o del Liechtenstein valido: controlla le cifre.') };
  if (!(s.intestatario || s.ragione_sociale)?.trim()) return { ok: false, reason: t('Per la QR-fattura serve la ragione sociale (o l\'intestatario del conto).') };
  if (!s.indirizzo?.trim() || !s.cap?.trim() || !s.citta?.trim() || !countryCode(s.paese)) {
    return { ok: false, reason: t('Per la QR-fattura servono indirizzo, CAP, località e paese completi nei dati di fatturazione.') };
  }
  return { ok: true };
}

/* ---------------- il contenuto del codice ---------------- */

export interface QrBillInput {
  number: string;
  /** importo da pagare (il saldo, se c'è già un pagamento parziale) */
  amount: number;
  currency: Currency;
  issuer: InvoiceSettings;
  customer: InvoiceCustomer;
}

export function buildQrBill(input: QrBillInput): QrResult {
  const check = qrBillPossible(input.issuer);
  if (!check.ok) return check;
  if (input.currency !== 'CHF' && input.currency !== 'EUR') return { ok: false, reason: t('La QR-fattura esiste solo in franchi o in euro.') };
  const cents = Math.round(Number(input.amount) * 100);
  if (!(cents >= 1 && cents <= 99_999_999_999)) return { ok: false, reason: t('Importo fuori dai limiti della QR-fattura.') };

  const s = input.issuer;
  const iban = qrIbanOf(s);
  const cStreet = splitStreet(s.indirizzo || '');
  const creditor: QrAddress = {
    name: cut(s.intestatario || s.ragione_sociale, 70), street: cStreet.street, number: cStreet.number,
    zip: cut(s.cap, 16), city: cut(s.citta, 35), country: countryCode(s.paese)
  };

  // chi paga è facoltativo: con l'indirizzo incompleto il riquadro resta da compilare a mano
  const c = input.customer;
  const dCountry = countryCode(c.country);
  const dStreet = splitStreet(c.address || '');
  const debtor: QrAddress | null = c.name?.trim() && c.postal_code?.trim() && c.city?.trim() && dCountry
    ? { name: cut(c.name, 70), street: dStreet.street, number: dStreet.number, zip: cut(c.postal_code, 16), city: cut(c.city, 35), country: dCountry }
    : null;

  const refType: RefType = isQrIban(iban) ? 'QRR' : 'SCOR';
  const ref = refType === 'QRR' ? qrReference(input.number) : creditorReference(input.number);
  const amount = (cents / 100).toFixed(2);
  // «Informazioni supplementari»: nella lingua del pannello, come il resto della stampa
  const message = cut(t('Fattura {n}', { n: input.number }), 140);

  const lines = [
    'SPC', '0200', '1', iban,
    'S', creditor.name, creditor.street, creditor.number, creditor.zip, creditor.city, creditor.country,
    // destinatario finale: previsto dal formato, non ancora in uso
    '', '', '', '', '', '', '',
    amount, input.currency,
    debtor ? 'S' : '', debtor?.name ?? '', debtor?.street ?? '', debtor?.number ?? '', debtor?.zip ?? '', debtor?.city ?? '', debtor?.country ?? '',
    refType, ref, message, 'EPD'
  ];
  const payload = lines.join('\n');
  if (payload.length > 997) return { ok: false, reason: t('I dati superano la capienza del codice QR: accorcia nomi e indirizzi.') };

  return {
    ok: true,
    qr: { payload, ibanPrinted: formatIban(iban), refType, refPrinted: spaceReference(ref, refType), creditor, debtor, amount, currency: input.currency, message }
  };
}

/** «1800.00» → «1 800.00», come si stampa sulla polizza. */
export function amountPrinted(amount: string): string {
  const [int, dec] = amount.split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${dec}`;
}

/**
 * I moduli neri del codice come un unico tracciato SVG (una riga di
 * moduli contigui = un rettangolo), in unità «modulo». Livello di
 * correzione M: lo impone lo standard e regge la croce al centro.
 */
export function qrModulesPath(payload: string): { d: string; size: number } {
  const m = QRCode.create(payload, { errorCorrectionLevel: 'M' }).modules;
  let d = '';
  for (let r = 0; r < m.size; r++) {
    let start = -1;
    for (let c = 0; c <= m.size; c++) {
      const dark = c < m.size && !!m.get(r, c);
      if (dark && start < 0) start = c;
      if (!dark && start >= 0) { d += `M${start} ${r}h${c - start}v1h-${c - start}z`; start = -1; }
    }
  }
  return { d, size: m.size };
}
