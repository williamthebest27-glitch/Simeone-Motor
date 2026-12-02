#!/usr/bin/env node
/* ============================================================
   Crea (o riabilita) un utente del pannello /admin.

   Uso:
     npm run admin:crea -- <email> "<Nome Cognome>" [--ruolo owner|staff] [--sito https://…]

   Stampa un link personale (valido un'ora, un solo utilizzo) con cui
   l'utente imposta la propria password: nessuna password passa da qui.
   Serve per il PRIMO titolare; gli altri utenti si invitano dal
   pannello, sezione Utenti.

   Solo in locale (Supabase su 127.0.0.1/localhost) l'opzione
   --password-test imposta la password presa da TEST_ADMIN_PASSWORD,
   per i test automatici.
   ============================================================ */
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const pos = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--ruolo') && !(args[i - 1] || '').startsWith('--sito'));
const opt = (n, d) => { const i = args.indexOf('--' + n); return i > -1 ? args[i + 1] : d; };
const [email, fullName = ''] = pos;
const role = opt('ruolo', 'owner');
const site = (opt('sito', process.env.SITE_URL || 'http://localhost:3000')).replace(/\/+$/, '');

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !['owner', 'staff'].includes(role)) {
  console.error('Uso: npm run admin:crea -- <email> "<Nome Cognome>" [--ruolo owner|staff] [--sito https://…]');
  process.exit(1);
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) { console.error('Mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.'); process.exit(1); }
const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(SUPABASE_URL);
const testPassword = args.includes('--password-test') ? process.env.TEST_ADMIN_PASSWORD : null;
if (args.includes('--password-test') && (!local || !testPassword)) {
  console.error('--password-test è consentito solo con Supabase locale e TEST_ADMIN_PASSWORD impostata.');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const lower = email.toLowerCase();

const { data: list, error: lErr } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (lErr) { console.error('✗', lErr.message); process.exit(1); }
let user = list.users.find((u) => (u.email || '').toLowerCase() === lower);
if (!user) {
  const { data, error } = await db.auth.admin.createUser({
    email: lower, email_confirm: true, user_metadata: { full_name: fullName },
    ...(testPassword ? { password: testPassword } : {})
  });
  if (error) { console.error('✗ utente non creato:', error.message); process.exit(1); }
  user = data.user;
} else if (testPassword) {
  await db.auth.admin.updateUserById(user.id, { password: testPassword });
}

const { error: upErr } = await db.from('admin_users').upsert(
  { user_id: user.id, email: lower, full_name: fullName, role, active: true },
  { onConflict: 'user_id' }
);
if (upErr) { console.error('✗ abilitazione al pannello non riuscita:', upErr.message); process.exit(1); }
await db.from('activity_log').insert({ actor_id: null, entity: 'user', entity_id: user.id, action: 'created', summary: `Utente abilitato da riga di comando: ${lower} (${role === 'owner' ? 'titolare' : 'staff'})` });

console.log(`✓ ${lower} abilitato al pannello come ${role === 'owner' ? 'TITOLARE' : 'staff'}`);
if (testPassword) {
  console.log('  password di test impostata (TEST_ADMIN_PASSWORD, solo in locale)');
} else {
  const { data, error } = await db.auth.admin.generateLink({ type: 'recovery', email: lower, options: { redirectTo: `${site}/admin/imposta-password` } });
  if (error) { console.error('✗ link non generato:', error.message); process.exit(1); }
  console.log('\nLink per impostare la password (valido un\'ora, un solo utilizzo):\n');
  console.log('  ' + data.properties.action_link + '\n');
}
