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
import { creaCopia } from '../scripts/copia-catalogo.mjs';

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

/* Il sito pubblico (catalogo, schede prodotto, cerca veicolo, sitemap)
   legge la copia del catalogo in copia-catalogo/, non il database:
   online si rigenera a ogni pubblicazione del sito (pulsante "Aggiorna
   il sito" del pannello o controllo notturno). Qui la si rigenera dopo
   ogni modifica che il sito deve mostrare; il server di sviluppo rilegge
   i file quando meta.json cambia (controlla al massimo una volta al
   secondo, da cui la breve attesa). */
async function aggiornaCopia() {
  await creaCopia();
  await new Promise((r) => setTimeout(r, 1100));
}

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
  // la copia locale non deve tenere i prodotti di prova appena eliminati
  if (created.products.length || created.categories.length) await creaCopia();
});

/* ---------------- sicurezza: ruolo anonimo ---------------- */
test('anon: nessuna lettura diretta delle tabelle', async () => {
  for (const t of ['products', 'product_variants', 'categories', 'requests', 'request_items', 'admin_users', 'activity_log', 'product_overview',
    'vehicles', 'product_fitments', 'fitment_texts', 'site_settings']) {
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

test('dashboard: numeri uguali ai conteggi delle tabelle, solo per gli utenti del pannello', async () => {
  const s = await admin.rpc('dashboard_stats');
  assert.ifError(s.error);
  const conta = async (tab, filtro = (q) => q) => {
    const r = await filtro(service.from(tab).select('id', { count: 'exact', head: true }));
    assert.ifError(r.error);
    return r.count;
  };
  const d = s.data;
  assert.equal(d.products_total, await conta('products'));
  assert.equal(d.products_published, await conta('products', (q) => q.eq('status', 'published')));
  assert.equal(d.products_draft, await conta('products', (q) => q.eq('status', 'draft')));
  assert.equal(d.products_unavailable, await conta('products', (q) => q.eq('availability', 'unavailable').neq('status', 'archived')));
  assert.equal(d.requests_total, await conta('requests'));
  assert.equal(d.requests_new, await conta('requests', (q) => q.eq('status', 'new')));
  assert.equal(d.requests_open, await conta('requests', (q) => q.in('status', ['in_progress', 'quote_sent', 'awaiting_reply'])));
  assert.equal(d.requests_closed, await conta('requests', (q) => q.eq('status', 'closed')));
  // ultimi 30 giorni, l'ultimo è oggi (ora svizzera)
  assert.equal(d.requests_by_day.length, 30);
  assert.equal(d.requests_by_day.at(-1).day, new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date()));
  assert.ok(d.requests_by_day.every((x) => Number.isInteger(x.count) && x.count >= 0));
  assert.ok(d.requests_by_day.reduce((a, x) => a + x.count, 0) <= d.requests_total);

  assert.equal((await staff.rpc('dashboard_stats')).data?.products_total, d.products_total, 'anche lo staff vede i numeri');
  const fuori = await outsider.rpc('dashboard_stats');
  assert.equal(fuori.data, null, 'utente non del pannello: nessun numero');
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
  for (const t of ['vehicles', 'product_fitments', 'site_settings']) {
    const x = await outsider.from(t).select('*').limit(1);
    assert.equal(x.data?.length || 0, 0, `utente non admin legge ${t}`);
  }
  const fx = await outsider.from('product_fitments').delete().neq('vehicle_id', 0).select();
  assert.equal(fx.data?.length || 0, 0, 'utente non admin non elimina compatibilità');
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

  // catalogo paginato: si filtra sulla categoria di prova; gli indirizzi sono per lingua
  const testItems = async () => (await api(`/api/catalogo?cat=test-${RUN}&per=48`)).body.items;
  const pageUrl = (lang, seg) => `${SITE}/${lang}/${seg}/prodotto-test-${RUN}`;
  assert.ok(!(await testItems()).some((p) => p.id === prod.data.id), 'la bozza non è pubblica');
  assert.equal((await fetch(pageUrl('it', 'prodotti'))).status, 404);

  const pub = await admin.from('products').update({ status: 'published' }).eq('id', prod.data.id);
  assert.ifError(pub.error);
  // sul sito appare con la copia successiva (come online alla prossima pubblicazione)
  assert.ok(!(await testItems()).some((p) => p.id === prod.data.id), 'prima di aggiornare il sito resta fuori');
  // il pannello lo segnala: modifiche da pubblicare (solo per gli admin)
  assert.equal((await api('/api/admin/aggiorna-sito')).status, 401);
  const st = await api('/api/admin/aggiorna-sito', { token: adminToken });
  assert.equal(st.status, 200);
  assert.equal(st.body.daPubblicare, true, 'modifica dal pannello → da pubblicare');
  await aggiornaCopia();
  const st2 = await api('/api/admin/aggiorna-sito', { token: adminToken });
  assert.ok(st2.body.online.versione >= st.body.database.versione, 'la copia nuova contiene la modifica');
  const pp = (await testItems()).find((p) => p.id === prod.data.id);
  assert.ok(pp, "pubblicato → nel catalogo dopo l'aggiornamento del sito");
  // prezzo per il cliente: listino + 22% (marca non tra quelle a prezzo di listino)
  assert.deepEqual([pp.price.from, pp.price.to, pp.variants.length], [134.2, 158.6, 2]);
  assert.ok(!JSON.stringify(pp).includes('cost'), 'prezzo d\'acquisto mai esposto');
  // Aversus, Mille Miglia, WP Wheels, Brock, RC Design e i marchi Aerotechnik:
  // prezzo del listino com'è (anche scritti in altro modo)
  await admin.from('products').update({ brand: 'WP-Wheels' }).eq('id', prod.data.id);
  await aggiornaCopia();
  const wp = (await testItems()).find((p) => p.id === prod.data.id);
  assert.deepEqual([wp.price.from, wp.price.to], [110, 130], 'marca a prezzo di listino');
  await admin.from('products').update({ brand: 'Team 82' }).eq('id', prod.data.id);
  await aggiornaCopia();
  const te = (await testItems()).find((p) => p.id === prod.data.id);
  assert.deepEqual([te.price.from, te.price.to], [110, 130], 'cerchi Aerotechnik: prezzo IVA inclusa del listino');
  // scarichi Remus: listino IVA esclusa → + 22%
  await admin.from('products').update({ brand: 'REMUS' }).eq('id', prod.data.id);
  await aggiornaCopia();
  const re = (await testItems()).find((p) => p.id === prod.data.id);
  assert.deepEqual([re.price.from, re.price.to], [134.2, 158.6], 'Remus: listino + 22%');
  // stessa regola nel database (prezzo salvato nelle richieste)
  for (const [brand, atteso] of [['Team 82', 100], ['WORK', 100], ['remus', 122], ['Keskin', 122]]) {
    const r = await service.rpc('prezzo_cliente', { p_price: 100, p_brand: brand, p_currency: 'CHF' });
    assert.ifError(r.error);
    assert.equal(Number(r.data), atteso, `prezzo_cliente nel database: ${brand}`);
  }
  await admin.from('products').update({ brand: '' }).eq('id', prod.data.id);
  await aggiornaCopia();
  const page = await fetch(pageUrl('it', 'prodotti'));
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /application\/ld\+json/);
  assert.match(html, new RegExp(`Prodotto test ${RUN}`));
  // stessa scheda in tedesco; il vecchio indirizzo senza lingua porta alla pagina italiana
  const de = await fetch(pageUrl('de', 'produkte'));
  assert.equal(de.status, 200);
  assert.match(await de.text(), /<html lang="de"/);
  const old = await fetch(`${SITE}/prodotti/prodotto-test-${RUN}`, { redirect: 'manual' });
  assert.ok([301, 308].includes(old.status), 'vecchio indirizzo reindirizzato');
  assert.equal(new URL(old.headers.get('location'), SITE).pathname, `/it/prodotti/prodotto-test-${RUN}`);

  await admin.from('products').update({ price_visible: false }).eq('id', prod.data.id);
  await aggiornaCopia();
  const hidden = (await testItems()).find((p) => p.id === prod.data.id);
  assert.equal(hidden.price.visible, false);
  assert.ok(hidden.variants.every((x) => x.price === null), 'prezzo nascosto anche sulle varianti');

  await admin.from('categories').update({ active: false }).eq('id', cat.data.id);
  await aggiornaCopia();
  assert.ok(!(await testItems()).some((p) => p.id === prod.data.id), 'categoria inattiva → prodotti nascosti');

  const delCat = await admin.from('categories').delete().eq('id', cat.data.id);
  assert.equal(delCat.error?.code, '23503', 'categoria con prodotti non eliminabile');

  const log = await admin.from('activity_log').select('summary').eq('entity_id', prod.data.id);
  assert.ok(log.data.some((l) => /pubblicato/i.test(l.summary)), 'attività registrata');
});

/* ---------------- lingue, compatibilità veicoli e cambio ---------------- */
test('admin: traduzioni salvate dal pannello compaiono sul sito nella lingua giusta', async () => {
  const cat = await admin.from('categories').insert({
    name: `Lingue ${RUN}`, slug: `lingue-${RUN}`,
    translations: { de: { name: `Sprachen ${RUN}` } },
    spec_fields: [{ key: 'diametro', label: 'Diametro', labels: { de: 'Durchmesser' }, unit: '"', type: 'number', scope: 'variant', filterable: true }]
  }).select().single();
  assert.ifError(cat.error);
  created.categories.push(cat.data.id);

  const prod = await admin.from('products').insert({
    category_id: cat.data.id, name: `Cerchio prova ${RUN}`, slug: `cerchio-prova-${RUN}`, price: 200, currency: 'EUR', status: 'published',
    short_description: 'Descrizione italiana',
    translations: { de: { name: `Testfelge ${RUN}`, short_description: 'Deutsche Beschreibung' } }
  }).select().single();
  assert.ifError(prod.error);
  created.products.push(prod.data.id);

  const list = async (lang, valuta) => (await api(`/api/catalogo?cat=lingue-${RUN}&lang=${lang}&valuta=${valuta}`)).body;
  await aggiornaCopia();
  const item = (await list('de', 'EUR')).items.find((p) => p.id === prod.data.id);
  assert.equal(item?.name, `Testfelge ${RUN}`, 'nome tedesco nel catalogo');
  assert.equal(item.short, 'Deutsche Beschreibung');
  assert.equal(item.categoryName, `Sprachen ${RUN}`, 'nome categoria tedesco');
  assert.deepEqual([item.price.from, item.price.currency], [244, 'EUR'], 'listino EUR + 22% mostrato in EUR');
  // francese senza traduzione: testo italiano, mai vuoto
  const fr = (await list('fr', 'EUR')).items.find((p) => p.id === prod.data.id);
  assert.equal(fr?.name, `Cerchio prova ${RUN}`);
  // in CHF col cambio BCE salvato, arrotondato ai 5 centesimi
  const chf = await list('it', 'CHF');
  const ichf = chf.items.find((p) => p.id === prod.data.id);
  if (chf.rate) {
    assert.equal(ichf.price.currency, 'CHF');
    assert.equal(ichf.price.from, Math.round(244 * chf.rate.eurChf * 20) / 20);
  } else {
    assert.equal(ichf.price.currency, 'EUR', 'senza cambio resta la valuta del listino');
  }

  const page = await fetch(`${SITE}/de/produkte/cerchio-prova-${RUN}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, new RegExp(`Testfelge ${RUN}`));
  assert.match(html, /hreflang="fr"/);

  // modificando il testo italiano dal pannello resta la traduzione tedesca dei testi
  const upd = await admin.from('products').update({ name: `Cerchio prova ${RUN} bis` }).eq('id', prod.data.id);
  assert.ifError(upd.error);
  await aggiornaCopia();
  const again = (await list('de', 'EUR')).items.find((p) => p.id === prod.data.id);
  assert.equal(again?.name, `Testfelge ${RUN}`);
});

test('admin: legge compatibilità veicoli e cambio; i visitatori solo tramite API', async () => {
  const top = await service.from('product_fitments').select('product_id').limit(1).maybeSingle();
  if (top.data) {
    const rows = await admin.from('product_fitments')
      .select('vehicle_id, vehicles(make, model, year_from, year_to)')
      .eq('product_id', top.data.product_id).order('vehicle_id').range(0, 999);
    assert.ifError(rows.error);
    assert.ok(rows.data.length > 0 && rows.data.every((r) => r.vehicles && r.vehicles.make), 'veicoli annidati leggibili dal pannello');
  }
  const fx = await admin.from('site_settings').select('value').eq('key', 'eur_chf').maybeSingle();
  assert.ifError(fx.error);
  const geo = await api('/api/geo', { headers: { 'x-vercel-ip-country': 'DE' } });
  assert.equal(geo.status, 200);
  assert.equal(geo.body.currency, 'EUR', 'Germania → EUR');
  const ch = await api('/api/geo', { headers: { 'x-vercel-ip-country': 'CH' } });
  assert.equal(ch.body.currency, 'CHF', 'Svizzera → CHF');
});

test('pannello prodotti: filtri per marca, fornitore, veicolo e misure (solo admin)', async () => {
  // menu senza categoria: marche, fornitori e marche di veicolo con il numero di prodotti
  const tutti = await admin.rpc('admin_filtri_prodotti', { p_category: null, p_make: null });
  assert.ifError(tutti.error);
  const { brands, suppliers, makes } = tutti.data;
  assert.ok(brands.length > 0 && brands.every((b) => b.v && b.n > 0), 'marche con conteggio');
  const conta = async (q) => { const r = await q; assert.ifError(r.error); return r.count; };
  const b = brands[0];
  assert.equal(await conta(admin.from('product_overview').select('id', { count: 'exact', head: true }).eq('brand', b.v)), b.n, 'filtro marca = numero del menu');
  if (suppliers.length) {
    const s = suppliers[0];
    assert.equal(await conta(admin.from('product_overview').select('id', { count: 'exact', head: true }).eq('supplier', s.v)), s.n, 'filtro fornitore = numero del menu');
  }
  if (makes.length) {
    const m = makes[0];
    assert.equal(await conta(admin.rpc('admin_prodotti', { p_make: m.v }, { count: 'exact', head: true })), m.n, 'filtro veicolo = numero del menu');
    const mod = (await admin.rpc('admin_filtri_prodotti', { p_category: null, p_make: m.v })).data.models;
    assert.ok(mod.length > 0, 'modelli della marca scelta');
    assert.equal(await conta(admin.rpc('admin_prodotti', { p_make: m.v, p_model: mod[0].v }, { count: 'exact', head: true })), mod[0].n, 'filtro modello = numero del menu');
  }

  // misure della categoria (cerchi + sottocategorie): ogni valore, anche dentro "5x108, 5x112"
  const cats = [cerchiId, ...((await service.from('categories').select('id').eq('parent_id', cerchiId)).data || []).map((c) => c.id)];
  const cerchi = await admin.rpc('admin_filtri_prodotti', { p_category: cerchiId, p_make: null });
  assert.ifError(cerchi.error);
  for (const key of ['diametro', 'foratura']) {
    const v = (cerchi.data.attrs[key] || [])[0];
    if (!v) continue;
    assert.ok(!v.v.includes(', '), `${key}: valori separati`);
    const n = await conta(admin.rpc('admin_prodotti', { p_attrs: { [key]: [v.v] } }, { count: 'exact', head: true }).in('category_id', cats));
    assert.equal(n, v.n, `filtro ${key} = numero del menu`);
  }

  // chi non è del pannello non vede nulla; i visitatori non possono chiamarle
  const fuori = await outsider.rpc('admin_filtri_prodotti', { p_category: null, p_make: null });
  assert.equal(fuori.data, null, 'utente esterno: nessun valore');
  const fuori2 = await outsider.rpc('admin_prodotti', { p_make: null }).limit(1);
  assert.deepEqual(fuori2.data, [], 'utente esterno: nessun prodotto');
  assert.ok((await anon.rpc('admin_filtri_prodotti', {})).error, 'visitatore: funzione non eseguibile');
  assert.ok((await anon.rpc('admin_prodotti', {})).error, 'visitatore: funzione non eseguibile');
});

test('cerca veicolo: scelta auto o moto', async () => {
  const tutte = (await api('/api/veicoli?lang=it')).body.makes;
  const auto = (await api('/api/veicoli?lang=it&tipo=auto')).body.makes;
  const moto = (await api('/api/veicoli?lang=it&tipo=moto')).body.makes;
  assert.equal((await api('/api/veicoli?tipo=bici')).status, 400, 'tipo non valido rifiutato');
  // ogni marca sta in una lista sola (le moto hanno marche proprie: "Honda Moto", "BMW Motorrad")
  const slug = (/** @type {any[]} */ l) => l.map((m) => m.slug).sort();
  assert.deepEqual(slug([...auto, ...moto]), slug(tutte), 'auto + moto = tutte le marche');
  assert.ok(!auto.some((m) => moto.some((x) => x.slug === m.slug)), 'nessuna marca in entrambe le liste');
  if (moto.length) {
    // nella lista moto il nome è senza "Moto"; modelli e motori sono solo moto/scooter
    assert.ok(!moto.some((m) => / Moto$/.test(m.name)), 'nomi delle marche moto senza "Moto"');
    const m = moto[0];
    const modelli = (await api(`/api/veicoli?lang=de&tipo=moto&marca=${m.slug}`)).body.models;
    assert.ok(modelli.length > 0);
    const motori = (await api(`/api/veicoli?lang=de&tipo=moto&marca=${m.slug}&modello=${modelli[0].slug}`)).body.engines;
    assert.ok(motori.length > 0 && motori.every((e) => ['Motorrad', 'Roller'].includes(e.body)), 'solo moto e scooter');
    assert.equal((await api(`/api/veicoli?lang=it&tipo=auto&marca=${m.slug}`)).body.models.length, 0, 'marca moto vuota tra le auto');
  }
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
