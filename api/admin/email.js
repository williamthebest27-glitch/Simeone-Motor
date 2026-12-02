// @ts-check
/* POST /api/admin/email — risposta al cliente dal pannello.
   Richiede un admin autenticato; l'email parte da Resend e viene
   registrata nella cronologia della richiesta (il cambio di stato lo fa
   il pannello con il token dell'utente, così resta tracciato chi l'ha fatto). Disponibile solo
   quando il dominio email è configurato (EMAIL_CLIENTI_ATTIVE). */
import { z } from 'zod';
import { handle, json, readJson, HttpError, db, requireAdmin, emailConfig, sendEmail, emailLayout } from '../_lib/server.js';

const Body = z.object({
  request_id: z.string().uuid(),
  subject: z.string().trim().min(3, 'Oggetto troppo corto.').max(200),
  message: z.string().trim().min(5, 'Scrivi il testo della risposta.').max(10000)
});

export const POST = handle(async (req) => {
  const { user } = await requireAdmin(req);
  const cfg = emailConfig();
  if (!cfg.clienti) {
    throw new HttpError(409, 'Invio dal pannello non ancora attivo: serve un dominio email verificato. Usa "Apri nel programma di posta".');
  }
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || 'Dati non validi.');
  const b = parsed.data;

  const { data: r, error } = await db().from('requests').select('id, number, email, customer_name').eq('id', b.request_id).maybeSingle();
  if (error) throw error;
  if (!r) throw new HttpError(404, 'Richiesta non trovata.');

  try {
    const id = await sendEmail({
      to: r.email,
      subject: b.subject,
      text: b.message,
      html: emailLayout(b.subject, [b.message])
    });
    await db().from('request_events').insert({
      request_id: r.id, type: 'email_sent', actor_id: user.id,
      data: { to: r.email, subject: b.subject, body: b.message, id }
    });
  } catch (e) {
    await db().from('request_events').insert({
      request_id: r.id, type: 'email_failed', actor_id: user.id,
      data: { kind: 'reply', to: r.email, subject: b.subject, error: String(e?.message || e) }
    });
    throw new HttpError(502, `Email non inviata: ${e?.message || 'errore del servizio email'}`);
  }

  return json({ ok: true });
});
