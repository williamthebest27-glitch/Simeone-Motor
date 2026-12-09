import type { Lang } from '../lib/types';
import { t } from '../lib/i18n';

export const LANGS: Lang[] = ['it', 'de', 'fr', 'en'];
/** Nomi delle lingue del sito, ognuno nella sua lingua (non si traducono). */
export const LANG_NAME: Record<Lang, string> = { it: 'Italiano', de: 'Deutsch', fr: 'Français', en: 'English' };

/**
 * Schede per scegliere la lingua dei testi che si stanno modificando.
 * L'italiano è il testo principale; per le altre lingue un campo vuoto
 * significa "sul sito si vede il testo italiano". Il pallino segnala
 * una traduzione mancante.
 */
export function LangTabs({ value, onChange, missing, label }: {
  value: Lang;
  onChange: (l: Lang) => void;
  missing?: Partial<Record<Lang, boolean>>;
  label?: string;
}) {
  return (
    <div className="lang-tabs" role="tablist" aria-label={label ?? t('Lingua dei testi')}>
      {LANGS.map((l) => (
        <button key={l} type="button" role="tab" aria-selected={value === l} title={LANG_NAME[l]}
          className={`lang-tabs__tab${value === l ? ' is-active' : ''}`} onClick={() => onChange(l)}>
          {l.toUpperCase()}
          {missing?.[l] && <i className="lang-tabs__dot" aria-label={t('traduzione mancante')} />}
        </button>
      ))}
    </div>
  );
}

/** Nota sotto i campi tradotti: cosa succede se restano vuoti. */
export function langHint(lang: Lang) {
  return lang === 'it' ? undefined : t('{lingua} · vuoto = sul sito si vede il testo italiano.', { lingua: LANG_NAME[lang] });
}
