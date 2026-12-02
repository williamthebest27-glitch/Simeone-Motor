// @ts-check
/* ============================================================
   /api/admin/utenti — gestione degli utenti del pannello.

   GET     elenco (qualsiasi admin)
   POST    { action: "invite", email, full_name, role }   (titolare)
           { action: "reset-link", user_id }              (titolare)
   PATCH   { user_id, full_name?, role?, active? }        (titolare;
           il proprio nome può cambiarlo chiunque)
   DELETE  { user_id }                                    (titolare)

   Gli inviti non dipendono dalle email di Supabase: il server
   genera il link per impostare la password; se il dominio email è
   configurato lo invia, altrimenti il pannello lo mostra al
   titolare da girare al collaboratore.
   ============================================================ */
import { z } from 'zod';
import {
  handle, json, readJson, HttpError, db, requireAdmin, siteOrigin,
  emailConfig, sendEmail, emailLayout
} from '../_lib/server.js';

const Invite = z.object({
  action: z.literal('invite'),
  email: z.string().trim().toLowerCase().email('Email non valida.').max(254),
  full_name: z.string().trim().max(120).default(''),
  role: z.enum(['owner', 'staff']).default('staff')
});
const ResetLink = z.object({ action: z.literal('reset-link'), user_id: z.string().uuid() });
const Patch = z.object({
  user_id: z.string().uuid(),
  full_name: z.string().trim().max(120).optional(),
  role: z.enum(['owner', 'staff']).optional(),
  active: z.boolean().optional()
});
const Delete = z.object({ user_id: z.string().uuid() });

function parse(schema, body) {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message || 'Dati non validi.');
  return r.data;
}

const logActivity = (actorId, entityId, action, summary) =>
  db().from('activity_log').insert({ actor_id: actorId, entity: 'user', entity_id: entityId, action, summary });

async function passwordLink(req, email) {
  const { data, error } = await db().auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: `${siteOrigin(req)}/admin/imposta-password` }
  });
  if (error) throw error;
  return data.properties.action_link;
}

async function maybeSendLink(email, name, link, invited) {
  const cfg = emailConfig();
  if (!cfg.clienti) return false;
  await sendEmail({
    to: email,
    subject: invited ? 'Accesso al pannello Imperial Performance' : 'Reimposta la password del pannello Imperial Performance',
    text: `${name ? `Ciao ${name},\n\n` : ''}${invited ? 'sei stato invitato al pannello di gestione di Imperial Performance.' : 'è stata richiesta una nuova password per il pannello.'}\nImposta la password da qui (link valido per un'ora):\n${link}`,
    html: emailLayout(invited ? 'Accesso al pannello' : 'Nuova password', [
      invited ? 'Sei stato invitato al pannello di gestione di Imperial Performance.' : 'È stata richiesta una nuova password per il pannello.',
      `Imposta la password da questo link (valido per un'ora):\n${link}`
    ])
  });
  return true;
}

export const GET = handle(async (req) => {
  await requireAdmin(req);
  const [{ data: admins, error }, { data: list, error: e2 }] = await Promise.all([
    db().from('admin_users').select('user_id, email, full_name, role, active, created_at').order('created_at'),
    db().auth.admin.listUsers({ page: 1, perPage: 1000 })
  ]);
  if (error) throw error;
  if (e2) throw e2;
  const byId = new Map(list.users.map(u => [u.id, u]));
  return json({
    users: admins.map(a => ({
      ...a,
      last_sign_in_at: byId.get(a.user_id)?.last_sign_in_at || null,
      password_set: Boolean(byId.get(a.user_id)?.last_sign_in_at)
    }))
  });
});

export const POST = handle(async (req) => {
  const { user } = await requireAdmin(req, { owner: true });
  const body = await readJson(req);

  if (body?.action === 'invite') {
    const b = parse(Invite, body);
    const { data: existing } = await db().from('admin_users').select('user_id').eq('email', b.email).maybeSingle();
    if (existing) throw new HttpError(409, 'Questo utente ha già accesso al pannello.');

    // utente auth già esistente (es. rimosso in passato) oppure nuovo
    const { data: list } = await db().auth.admin.listUsers({ page: 1, perPage: 1000 });
    let authUser = list?.users.find(u => (u.email || '').toLowerCase() === b.email);
    if (!authUser) {
      const { data, error } = await db().auth.admin.createUser({ email: b.email, email_confirm: true, user_metadata: { full_name: b.full_name } });
      if (error) throw new HttpError(400, `Utente non creato: ${error.message}`);
      authUser = data.user;
    }
    const { error: insErr } = await db().from('admin_users').insert({
      user_id: authUser.id, email: b.email, full_name: b.full_name, role: b.role, active: true
    });
    if (insErr) throw insErr;
    await logActivity(user.id, authUser.id, 'created', `Utente invitato: ${b.email} (${b.role === 'owner' ? 'titolare' : 'staff'})`);

    const link = await passwordLink(req, b.email);
    let sent = false;
    try { sent = await maybeSendLink(b.email, b.full_name, link, true); } catch { sent = false; }
    return json({ ok: true, sent, link: sent ? null : link }, 201);
  }

  if (body?.action === 'reset-link') {
    const b = parse(ResetLink, body);
    const { data: target } = await db().from('admin_users').select('email, full_name').eq('user_id', b.user_id).maybeSingle();
    if (!target) throw new HttpError(404, 'Utente non trovato.');
    const link = await passwordLink(req, target.email);
    let sent = false;
    try { sent = await maybeSendLink(target.email, target.full_name, link, false); } catch { sent = false; }
    return json({ ok: true, sent, link: sent ? null : link });
  }

  throw new HttpError(400, 'Azione non riconosciuta.');
});

export const PATCH = handle(async (req) => {
  const { user, admin } = await requireAdmin(req);
  const b = parse(Patch, await readJson(req));
  const self = b.user_id === user.id;
  const onlyName = b.role === undefined && b.active === undefined;
  if (!(admin.role === 'owner' || (self && onlyName))) throw new HttpError(403, 'Operazione riservata al titolare.');
  if (self && (b.active === false || b.role === 'staff')) {
    throw new HttpError(409, 'Non puoi disattivare o declassare il tuo stesso account.');
  }
  const patch = {};
  if (b.full_name !== undefined) patch.full_name = b.full_name;
  if (b.role !== undefined) patch.role = b.role;
  if (b.active !== undefined) patch.active = b.active;
  const { data, error } = await db().from('admin_users').update(patch).eq('user_id', b.user_id).select('email').maybeSingle();
  if (error) {
    if (error.hint === 'last_owner') throw new HttpError(409, 'Deve restare almeno un titolare attivo.');
    throw error;
  }
  if (!data) throw new HttpError(404, 'Utente non trovato.');
  // un utente disattivato perde subito l'accesso ai dati: ogni policy RLS
  // passa da is_admin(), che controlla active a ogni query
  if (!onlyName) await logActivity(user.id, b.user_id, 'updated', `Utente aggiornato: ${data.email}`);
  return json({ ok: true });
});

export const DELETE = handle(async (req) => {
  const { user } = await requireAdmin(req, { owner: true });
  const b = parse(Delete, await readJson(req));
  if (b.user_id === user.id) throw new HttpError(409, 'Non puoi eliminare il tuo stesso account.');
  const { data: target } = await db().from('admin_users').select('email, role, active').eq('user_id', b.user_id).maybeSingle();
  if (!target) throw new HttpError(404, 'Utente non trovato.');
  const { error } = await db().auth.admin.deleteUser(b.user_id);
  if (error) {
    if (/titolare/i.test(error.message)) throw new HttpError(409, 'Deve restare almeno un titolare attivo.');
    throw error;
  }
  await logActivity(user.id, b.user_id, 'deleted', `Utente rimosso: ${target.email}`);
  return json({ ok: true });
});
