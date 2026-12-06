/* Resi e garanzie: tipi ed etichette, allineati alla migrazione
   20261206120100_resi_garanzie.sql. */
import type { Currency, PaymentMethod } from './fatture';

export type ReturnKind = 'reso' | 'garanzia';
export const RETURN_KIND: Record<ReturnKind, string> = { reso: 'Reso', garanzia: 'Garanzia' };

export type ReturnStatus = 'aperta' | 'in_verifica' | 'approvata' | 'rifiutata' | 'chiusa';
export const RETURN_STATUS: Record<ReturnStatus, string> = {
  aperta: 'Aperta',
  in_verifica: 'In verifica',
  approvata: 'Approvata',
  rifiutata: 'Rifiutata',
  chiusa: 'Chiusa'
};
export const RETURN_STATUS_HINT: Record<ReturnStatus, string> = {
  aperta: 'Richiesta ricevuta, da esaminare.',
  in_verifica: 'Prodotto ricevuto o in esame.',
  approvata: 'Accettata: resta da eseguire l\'esito.',
  rifiutata: 'Non accettata, con il motivo.',
  chiusa: 'Esito eseguito, pratica conclusa.'
};
export const RETURN_STATUSES = Object.keys(RETURN_STATUS) as ReturnStatus[];
export const OPEN_STATUSES: ReturnStatus[] = ['aperta', 'in_verifica', 'approvata'];

export type ReturnReason = 'difettoso' | 'danneggiato_trasporto' | 'non_conforme' | 'articolo_errato' | 'non_compatibile' | 'ripensamento' | 'altro';
export const RETURN_REASON: Record<ReturnReason, string> = {
  difettoso: 'Prodotto difettoso',
  danneggiato_trasporto: 'Danneggiato nel trasporto',
  non_conforme: 'Non conforme alla descrizione',
  articolo_errato: 'Articolo sbagliato',
  non_compatibile: 'Non compatibile con il veicolo',
  ripensamento: 'Ripensamento del cliente',
  altro: 'Altro'
};
export const RETURN_REASONS = Object.keys(RETURN_REASON) as ReturnReason[];

export type ReturnResolution = '' | 'rimborso' | 'sostituzione' | 'riparazione' | 'buono';
export const RETURN_RESOLUTION: Record<Exclude<ReturnResolution, ''>, string> = {
  rimborso: 'Rimborso',
  sostituzione: 'Sostituzione',
  riparazione: 'Riparazione',
  buono: 'Buono / credito'
};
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
  if (!i.description.trim()) return 'Scrivi quale prodotto è.';
  if (!/^\d{1,4}$/.test(i.quantity.trim()) || Number(i.quantity) < 1) return 'La quantità è un numero intero da 1 a 9999.';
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
