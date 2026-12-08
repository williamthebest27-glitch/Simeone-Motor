// @ts-check
/* ============================================================
   /api/admin/aggiorna-sito — la copia del catalogo sul sito pubblico
   (vedi scripts/copia-catalogo.mjs).

     GET   (admin)  a che punto è: copia online (data, numeri,
                    versione), versione del database, ultima
                    richiesta di aggiornamento
     POST  (admin)  "Aggiorna il sito": nuova pubblicazione su Vercel
                    (Deploy Hook), che rifà la copia in 2–4 minuti
     GET   (Vercel Cron, ogni notte, con CRON_SECRET) aggiorna solo
                    se nel database c'è qualcosa di nuovo

   Variabili su Vercel: VERCEL_DEPLOY_HOOK_URL (Settings → Git →
   Deploy Hooks, ramo main) e CRON_SECRET. Senza la prima il pannello
   lo dice e il pulsante non c'è: nessun aggiornamento finto.
   ============================================================ */
import { handle, json, env, db, HttpError, requireAdmin } from '../_lib/server.js';
import { metaCopia } from '../_lib/copia.js';

const CHIAVE = 'aggiorna_sito';
const NO_CACHE = { 'cache-control': 'no-store' };
/** un secondo clic entro questo tempo non avvia un'altra pubblicazione */
const PAUSA_MS = 3 * 60 * 1000;

/** Copia del catalogo che questa pubblicazione del sito sta usando. */
function copiaOnline() {
  try {
    const m = metaCopia();
    return { versione: Number(m.versione) || 0, creata: m.creata || null, conteggi: m.conteggi || null };
  } catch {
    return { versione: 0, creata: null, conteggi: null };
  }
}

async function versioneDatabase() {
  const { data, error } = await db().rpc('copia_catalogo_stato');
  if (error) throw error;
  return Number(data?.versione) || 0;
}

async function ultimaRichiesta() {
  const { data, error } = await db().from('site_settings').select('value').eq('key', CHIAVE).maybeSingle();
  if (error) throw error;
  return data?.value || null;
}

/**
 * Chiede a Vercel una nuova pubblicazione e la annota.
 * @param {{ da: string, motivo: 'pannello' | 'notte', versione: number }} chi
 */
async function avvia(chi) {
  const hook = env('VERCEL_DEPLOY_HOOK_URL');
  if (!hook) throw new HttpError(409, "L'aggiornamento dal pannello non è ancora attivo: manca il collegamento con Vercel (VERCEL_DEPLOY_HOOK_URL).");
  let res;
  try {
    res = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    throw new HttpError(502, `Vercel non risponde: ${e instanceof Error ? e.message : e}`);
  }
  if (!res.ok) throw new HttpError(502, `Vercel non ha accettato la richiesta (HTTP ${res.status}).`);
  const risposta = await res.json().catch(() => ({}));
  const value = {
    richiesto_il: new Date().toISOString(), da: chi.da, motivo: chi.motivo,
    versione_database: chi.versione, job: risposta?.job?.id || null
  };
  const { error } = await db().from('site_settings').upsert({ key: CHIAVE, value, updated_at: value.richiesto_il });
  if (error) console.error('[aggiorna-sito] annotazione non salvata:', error.message);
  return value;
}

/** Richiesta del Vercel Cron (Authorization: Bearer CRON_SECRET). @param {Request} req */
function daCron(req) {
  const segreto = env('CRON_SECRET');
  return Boolean(segreto) && req.headers.get('authorization') === `Bearer ${segreto}`;
}

export const GET = handle(async (req) => {
  if (daCron(req)) {
    const online = copiaOnline();
    const versione = await versioneDatabase();
    if (versione <= online.versione) return json({ ok: true, aggiornato: false, motivo: 'nessuna modifica' }, 200, NO_CACHE);
    const r = await avvia({ da: 'Aggiornamento notturno', motivo: 'notte', versione });
    return json({ ok: true, aggiornato: true, richiesta: r }, 200, NO_CACHE);
  }

  await requireAdmin(req);
  const [versione, ultima] = await Promise.all([versioneDatabase(), ultimaRichiesta()]);
  const online = copiaOnline();
  return json({
    online,
    database: { versione },
    daPubblicare: versione > online.versione,
    configurato: Boolean(env('VERCEL_DEPLOY_HOOK_URL')),
    ultima
  }, 200, NO_CACHE);
});

export const POST = handle(async (req) => {
  const { admin } = await requireAdmin(req);
  const [versione, ultima] = await Promise.all([versioneDatabase(), ultimaRichiesta()]);
  const quando = Date.parse(ultima?.richiesto_il || '') || 0;
  if (Date.now() - quando < PAUSA_MS && Number(ultima?.versione_database) >= versione) {
    throw new HttpError(409, "Aggiornamento già in corso: il sito sarà aggiornato tra pochi minuti.");
  }
  const r = await avvia({ da: admin.full_name || admin.email, motivo: 'pannello', versione });
  return json({ ok: true, richiesta: r }, 200, NO_CACHE);
});
