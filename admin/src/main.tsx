import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initSupabase } from './lib/supabase';
import { App } from './App';
import { errorMessage } from './lib/errors';
import { t } from './lib/i18n';
import './styles.css';
// dopo styles.css (e dopo gestionale.css, importato da App): i ritocchi per smartphone devono vincere
import './mobile.css';

const root = createRoot(document.getElementById('root')!);

initSupabase()
  .then(() => {
    root.render(<StrictMode><App /></StrictMode>);
  })
  .catch((e: Error) => {
    root.render(
      <div className="boot-error" role="alert">
        <h1>{t('Pannello non disponibile')}</h1>
        <p>{errorMessage(e)}</p>
        <button className="btn" onClick={() => location.reload()}>{t('Riprova')}</button>
      </div>
    );
  });
