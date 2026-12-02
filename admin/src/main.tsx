import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initSupabase } from './lib/supabase';
import { App } from './App';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

initSupabase()
  .then(() => {
    root.render(<StrictMode><App /></StrictMode>);
  })
  .catch((e: Error) => {
    root.render(
      <div className="boot-error" role="alert">
        <h1>Pannello non disponibile</h1>
        <p>{e.message}</p>
        <button className="btn" onClick={() => location.reload()}>Riprova</button>
      </div>
    );
  });
