// @ts-check
/* ============================================================
   Utilità comuni alle funzioni server (Vercel, runtime Node).
   Le chiavi segrete si leggono solo qui, da variabili d'ambiente:
   nessuna credenziale nel codice o nel browser.
   ============================================================ */
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

/** @param {string} name */
export function env(name, fallback = '') {
  const v = process.env[name];
  return v == null || v === '' ? fallback : v;
}

/** @type {import('@supabase/supabase-js').SupabaseClient | null} */
let service = null;

/** Client con service role: SOLO lato server. */
export function db() {
  if (!service) {
    const url = env('SUPABASE_URL');
    const key = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) throw new HttpError(503, 'Servizio non configurato (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
    service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return service;
}

export class HttpError extends Error {
  /** @param {number} status @param {string} message @param {Record<string, unknown>} [extra] */
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

/** @param {unknown} body @param {number} [status] @param {Record<string,string>} [headers] */
export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
}

/** @param {string} body @param {number} [status] @param {Record<string,string>} [headers] */
export function html(body, status = 200, headers = {}) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', ...headers }
  });
}

/**
 * Avvolge un handler: errori noti → risposta JSON leggibile,
 * errori imprevisti → 500 senza dettagli interni.
 * @param {(req: Request) => Promise<Response>} fn
 */
export function handle(fn) {
  return async (/** @type {Request} */ req) => {
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, ...(e.extra || {}) }, e.status);
      console.error('[api]', req.method, new URL(req.url).pathname, e);
      return json({ error: 'Errore interno, riprova tra poco.' }, 500);
    }
  };
}

/** Legge un body JSON con limite di dimensione. */
export async function readJson(req, maxBytes = 32_000) {
  const type = req.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new HttpError(415, 'Formato non supportato.');
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'Richiesta troppo grande.');
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'JSON non valido.'); }
}

/** Origine pubblica del sito (dominio personalizzato o *.vercel.app). */
export function siteOrigin(req) {
  const fixed = env('SITE_URL');
  if (fixed) return fixed.replace(/\/+$/, '');
  const u = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || u.host;
  const proto = req.headers.get('x-forwarded-proto') || u.protocol.replace(':', '');
  return `${proto}://${host}`;
}

/** IP del client salvato solo come hash (con sale segreto). */
export function ipHash(req) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || req.headers.get('x-real-ip') || 'sconosciuto';
  return createHash('sha256').update(ip + '|' + env('IP_HASH_SALT', 'simeone')).digest('hex').slice(0, 32);
}

/** URL pubblico di un file nello storage. */
export function storageUrl(bucket, path) {
  if (!path) return null;
  const base = env('SUPABASE_URL').replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** @param {unknown} s */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
}

/**
 * Verifica il token Supabase dell'utente e che sia un admin attivo.
 * Le RLS proteggono comunque il database: questo controllo serve
 * alle operazioni che richiedono la service role.
 * @param {Request} req
 * @param {{ owner?: boolean }} [opts]
 */
export async function requireAdmin(req, opts = {}) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) throw new HttpError(401, 'Accesso richiesto.');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Sessione scaduta: accedi di nuovo.');
  const { data: admin, error: e2 } = await db()
    .from('admin_users').select('user_id, email, full_name, role, active')
    .eq('user_id', data.user.id).maybeSingle();
  if (e2) throw e2;
  if (!admin || !admin.active) throw new HttpError(403, 'Utente non autorizzato al pannello.');
  if (opts.owner && admin.role !== 'owner') throw new HttpError(403, 'Operazione riservata al titolare.');
  return { user: data.user, admin };
}

/* ---------- configurazione email (Resend) ---------- */
export function emailConfig() {
  const key = env('RESEND_API_KEY');
  const from = env('EMAIL_FROM', 'Imperial Performance <onboarding@resend.dev>');
  const notify = env('EMAIL_NOTIFICHE').split(',').map(s => s.trim()).filter(Boolean);
  // Senza dominio verificato Resend consegna solo all'indirizzo del proprio
  // account: le email ai clienti si attivano quando il dominio è pronto.
  const clienti = env('EMAIL_CLIENTI_ATTIVE') === 'true' && !/@resend\.dev>?$/i.test(from);
  return {
    key, from, notify,
    replyTo: env('EMAIL_RISPOSTE', notify[0] || ''),
    notifiche: Boolean(key && notify.length),
    clienti: Boolean(key && clienti)
  };
}

/**
 * Invia un'email con Resend. Restituisce l'id del messaggio.
 * @param {{ to: string | string[], subject: string, html: string, text: string, replyTo?: string }} msg
 */
export async function sendEmail(msg) {
  const cfg = emailConfig();
  if (!cfg.key) throw new Error('RESEND_API_KEY non configurata');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${cfg.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: cfg.from,
      to: Array.isArray(msg.to) ? msg.to : [msg.to],
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      ...(msg.replyTo || cfg.replyTo ? { reply_to: msg.replyTo || cfg.replyTo } : {})
    }),
    signal: AbortSignal.timeout(10_000)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message || `Resend HTTP ${res.status}`);
  return /** @type {string} */ (body.id || '');
}

/** Impaginazione minima e sicura per le email. */
export function emailLayout(title, paragraphs, table, lang = 'it') {
  const rows = (table || []).map(([a, b]) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#6b7280;vertical-align:top">${esc(a)}</td><td style="padding:6px 0;color:#111827">${esc(b)}</td></tr>`).join('');
  // logo ufficiale servito dal sito; senza SITE_URL resta la scritta
  const site = env('SITE_URL').replace(/\/+$/, '');
  const brand = site
    ? `<img src="${esc(site)}/img/logo-imperial-email.png" width="140" height="109" alt="IMPERIAL PERFORMANCE" style="display:inline-block;border:0;color:#ffffff;font-weight:bold;letter-spacing:.08em">`
    : `IMPERIAL <span style="color:#e10600">PERFORMANCE</span>`;
  return `<!doctype html><html lang="${esc(lang)}"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:600px;margin:0 auto;padding:24px">
  <div style="background:#050505;color:#fff;padding:14px 24px;border-radius:12px 12px 0 0;font-weight:bold;letter-spacing:.08em;text-align:center">${brand}</div>
  <div style="background:#fff;padding:24px;border-radius:0 0 12px 12px;color:#111827;font-size:15px;line-height:1.55">
    <h1 style="font-size:19px;margin:0 0 14px">${esc(title)}</h1>
    ${paragraphs.map(p => `<p style="margin:0 0 12px;white-space:pre-line">${esc(p)}</p>`).join('')}
    ${rows ? `<table style="border-collapse:collapse;font-size:14px;margin-top:8px">${rows}</table>` : ''}
  </div>
</div></body></html>`;
}

/** Verifica Cloudflare Turnstile, se configurato. */
export async function verifyTurnstile(token, req) {
  const secret = env('TURNSTILE_SECRET_KEY');
  if (!secret) return true;
  if (!token || typeof token !== 'string') return false;
  const form = new URLSearchParams({ secret, response: token });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  if (ip) form.set('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: form, signal: AbortSignal.timeout(8_000)
    });
    const body = await res.json();
    return Boolean(body.success);
  } catch {
    return false;
  }
}
