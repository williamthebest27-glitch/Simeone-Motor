/* ============================================================
   Test end-to-end su Supabase LOCALE + server di sviluppo.
     1. npm run dev   (in un'altra finestra)
     2. npm test
   Verificano sicurezza (RLS, permessi, API protette), CRUD del
   catalogo, immagini, richieste e utenti. Non toccano mai il
   progetto online: si rifiutano di girare se SUPABASE_URL non è
   locale. Ogni dato di prova creato viene rimosso alla fine.
   ============================================================ */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE = process.env.TEST_SITE_URL || 'http://localhost:3000';
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL;
const ADMIN_PW = process.env.TEST_ADMIN_PASSWORD;

if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ || '')) {
  console.error('I test girano solo contro Supabase locale.');
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(URL_, SERVICE, opts);
const anon = createClient(URL_, ANON, opts);
const admin = createClient(URL_, ANON, opts);
const outsider = createClient(URL_, ANON, opts);
const staff = createClient(URL_, ANON, opts);

const RUN = Date.now().toString(36);
const created = { users: [], categories: [], products: [], requests: [], files: [] };
let adminToken, outsiderToken, staffToken, cerchiId, publishedProduct;

const api = (path, { method = 'GET', token, body, headers = {} } = {}) =>
  fetch(SITE + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), headers: r.headers }));

async function makeUser(email, password, { adminRole } = {}) {
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.users.push(data.user.id);
  if (adminRole) await service.from('admin_users').insert({ user_id: data.user.id, email, full_name: 'Test ' + adminRole, role: adminRole });
  return data.user;
}

before(async () => {
  await service.from('request_rate_limits').delete().neq('id', 0);
  const s = await admin.auth.signInWithPassword({ email: ADMIN_EMAIL, password: ADMIN_PW });
  assert.ifError(s.error);
  adminToken = s.data.session.access_token;

  const pw = 'Prova' + RUN + 'x9Z';
  await makeUser(`esterno-${RUN}@simeone.test`, pw);
  outsiderToken = (await outsider.auth.signInWithPassword({ email: `esterno-${RUN}@simeone.test`, password: pw })).data.session.access_token;
  await makeUser(`staff-${RUN}@simeone.test`, pw, { adminRole: 'staff' });
  staffToken = (await staff.auth.signInWithPassword({ email: `staff-${RUN}@simeone.test`, password: pw })).data.session.access_token;

  cerchiId = (await service.from('categories').select('id').eq('slug', 'cerchi').single()).data.id;
  publishedProduct = (await service.from('products').select('id, product_variants(id)').eq('status', 'published').limit(1).single()).data;
});

after(async () => {
  for (const id of created.requests) await service.from('requests').delete().eq('id', id);
  if (created.files.length) await service.storage.from('product-images').remove(created.files);
  for (const id of created.products) await service.from('products').delete().eq('id', id);
  for (const id of created.categories) await service.from('categories').delete().eq('id', id);
  for (const id of created.users) await service.auth.admin.deleteUser(id);
  await service.from('request_rate_limits').delete().neq('id', 0);
});

/* ---------------- sicurezza: ruolo anonimo ---------------- */
test('anon: nessuna lettura diretta delle tabelle', async () => {
  for (const t of ['products', 'product_variants', 'categories', 'requests', 'request_items', 'admin_users', 'activity_log', 'product_overview']) {
    const { data, error } = await anon.from(t).select('*').limit(1);
    assert.ok(error || (data && data.length === 0), `anon legge ${t}`);
  }
});

test('anon: non può creare richieste aggirando l\'API né chiamare le funzioni riservate', async () => {
  const ins = await anon.from('requests').insert({ customer_name: 'x', email: 'x@x.it', privacy_consent_at: new Date().toISOString() });
  assert.ok(ins.error);
  const rpc = await anon.rpc('create_request', { p_customer_name: 'x', p_email: 'x@x.it', p_phone: null, p_message: '', p_items: [], p_source_url: null, p_ip_hash: null, p_user_agent: null });
  assert.ok(rpc.error);
  const stats = await anon.rpc('dashboard_stats');
  assert.ok(stats.error);
});

test('anon: non può caricare immagini nello storage', async () => {
  const up = await anon.storage.from('product-images').upload(`hack-${RUN}.png`, new Blob(['x'], { type: 'image/png' }));
  assert.ok(up.error);
});

/* ---------------- sicurezza: utente autenticato NON admin ---------------- */
test('utente autenticato non admin: nessun dato e nessuna scrittura', async () => {
  const p = await outsider.from('products').select('id').limit(5);
  assert.equal(p.data?.length || 0, 0);
  const r = await outsider.from('requests').select('id').limit(5);
  assert.equal(r.data?.length || 0, 0);
  const ins = await outsider.from('categories').insert({ name: 'Hack', slug: `hack-${RUN}` });
  assert.ok(ins.error);
  const up = await outsider.storage.from('product-images').upload(`hack-${RUN}.png`, new Blob(['x'], { type: 'image/png' }));
  assert.ok(up.error);
  const promo = await outsider.from('admin_users').insert({ user_id: (await outsider.auth.getUser()).data.user.id, email: 'x', role: 'owner' });
  assert.ok(promo.error, 'un utente non può auto-promuoversi admin');
});

test('API admin: 401 senza token, 403 per non admin, 403 per staff sulle azioni del titolare', async () => {
  assert.equal((await api('/api/admin/utenti')).status, 401);
  assert.equal((await api('/api/admin/utenti', { token: outsiderToken })).status, 403);
  assert.equal((await api('/api/admin/utenti', { token: staffToken })).status, 200);
  const inv = await api('/api/admin/utenti', { method: 'POST', token: staffToken, body: { action: 'invite', email: `x-${RUN}@simeone.test` } });
  assert.equal(inv.status, 403);
  assert.equal((await api('/api/admin/email', { method: 'POST', token: outsiderToken, body: {} })).status, 403);
});

/* ---------------- catalogo: CRUD completo ---------------- */
test('admin: categoria, prodotto, varianti, immagine, pubblicazione e visibilità sul sito', async () => {
  const cat = await admin.from('categories').insert({ name: `Test ${RUN}`, slug: `test-${RUN}`, spec_fields: [{ key: 'diametro', label: 'Diametro', unit: '"', type: 'number', scope: 'variant', filterable: true }] }).select().single();
  assert.ifError(cat.error);
  created.categories.push(cat.data.id);

  const prod = await admin.from('products').insert({ category_id: cat.data.id, name: `Prodotto test ${RUN}`, slug: `prodotto-test-${RUN}`, sku: `T-${RUN}`, price: 100, currency: 'CHF', status: 'draft' }).select().single();
  assert.ifError(prod.error);
  created.products.push(prod.data.id);

  const dup = await admin.from('products').insert({ category_id: cat.data.id, name: 'dup', slug: `prodotto-test-${RUN}` });
  assert.equal(dup.error?.code, '23505', 'slug duplicato rifiutato');

  const neg = await admin.from('products').update({ price: -5 }).eq('id', prod.data.id);
  assert.equal(neg.error?.code, '23514', 'prezzo negativo rifiutato');

  const v = await admin.from('product_variants').insert([
    { product_id: prod.data.id, sku: `T-${RUN}-A`, label: '19"', attributes: { diametro: 19 }, price: 110, cost_price: 70 },
    { product_id: prod.data.id, sku: `T-${RUN}-B`, label: '20"', attributes: { diametro: 20 }, price: 130, cost_price: 80 }
  ]).select();
  assert.ifError(v.error);

  const path = `${prod.data.id}/test.png`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8AAAAMBAQAY3Y2wAAAAAElFTkSuQmCC', 'base64');
  const up = await admin.storage.from('product-images').upload(path, new Blob([png], { type: 'image/png' }));
  assert.ifError(up.error);
  created.files.push(path);
  const img = await admin.from('product_images').insert({ product_id: prod.data.id, storage_path: path, is_primary: true, alt: 'test' });
  assert.ifError(img.error);
  const bad = await admin.storage.from('product-images').upload(`${prod.data.id}/x.txt`, new Blob(['ciao'], { type: 'text/plain' }));
  assert.ok(bad.error, 'formato non immagine rifiutato dallo storage');

  let cat1 = await api('/api/catalogo');
  assert.ok(!cat1.body.products.some((p) => p.id === prod.data.id), 'la bozza non è pubblica');
  assert.equal((await fetch(`${SITE}/prodotti/prodotto-test-${RUN}`)).status, 404);

  const pub = await admin.from('products').update({ status: 'published' }).eq('id', prod.data.id);
  assert.ifError(pub.error);
  cat1 = await api('/api/catalogo');
  const pp = cat1.body.products.find((p) => p.id === prod.data.id);
  assert.ok(pp, 'pubblicato → nel catalogo');
  assert.deepEqual([pp.price.from, pp.price.to, pp.variants.length], [110, 130, 2]);
  assert.ok(!JSON.stringify(pp).includes('cost'), 'prezzo d\'acquisto mai esposto');
  const page = await fetch(`${SITE}/prodotti/prodotto-test-${RUN}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /application\/ld\+json/);
  assert.match(html, new RegExp(`Prodotto test ${RUN}`));

  await admin.from('products').update({ price_visible: false }).eq('id', prod.data.id);
  const hidden = (await api('/api/catalogo')).body.products.find((p) => p.id === prod.data.id);
  assert.equal(hidden.price.visible, false);
  assert.ok(hidden.variants.every((x) => x.price === null), 'prezzo nascosto anche sulle varianti');

  await admin.from('categories').update({ active: false }).eq('id', cat.data.id);
  assert.ok(!(await api('/api/catalogo')).body.products.some((p) => p.id === prod.data.id), 'categoria inattiva → prodotti nascosti');

  const delCat = await admin.from('categories').delete().eq('id', cat.data.id);
  assert.equal(delCat.error?.code, '23503', 'categoria con prodotti non eliminabile');

  const log = await admin.from('activity_log').select('summary').eq('entity_id', prod.data.id);
  assert.ok(log.data.some((l) => /pubblicato/i.test(l.summary)), 'attività registrata');
});

/* ---------------- richieste dal sito ---------------- */
const validBody = () => ({
  nome: 'Cliente Test', email: `cliente-${RUN}@example.com`, telefono: '+41 79 000 00 00', messaggio: 'Test automatico',
  privacy: true, t: Date.now() - 10_000, items: [{ product_id: publishedProduct.id, variant_id: publishedProduct.product_variants[0]?.id || null, quantity: 4 }]
});

test('richieste: validazione e anti-spam', async () => {
  const noPrivacy = await api('/api/richieste', { method: 'POST', body: { ...validBody(), privacy: false } });
  assert.equal(noPrivacy.status, 400);
  const badMail = await api('/api/richieste', { method: 'POST', body: { ...validBody(), email: 'non-una-email' } });
  assert.equal(badMail.status, 400);
  const bot = await api('/api/richieste', { method: 'POST', body: { ...validBody(), sito_web: 'http://spam' } });
  assert.equal(bot.status, 400);
  const fast = await api('/api/richieste', { method: 'POST', body: { ...validBody(), t: Date.now() } });
  assert.equal(fast.status, 400);
  const draft = (await service.from('products').select('id').eq('status', 'draft').limit(1).single()).data;
  const notPub = await api('/api/richieste', { method: 'POST', body: { ...validBody(), items: [{ product_id: draft.id, quantity: 1 }] } });
  assert.equal(notPub.status, 409, 'prodotto in bozza non richiedibile');
  const wrongType = await fetch(`${SITE}/api/richieste`, { method: 'POST', body: 'nome=x' });
  assert.equal(wrongType.status, 415);
});

test('richieste: invio valido, snapshot dal database, gestione dal pannello', async () => {
  const body = validBody();
  body.items[0].quantity = 2;
  const res = await api('/api/richieste', { method: 'POST', body });
  assert.equal(res.status, 201);
  assert.match(res.body.numero, /^R-\d{4}-\d{5}$/);
  const r = (await admin.from('requests').select('*, request_items(*)').eq('number', res.body.numero).single()).data;
  created.requests.push(r.id);
  assert.equal(r.status, 'new');
  assert.equal(r.request_items[0].quantity, 2);
  assert.ok(r.request_items[0].product_name.length > 0, 'nome prodotto preso dal database');
  assert.ok(r.ip_hash && r.ip_hash.length === 32, 'IP salvato solo come hash');

  const up = await admin.from('requests').update({ status: 'in_progress' }).eq('id', r.id);
  assert.ifError(up.error);
  const tamper = await admin.from('requests').update({ email: 'altro@example.com' }).eq('id', r.id);
  assert.ok(tamper.error, 'i dati del cliente non sono modificabili');

  const me = (await admin.auth.getUser()).data.user.id;
  const note = await admin.from('request_notes').insert({ request_id: r.id, body: 'nota interna', author_id: me });
  assert.ifError(note.error);
  const forged = await admin.from('request_notes').insert({ request_id: r.id, body: 'falsa', author_id: created.users[0] });
  assert.ok(forged.error, 'non si può scrivere una nota a nome di altri');

  const ev = (await admin.from('request_events').select('type, actor_id').eq('request_id', r.id)).data;
  assert.ok(ev.some((e) => e.type === 'created'));
  assert.ok(ev.some((e) => e.type === 'status_changed' && e.actor_id === me), 'cambio stato con autore');
  assert.ok(ev.some((e) => e.type === 'note_added'));

  const staffDel = await staff.from('requests').delete().eq('id', r.id).select();
  assert.equal(staffDel.data?.length || 0, 0, 'lo staff non elimina le richieste');
  const notes = await anon.from('request_notes').select('*');
  assert.ok(notes.error || notes.data.length === 0, 'note mai visibili al pubblico');

  const reply = await api('/api/admin/email', { method: 'POST', token: adminToken, body: { request_id: r.id, subject: 'Prova', message: 'Testo di prova' } });
  assert.equal(reply.status, 409, 'invio email bloccato finché il dominio non è configurato');
});

test('richieste: limite di 5 invii l\'ora per IP', async () => {
  await service.from('request_rate_limits').delete().neq('id', 0);
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const res = await api('/api/richieste', { method: 'POST', body: validBody() });
    if (res.body?.numero) {
      const { data } = await service.from('requests').select('id').eq('number', res.body.numero).single();
      created.requests.push(data.id);
    }
    statuses.push(res.status);
  }
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429]);
});

/* ---------------- utenti ---------------- */
test('utenti: invito dal titolare, link password, disattivazione immediata', async () => {
  const email = `invitato-${RUN}@simeone.test`;
  const inv = await api('/api/admin/utenti', { method: 'POST', token: adminToken, body: { action: 'invite', email, full_name: 'Invitato Test', role: 'staff' } });
  assert.equal(inv.status, 201);
  assert.match(inv.body.link, /token=|verify/);
  const row = (await service.from('admin_users').select('user_id').eq('email', email).single()).data;
  created.users.push(row.user_id);

  const again = await api('/api/admin/utenti', { method: 'POST', token: adminToken, body: { action: 'invite', email } });
  assert.equal(again.status, 409);

  const me = (await admin.auth.getUser()).data.user.id;
  const selfDemote = await api('/api/admin/utenti', { method: 'PATCH', token: adminToken, body: { user_id: me, role: 'staff' } });
  assert.equal(selfDemote.status, 409, 'il titolare non può declassarsi da solo');

  const staffId = (await staff.auth.getUser()).data.user.id;
  const off = await api('/api/admin/utenti', { method: 'PATCH', token: adminToken, body: { user_id: staffId, active: false } });
  assert.equal(off.status, 200);
  const blocked = await staff.from('products').select('id').limit(1);
  assert.equal(blocked.data?.length || 0, 0, 'utente disattivato: nessun dato con la sessione ancora aperta');
  assert.equal((await api('/api/admin/utenti', { token: staffToken })).status, 403);
});
