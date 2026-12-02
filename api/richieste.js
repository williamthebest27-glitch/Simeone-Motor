// @ts-check
/* ============================================================
   POST /api/richieste — invio di una richiesta d'acquisto dal sito.

   Difese anti-spam, in ordine:
     1. campo esca nascosto (i bot lo compilano);
     2. tempo minimo di compilazione (3 s);
     3. Cloudflare Turnstile, se configurato;
     4. massimo 5 richieste l'ora per IP (salvato come hash).
   Prodotti, varianti e prezzi vengono riletti dal database dalla
   funzione create_request: dal browser arrivano solo id e quantità.
   ============================================================ */
import { z } from 'zod';
import {
  handle, json, readJson, HttpError, db, ipHash, siteOrigin,
  verifyTurnstile, emailConfig, sendEmail, emailLayout
} from './_lib/server.js';

const Item = z.object({
  product_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
  quantity: z.coerce.number().int().min(1).max(99)
});

const Body = z.object({
  nome: z.string().trim().min(2, 'Inserisci nome e cognome.').max(120),
  email: z.string().trim().max(254).email('Indirizzo email non valido.'),
  telefono: z.string().trim().max(40).regex(/^[+0-9 ()./-]*$/, 'Numero di telefono non valido.').optional().default(''),
  messaggio: z.string().trim().max(5000, 'Il messaggio è troppo lungo.').optional().default(''),
  privacy: z.literal(true, { error: 'Serve il consenso al trattamento dei dati.' }),
  items: z.array(Item).min(1, 'Aggiungi almeno un prodotto.').max(20),
  pagina: z.string().max(500).optional(),
  sito_web: z.string().optional(),          // campo esca
  t: z.coerce.number().optional(),          // apertura del modulo (ms)
  turnstile: z.string().optional()
});

const DB_ERRORS = {
  product_not_available: 'Uno dei prodotti non è più disponibile: aggiorna la pagina e riprova.',
  variant_not_available: 'Una delle misure scelte non è più disponibile: aggiorna la pagina e riprova.',
  quantity_invalid: 'Quantità non valida.',
  items_invalid: 'Elenco prodotti non valido.'
};

export const POST = handle(async (req) => {
  const raw = await readJson(req, 24_000);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HttpError(400, first?.message || 'Dati non validi.', { field: first?.path?.join('.') });
  }
  const b = parsed.data;

  if (b.sito_web) throw new HttpError(400, 'Invio non valido.');
  if (!b.t || Date.now() - b.t < 3000 || Date.now() - b.t > 24 * 3600 * 1000) {
    throw new HttpError(400, 'Invio troppo rapido: attendi qualche secondo e riprova.');
  }
  if (!(await verifyTurnstile(b.turnstile, req))) {
    throw new HttpError(400, 'Verifica anti-spam non superata: riprova.');
  }

  const hash = ipHash(req);
  const { data: allowed, error: rlErr } = await db().rpc('check_rate_limit', { p_ip_hash: hash, p_max: 5, p_window_seconds: 3600 });
  if (rlErr) throw rlErr;
  if (!allowed) throw new HttpError(429, 'Hai già inviato diverse richieste: riprova tra un\'ora o chiamaci.');

  // stessa variante ripetuta → una riga con quantità sommata
  const merged = new Map();
  for (const it of b.items) {
    const k = `${it.product_id}|${it.variant_id || ''}`;
    const prev = merged.get(k);
    merged.set(k, { ...it, variant_id: it.variant_id || null, quantity: Math.min(99, (prev?.quantity || 0) + it.quantity) });
  }

  const origin = siteOrigin(req);
  const { data, error } = await db().rpc('create_request', {
    p_customer_name: b.nome,
    p_email: b.email,
    p_phone: b.telefono || null,
    p_message: b.messaggio || '',
    p_items: [...merged.values()],
    p_source_url: b.pagina && b.pagina.startsWith(origin) ? b.pagina : null,
    p_ip_hash: hash,
    p_user_agent: req.headers.get('user-agent') || null
  });
  if (error) {
    const key = Object.keys(DB_ERRORS).find(k => error.message?.includes(k));
    if (key) throw new HttpError(409, DB_ERRORS[key]);
    if (error.code === '22P02') throw new HttpError(400, 'Prodotto non valido.');
    throw error;
  }
  const created = Array.isArray(data) ? data[0] : data;

  await notify(created.id, created.number, b, origin);

  return json({ ok: true, numero: created.number }, 201);
});

/** Email all'officina e conferma al cliente; ogni esito finisce nella cronologia. */
async function notify(requestId, number, b, origin) {
  const cfg = emailConfig();
  if (!cfg.notifiche && !cfg.clienti) return;

  const { data: items } = await db()
    .from('request_items').select('product_name, variant_label, sku, quantity')
    .eq('request_id', requestId).order('created_at');
  const righe = (items || []).map(i => `${i.quantity} × ${i.product_name}${i.variant_label ? ` (${i.variant_label})` : ''}${i.sku ? ` — ${i.sku}` : ''}`);

  const log = (type, data) => db().from('request_events').insert({ request_id: requestId, type, data });
  const jobs = [];

  if (cfg.notifiche) {
    jobs.push(sendEmail({
      to: cfg.notify,
      replyTo: b.email,
      subject: `Nuova richiesta ${number} — ${b.nome}`,
      text: [`Nuova richiesta ${number}`, '', `Cliente: ${b.nome}`, `Email: ${b.email}`, `Telefono: ${b.telefono || '—'}`, '',
        'Prodotti:', ...righe, '', 'Messaggio:', b.messaggio || '—', '', `Apri nel pannello: ${origin}/admin/richieste/${requestId}`].join('\n'),
      html: emailLayout(`Nuova richiesta ${number}`, [
        `${b.nome} ha inviato una richiesta dal sito.`,
        b.messaggio ? `Messaggio:\n${b.messaggio}` : 'Nessun messaggio.',
        `Apri nel pannello: ${origin}/admin/richieste/${requestId}`
      ], [['Cliente', b.nome], ['Email', b.email], ['Telefono', b.telefono || '—'], ...righe.map((r, i) => [i ? '' : 'Prodotti', r])])
    }).then(id => log('notification_sent', { to: cfg.notify, id }))
      .catch(e => log('email_failed', { kind: 'notification', error: String(e.message || e) })));
  }

  if (cfg.clienti) {
    jobs.push(sendEmail({
      to: b.email,
      subject: `Abbiamo ricevuto la tua richiesta ${number}`,
      text: [`Ciao ${b.nome},`, '', `abbiamo ricevuto la tua richiesta ${number}. Ti risponderemo al più presto con disponibilità e preventivo.`, '',
        'Riepilogo:', ...righe, '', 'Imperial Performance'].join('\n'),
      html: emailLayout(`Richiesta ${number} ricevuta`, [
        `Ciao ${b.nome},`,
        'abbiamo ricevuto la tua richiesta. Ti risponderemo al più presto con disponibilità e preventivo: non è stato effettuato alcun ordine né pagamento.'
      ], righe.map((r, i) => [i ? '' : 'Riepilogo', r]))
    }).then(id => log('confirmation_sent', { to: b.email, id }))
      .catch(e => log('email_failed', { kind: 'confirmation', error: String(e.message || e) })));
  }

  await Promise.allSettled(jobs);
}
