/* ============================================================
   Lingua del pannello: italiano o tedesco (interruttore in alto).

   I testi nel codice sono scritti in italiano e passano da t():
     t('Salva')                              → «Speichern» in tedesco
     t('Fattura {n} creata', { n: '2026-001' })
     tp(count, '1 prodotto', '{n} prodotti') → singolare / plurale
     tx('Eliminare <b>{nome}</b>?', { nome }) → testo con grassetto o
                                               pezzi React al posto di {…}
                                               (in i18n.tsx)
     labels({ draft: 'Bozza', … })           → mappa di etichette che si
                                               traducono quando si leggono
     L('Bozza')                              → solo un segno: testo da
                                               tradurre più avanti con t()
   In tedesco ogni testo viene cercato nel dizionario (src/i18n/de); uno
   senza traduzione resta in italiano. Il test
   tests/pannello-traduzioni.test.mjs controlla che non ne manchi nessuno.

   Tedesco svizzero: niente «ß» (si scrive «ss»), «MWST», virgolette «».

   Questo file non usa React: lo possono usare anche i moduli provati dai
   test con Node (es. lib/fatture.ts), che importano './i18n-core.ts'.
   I componenti importano '../lib/i18n' (stesse funzioni, più tx e useUiLang).
   ============================================================ */
import { DE } from '../i18n/de/index.ts';

export type UiLang = 'it' | 'de';
export const UI_LANGS: UiLang[] = ['it', 'de'];
export const UI_LANG_NAME: Record<UiLang, string> = { it: 'Italiano', de: 'Deutsch' };
const KEY = 'pannello.lingua';

function iniziale(): UiLang {
  if (typeof window === 'undefined') return 'it';   // fuori dal browser (test): italiano
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'it' || v === 'de') return v;
  } catch { /* archivio del browser non disponibile */ }
  // prima visita: tedesco se il browser è in tedesco, altrimenti italiano
  return /^de\b/i.test(navigator.language || '') ? 'de' : 'it';
}

let current: UiLang = iniziale();
export const ascoltatori = new Set<() => void>();

function applicaAlDocumento() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current;
  document.title = `${current === 'de' ? 'Verwaltung' : 'Pannello'} · Imperial Performance`;
}
applicaAlDocumento();

export const uiLang = (): UiLang => current;

export function setUiLang(l: UiLang) {
  if (l === current) return;
  current = l;
  if (typeof window !== 'undefined') {
    try { localStorage.setItem(KEY, l); } catch { /* resta solo per questa visita */ }
  }
  applicaAlDocumento();
  ascoltatori.forEach((f) => f());
}

/** Locale per date e numeri nella lingua del pannello. */
export const uiLocale = () => (current === 'de' ? 'de-CH' : 'it-CH');

export type Vars = Record<string, string | number>;

const mancanti = new Set<string>();
export function cerca(it: string): string {
  if (current === 'it') return it;
  const de = DE[it];
  if (de != null) return de;
  if (import.meta.env?.DEV && !mancanti.has(it)) { mancanti.add(it); console.warn('[pannello] traduzione mancante:', it); }
  return it;
}

const riempi = (s: string, vars?: Vars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] != null ? String(vars[k]) : m)) : s;

/** Testo nella lingua del pannello; {nome} si sostituisce con vars.nome. */
export function t(it: string, vars?: Vars): string {
  return riempi(cerca(it), vars);
}

/** C'è la traduzione di questo testo? (per i messaggi che arrivano dal server) */
export const hasTranslation = (it: string) => DE[it] != null;

/** Singolare o plurale; {n} è il numero, già formattato. */
export function tp(n: number, uno: string, altri: string, vars?: Vars): string {
  return t(n === 1 ? uno : altri, { n: new Intl.NumberFormat(uiLocale()).format(n), ...vars });
}

/** Solo un segno per i testi tradotti più avanti con t(variabile). */
export const L = (it: string) => it;

/** Mappa di etichette (stati, ruoli…): ogni voce si traduce quando si legge. */
export function labels<K extends string>(m: Record<K, string>): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const k of Object.keys(m) as K[]) {
    Object.defineProperty(out, k, { enumerable: true, get: () => t(m[k]) });
  }
  return out;
}

/** Nome di un campo tecnico di categoria nella lingua del pannello
 *  (labels.de se c'è, altrimenti il nome italiano). */
export function fieldLabel(f: { label: string; labels?: Partial<Record<string, string>> }): string {
  const l = uiLang();
  return (l !== 'it' && f.labels?.[l]?.trim()) || f.label;
}
