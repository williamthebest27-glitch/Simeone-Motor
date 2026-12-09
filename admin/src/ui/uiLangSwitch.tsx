import { setUiLang, t, UI_LANG_NAME, UI_LANGS, useUiLang } from '../lib/i18n';

/** Interruttore IT / DE: lingua di tutto il pannello (resta salvata su questo dispositivo). */
export function UiLangSwitch({ className = '' }: { className?: string }) {
  const lang = useUiLang();
  return (
    <div className={`uilang ${className}`} role="radiogroup" aria-label={t('Lingua del pannello')}>
      {UI_LANGS.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={lang === l} lang={l} title={UI_LANG_NAME[l]}
          className={`uilang__opt${lang === l ? ' is-on' : ''}`} onClick={() => setUiLang(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
