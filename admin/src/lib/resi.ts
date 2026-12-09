/* Resi e garanzie: tipi ed etichette, allineati alla migrazione
   20261206120100_resi_garanzie.sql. */
import type { Currency, PaymentMethod } from './fatture';
import { L, labels, t } from './i18n-core.ts';

export type ReturnKind = 'reso' | 'garanzia';
export const RETURN_KIND = labels<ReturnKind>({ reso: 'Reso', garanzia: 'Garanzia' });

export type ReturnStatus = 'aperta' | 'in_verifica' | 'approvata' | 'rifiutata' | 'chiusa';
export const RETURN_STATUS = labels<ReturnStatus>({
  aperta: 'Aperta',
  in_verifica: 'In verifica',
  approvata: 'Approvata',
  rifiutata: 'Rifiutata',
  chiusa: 'Chiusa'
});
export const RETURN_STATUS_HINT = labels<ReturnStatus>({
  aperta: 'Richiesta ricevuta, da esaminare.',
  in_verifica: 'Prodotto ricevuto o in esame.',
  approvata: 'Accettata: resta da eseguire l\'esito.',
  rifiutata: 'Non accettata, con il motivo.',
  chiusa: 'Esito eseguito, pratica conclusa.'
});
export const RETURN_STATUSES = Object.keys(RETURN_STATUS) as ReturnStatus[];
export const OPEN_STATUSES: ReturnStatus[] = ['aperta', 'in_verifica', 'approvata'];

export type ReturnReason = 'difettoso' | 'danneggiato_trasporto' | 'non_conforme' | 'articolo_errato' | 'non_compatibile' | 'ripensamento' | 'altro';
// «Altro motivo», non «Altro»: nel dizionario «Altro» è già «Mehr» (menu)
export const RETURN_REASON = labels<ReturnReason>({
  difettoso: 'Prodotto difettoso',
  danneggiato_trasporto: 'Danneggiato nel trasporto',
  non_conforme: 'Non conforme alla descrizione',
  articolo_errato: 'Articolo sbagliato',
  non_compatibile: 'Non compatibile con il veicolo',
  ripensamento: 'Ripensamento del cliente',
  altro: 'Altro motivo'
});
export const RETURN_REASONS = Object.keys(RETURN_REASON) as ReturnReason[];

export type ReturnResolution = '' | 'rimborso' | 'sostituzione' | 'riparazione' | 'buono';
export const RETURN_RESOLUTION: Readonly<Record<Exclude<ReturnResolution, ''>, string>> = labels({
  rimborso: 'Rimborso',
  sostituzione: 'Sostituzione',
  riparazione: 'Riparazione',
  buono: 'Buono / credito'
});
export const RETURN_RESOLUTIONS = Object.keys(RETURN_RESOLUTION) as Exclude<ReturnResolution, ''>[];

export interface ReturnItem {
  description: string;
  code: string;
  quantity: number;
  defect: string;
}

export interface Return {
  id: string;
  number: string;
  year: number;
  seq: number;
  kind: ReturnKind;
  status: ReturnStatus;
  client_id: string;
  invoice_id: string | null;
  opened_on: string;
  reason: ReturnReason;
  reason_details: string;
  items: ReturnItem[];
  purchase_date: string | null;
  warranty_months: number | null;
  resolution: ReturnResolution;
  resolution_details: string;
  decision_notes: string;
  shipped_on: string | null;
  tracking: string;
  refund_amount: number | null;
  refund_currency: Currency | null;
  refund_method: PaymentMethod | null;
  refunded_on: string | null;
  notes: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReturnOverview extends Return {
  client_name: string;
  invoice_number: string | null;
  invoice_currency: Currency | null;
  items_count: number;
  warranty_until: string | null;
  warranty_status: 'in' | 'out' | null;
}

export interface ReturnItemOverview {
  return_id: string;
  number: string;
  kind: ReturnKind;
  status: ReturnStatus;
  reason: ReturnReason;
  resolution: ReturnResolution;
  opened_on: string;
  client_id: string;
  client_name: string;
  position: number;
  description: string;
  code: string;
  quantity: number;
  defect: string;
}

export interface ReturnEvent {
  id: string;
  return_id: string;
  at: string;
  actor: string | null;
  kind: 'creata' | 'stato' | 'esito' | 'rimborso' | 'spedizione' | 'nota';
  text: string;
}

export interface ReturnStats {
  open: number;
  new: number;
  warranty_open: number;
  refunds_pending: number;
  closed_year: number;
  refunded_year: Partial<Record<Currency, number>>;
}

/** Mesi di garanzia proposti per una pratica nuova (si cambiano a mano). */
export const DEFAULT_WARRANTY_MONTHS = 24;

/** Prodotto in modifica: la quantità resta testo finché non si salva. */
export interface ItemDraft { description: string; code: string; quantity: string; defect: string }

export const emptyItem = (): ItemDraft => ({ description: '', code: '', quantity: '1', defect: '' });
export const itemToDraft = (i: ReturnItem): ItemDraft => ({ description: i.description, code: i.code, quantity: String(i.quantity), defect: i.defect });

/** Errore di un prodotto, o null se va bene. */
export function itemError(i: ItemDraft): string | null {
  if (!i.description.trim()) return t('Scrivi quale prodotto è.');
  if (!/^\d{1,4}$/.test(i.quantity.trim()) || Number(i.quantity) < 1) return t('La quantità è un numero intero da 1 a 9999.');
  return null;
}

/** Riga vuota = del tutto non compilata (si ignora al salvataggio). */
export const itemBlank = (i: ItemDraft) => !i.description.trim() && !i.code.trim() && !i.defect.trim();

export const draftToItems = (list: ItemDraft[]): ReturnItem[] => list.filter((i) => !itemBlank(i)).map((i) => ({
  description: i.description.trim(), code: i.code.trim(), quantity: Number(i.quantity), defect: i.defect.trim()
}));

/**
 * «aaaa-mm-gg» + n mesi, come date + interval di Postgres: se il
 * giorno non esiste nel mese d'arrivo si va all'ultimo (31.01 + 1 → 28/29.02).
 */
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/* Lo storico automatico della pratica lo scrivono i trigger del database, in
   italiano (returns_after_write, 20261206120100_resi_garanzie.sql): qui la
   prima riga di ogni passaggio si mostra nella lingua del pannello. */
const ETICHETTE_STORICO: Record<string, string> = {
  Aperta: L('Aperta'), 'In verifica': L('In verifica'), Approvata: L('Approvata'), Rifiutata: L('Rifiutata'), Chiusa: L('Chiusa'),
  Rimborso: L('Rimborso'), Sostituzione: L('Sostituzione'), Riparazione: L('Riparazione'), Buono: L('Buono'), nessuno: L('nessuno')
};
const etichetta = (s: string) => (ETICHETTE_STORICO[s] ? t(ETICHETTE_STORICO[s]) : s);

export function returnEventText(head: string): string {
  let m: RegExpMatchArray | null;
  if (head === 'Richiesta di garanzia aperta') return t('Richiesta di garanzia aperta');
  if (head === 'Richiesta di reso aperta') return t('Richiesta di reso aperta');
  if (head === 'Rimborso tolto') return t('Rimborso tolto');
  if ((m = head.match(/^Stato: (.+) → (.+)$/))) return t('Stato: {da} → {a}', { da: etichetta(m[1]), a: etichetta(m[2]) });
  if ((m = head.match(/^Stato: (.+)$/))) return t('Stato: {stato}', { stato: etichetta(m[1]) });
  if ((m = head.match(/^Esito: (.+)$/))) return t('Esito: {esito}', { esito: etichetta(m[1]) });
  if ((m = head.match(/^Rimborso pagato: (.+) il (\d\d\.\d\d\.\d{4})$/))) return t('Rimborso pagato: {importo} il {data}', { importo: m[1], data: m[2] });
  if ((m = head.match(/^Spedito\/consegnato al cliente il (\d\d\.\d\d\.\d{4}) · spedizione (.+)$/))) return t('Spedito/consegnato al cliente il {data} · spedizione {tracking}', { data: m[1], tracking: m[2] });
  if ((m = head.match(/^Spedito\/consegnato al cliente il (\d\d\.\d\d\.\d{4})$/))) return t('Spedito/consegnato al cliente il {data}', { data: m[1] });
  return head;
}
