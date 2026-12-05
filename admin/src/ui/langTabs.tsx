import type { Lang } from '../lib/types';

export const LANGS: Lang[] = ['it', 'de', 'fr', 'en'];
export const LANG_NAME: Record<Lang, string> = { it: 'Italiano', de: 'Deutsch', fr: 'Français', en: 'English' };

/**
 * Schede per scegliere la lingua dei testi che si stanno modificando.
 * L'italiano è il testo principale; per le altre lingue un campo vuoto
 * significa "sul sito si vede il testo italiano". Il pallino segnala
 * una traduzione mancante.
 */
export function LangTabs({ value, onChange, missing, label = 'Lingua dei testi' }: {
  value: Lang;
  onChange: (l: Lang) => void;
  missing?: Partial<Record<Lang, boolean>>;
  label?: string;
}) {
  return (
    <div className="lang-tabs" role="tablist" aria-label={label}>
      {LANGS.map((l) => (
        <button key={l} type="button" role="tab" aria-selected={value === l} title={LANG_NAME[l]}
          className={`lang-tabs__tab${value === l ? ' is-active' : ''}`} onClick={() => onChange(l)}>
          {l.toUpperCase()}
          {missing?.[l] && <i className="lang-tabs__dot" aria-label="traduzione mancante" />}
        </button>
      ))}
    </div>
  );
}

/** Nota sotto i campi tradotti: cosa succede se restano vuoti. */
export function langHint(lang: Lang) {
  return lang === 'it' ? undefined : `${LANG_NAME[lang]} · vuoto = sul sito si vede il testo italiano.`;
}
