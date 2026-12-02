// @ts-check
/* GET /api/config — configurazione pubblica del pannello /admin.
   Contiene solo valori pubblici per definizione (URL e chiave anon
   di Supabase, protetti dalle RLS) e quali servizi sono attivi. */
import { handle, json, env, emailConfig } from './_lib/server.js';

export const GET = handle(async () => {
  const email = emailConfig();
  return json({
    supabaseUrl: env('SUPABASE_URL'),
    supabaseAnonKey: env('SUPABASE_ANON_KEY'),
    email: {
      notifiche: email.notifiche,       // avviso all'officina per ogni nuova richiesta
      clienti: email.clienti,           // conferma al cliente e risposte dal pannello
      mittente: email.from.replace(/^.*<|>$/g, '')
    },
    antispam: { turnstile: Boolean(env('TURNSTILE_SECRET_KEY')) }
  });
});
