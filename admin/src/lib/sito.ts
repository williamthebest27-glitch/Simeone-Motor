import { apiFetch } from './api';
import { L } from './i18n';

/**
 * Il sito pubblico legge una copia del catalogo, rifatta a ogni
 * aggiornamento del sito (ogni notte se c'è qualcosa di nuovo, o
 * subito con "Aggiorna il sito"): vedi api/admin/aggiorna-sito.js.
 */
export interface StatoSito {
  online: {
    versione: number;
    creata: string | null;
    conteggi: { prodotti: number; varianti: number; veicoli: number; abbinamenti: number } | null;
  };
  database: { versione: number };
  daPubblicare: boolean;
  configurato: boolean;
  ultima: {
    richiesto_il: string;
    da: string;
    motivo: 'pannello' | 'notte';
    versione_database: number;
    job: string | null;
  } | null;
}

export const statoSito = () => apiFetch<StatoSito>('/api/admin/aggiorna-sito');
export const aggiornaSito = () => apiFetch<{ ok: true; richiesta: NonNullable<StatoSito['ultima']> }>('/api/admin/aggiorna-sito', { method: 'POST' });

/** Testo dopo un salvataggio che cambia ciò che il sito mostra (da mostrare con t(SUL_SITO)). */
export const SUL_SITO = L('Sul sito con il prossimo aggiornamento: stanotte in automatico, o subito con «Aggiorna il sito» nella Dashboard.');

/** Avvisa l'indicatore in alto che il catalogo è cambiato. */
export function catalogoCambiato() {
  window.dispatchEvent(new Event('sm:catalogo-changed'));
}

/** Un aggiornamento richiesto e non ancora online: in corso (fino a 15 minuti) o in ritardo. */
export function aggiornamentoInCorso(s: StatoSito): 'in_corso' | 'in_ritardo' | null {
  const u = s.ultima;
  if (!u || u.versione_database <= s.online.versione) return null;
  const minuti = (Date.now() - Date.parse(u.richiesto_il)) / 60000;
  if (!(minuti >= 0)) return null;
  return minuti < 15 ? 'in_corso' : minuti < 24 * 60 ? 'in_ritardo' : null;
}
