/* ============================================================
   Test del gestionale (clienti, fatture, pagamenti, calendario,
   resi e garanzie) su Supabase LOCALE.
     npm test   (non serve il server di sviluppo per questi)
   Verificano permessi (anon, utente non admin, staff, titolare),
   numerazione, stati e regole dei soldi direttamente sul
   database. Si rifiutano di girare se SUPABASE_URL non è locale.
   Ogni dato di prova viene rimosso alla fine (service role).
   ============================================================ */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { computeTotals, lineToDraft } from '../admin/src/lib/fatture.ts';

const URL_ = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OWNER_EMAIL = process.env.TEST_ADMIN_EMAIL;
const OWNER_PW = process.env.TEST_ADMIN_PASSWORD;

if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ || '')) {
  console.error('I test girano solo contro Supabase locale.');
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(URL_, SERVICE, opts);
const anon = createClient(URL_, ANON, opts);
const owner = createClient(URL_, ANON, opts);
const staff = createClient(URL_, ANON, opts);
const outsider = createClient(URL_, ANON, opts);

const RUN = Date.now().toString(36);
const created = { users: [], clients: [], invoices: [], events: [], returns: [], requests: [] };
let staffId, settingsBefore;

/** Oggi in Svizzera/Italia, «aaaa-mm-gg» (come il database). */
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(new Date());
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function makeUser(email, password, role) {
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.users.push(data.user.id);
  if (role) await service.from('admin_users').insert({ user_id: data.user.id, email, full_name: 'Test ' + role, role });
  return data.user;
}

async function newClient(db = owner, extra = {}) {
  const { data, error } = await db.from('clients').insert({ name: `Cliente prova ${RUN} ${created.clients.length}`, city: 'Lugano', ...extra }).select().single();
  assert.ifError(error);
  created.clients.push(data.id);
  return data;
}

async function newInvoice(clientId, { lines, status = 'bozza', ...extra } = {}) {
  const { data, error } = await owner.from('invoices').insert({
    client_id: clientId, currency: 'CHF', status,
    lines: lines || [{ description: 'Cerchio prova', quantity: 2, unit_price: 100, vat_rate: 0 }], ...extra
  }).select().single();
  assert.ifError(error);
  created.invoices.push(data.id);
  return data;
}

before(async () => {
  const s = await owner.auth.signInWithPassword({ email: OWNER_EMAIL, password: OWNER_PW });
  assert.ifError(s.error);
  const pw = 'Prova' + RUN + 'x9Z';
  staffId = (await makeUser(`staff-g-${RUN}@simeone.test`, pw, 'staff')).id;
  assert.ifError((await staff.auth.signInWithPassword({ email: `staff-g-${RUN}@simeone.test`, password: pw })).error);
  await makeUser(`esterno-g-${RUN}@simeone.test`, pw);
  assert.ifError((await outsider.auth.signInWithPassword({ email: `esterno-g-${RUN}@simeone.test`, password: pw })).error);
  settingsBefore = (await service.from('invoice_settings').select('data').single()).data.data;
});

after(async () => {
  await service.from('invoice_settings').update({ data: settingsBefore }).eq('id', true);
  for (const id of created.requests) await service.from('requests').delete().eq('id', id);
  for (const id of created.returns) await service.from('returns').delete().eq('id', id);
  if (created.clients.length) await service.from('returns').delete().in('client_id', created.clients);
  for (const id of created.invoices) await service.from('payments').delete().eq('invoice_id', id);
  for (const id of created.invoices) await service.from('invoices').delete().eq('id', id);
  for (const id of created.events) await service.from('calendar_events').delete().eq('id', id);
  for (const id of created.clients) await service.from('clients').delete().eq('id', id);
  for (const id of created.users) await service.auth.admin.deleteUser(id);
});

const TABLES = ['clients', 'invoices', 'payments', 'calendar_events', 'invoice_settings', 'invoice_overview', 'payment_overview',
  'client_overview', 'returns', 'return_events', 'return_overview', 'return_item_overview'];

/* ---------------- sicurezza ---------------- */
test('anon: nessuna lettura, scrittura o funzione del gestionale', async () => {
  for (const t of TABLES) {
    const { data, error } = await anon.from(t).select('*').limit(1);
    assert.ok(error || (data && data.length === 0), `anon legge ${t}`);
  }
  assert.ok((await anon.from('clients').insert({ name: 'Hack' })).error);
  assert.ok((await anon.from('calendar_events').insert({ title: 'Hack', starts_at: new Date().toISOString() })).error);
  assert.ok((await anon.rpc('invoice_stats')).error);
  assert.ok((await anon.rpc('return_stats')).error);
});

test('utente autenticato non admin: non vede e non scrive nulla', async () => {
  const c = await newClient();
  for (const t of TABLES) {
    const { data } = await outsider.from(t).select('*').limit(5);
    assert.equal(data?.length || 0, 0, `utente non admin legge ${t}`);
  }
  assert.ok((await outsider.from('clients').insert({ name: 'Hack' })).error);
  assert.ok((await outsider.from('invoices').insert({ client_id: c.id, lines: [] })).error);
  assert.ok((await outsider.from('returns').insert({ client_id: c.id, items: [{ description: 'x', quantity: 1 }] })).error);
  const upd = await outsider.from('clients').update({ name: 'Hack' }).eq('id', c.id).select();
  assert.equal(upd.data?.length || 0, 0);
  const st = await outsider.rpc('invoice_stats');
  assert.equal(st.data?.open_count ?? 0, 0, 'le statistiche di un non admin sono vuote');
});

/* ---------------- clienti ---------------- */
test('clienti: lo staff crea e modifica, solo il titolare elimina', async () => {
  const c = await newClient(staff, { email: '  Mario@Esempio.CH ' });
  assert.equal(c.email, 'mario@esempio.ch', 'email normalizzata');
  assert.equal(c.created_by, staffId);
  const forged = await staff.from('clients').update({ notes: 'ok', created_by: null }).eq('id', c.id).select().single();
  assert.ifError(forged.error);
  assert.equal(forged.data.created_by, staffId, 'autore non falsificabile');
  const del = await staff.from('clients').delete().eq('id', c.id).select();
  assert.equal(del.data?.length || 0, 0, 'lo staff non elimina clienti');
  const del2 = await owner.from('clients').delete().eq('id', c.id).select();
  assert.equal(del2.data?.length, 1);
  assert.ok((await owner.from('clients').insert({ name: '   ' })).error, 'nome vuoto rifiutato');
});

/* ---------------- fatture ---------------- */
test('fatture: una fattura scaduta compare come «scaduta»', async (t) => {
  // dev'essere la prima emessa dell'anno con data passata: se ci sono
  // già fatture recenti (dati di prova manuali) il test si salta
  const issue = addDays(today(), -20);
  if (issue.slice(0, 4) !== today().slice(0, 4)) return t.skip('a inizio anno non c\'è spazio per una data passata');
  const { data: last } = await service.from('invoices').select('issue_date').eq('year', Number(issue.slice(0, 4))).order('issue_date', { ascending: false }).limit(1);
  if (last?.length && last[0].issue_date > issue) return t.skip('ci sono già fatture emesse dopo la data di prova');
  const c = await newClient();
  const inv = await newInvoice(c.id, { status: 'emessa', issue_date: issue, due_date: addDays(issue, 10) });
  const ov = (await owner.from('invoice_overview').select('display_status, balance').eq('id', inv.id).single()).data;
  assert.equal(ov.display_status, 'scaduta');
  assert.equal(Number(ov.balance), 200);
  const st = (await owner.rpc('invoice_stats')).data;
  assert.ok(st.overdue_count >= 1);
});

test('fatture: bozza senza numero, totali per aliquota, emissione con numero progressivo', async () => {
  const c = await newClient();
  const draft = await newInvoice(c.id, {
    lines: [
      { description: 'Cerchio', quantity: 2, unit_price: 100, vat_rate: 8.1 },
      { description: 'Montaggio', quantity: 1, unit_price: 50.5, vat_rate: 0 }
    ]
  });
  assert.equal(draft.number, null);
  assert.equal(Number(draft.net_amount), 250.5);
  assert.equal(Number(draft.vat_amount), 16.2);
  assert.equal(Number(draft.total_amount), 266.7);
  assert.equal(draft.customer.name, c.name, 'dati del cliente copiati');

  const year = today().slice(0, 4);
  const { data: prev } = await service.from('invoices').select('seq').eq('year', Number(year)).order('seq', { ascending: false }).limit(1);
  const em = await owner.from('invoices').update({ status: 'emessa', issue_date: today() }).eq('id', draft.id).select().single();
  assert.ifError(em.error);
  const seq = (prev?.[0]?.seq || 0) + 1;
  assert.match(em.data.number, new RegExp(`${year}-${String(seq).padStart(3, '0')}$`));
  assert.equal(em.data.seq, seq);

  // dopo l'emissione: niente cambi a numero/cliente, niente eliminazione, niente ritorno in bozza
  assert.ok((await owner.from('invoices').update({ number: 'FALSO-1' }).eq('id', draft.id)).error);
  assert.ok((await owner.from('invoices').update({ status: 'bozza' }).eq('id', draft.id)).error);
  assert.ok((await owner.from('invoices').delete().eq('id', draft.id)).error, 'una fattura emessa non si elimina');
  // la scadenza e le righe si correggono ancora
  const fix = await owner.from('invoices').update({ due_date: addDays(today(), 30) }).eq('id', draft.id).select('due_date').single();
  assert.ifError(fix.error);
});

test('fatture: la bozza si elimina, data futura e totale zero non si emettono', async () => {
  const c = await newClient();
  const d = await newInvoice(c.id);
  const del = await owner.from('invoices').delete().eq('id', d.id).select();
  assert.equal(del.data?.length, 1);
  created.invoices = created.invoices.filter((x) => x !== d.id);
  const z = await newInvoice(c.id, { lines: [{ description: 'Omaggio', quantity: 1, unit_price: 0, vat_rate: 0 }] });
  assert.ok((await owner.from('invoices').update({ status: 'emessa' }).eq('id', z.id)).error, 'totale zero');
  assert.ok((await owner.from('invoices').update({ status: 'emessa', issue_date: addDays(today(), 3) }).eq('id', z.id)).error, 'data futura');
});

test('fatture: il cliente con fatture non si elimina', async () => {
  const c = await newClient();
  await newInvoice(c.id);
  const del = await owner.from('clients').delete().eq('id', c.id);
  assert.ok(del.error);
});

/* ---------------- pagamenti ---------------- */
test('pagamenti: parziale, oltre il saldo, saldo completo → pagata; solo il titolare elimina', async () => {
  const c = await newClient();
  const inv = await newInvoice(c.id, { status: 'emessa' });
  assert.ok((await staff.from('payments').insert({ invoice_id: (await newInvoice(c.id)).id, amount: 10 })).error, 'niente pagamenti sulle bozze');

  const p1 = await staff.from('payments').insert({ invoice_id: inv.id, amount: 120, method: 'twint' }).select().single();
  assert.ifError(p1.error);
  let ov = (await owner.from('invoice_overview').select('status, paid_amount, balance').eq('id', inv.id).single()).data;
  assert.equal(ov.status, 'emessa');
  assert.equal(Number(ov.balance), 80);

  const over = await staff.from('payments').insert({ invoice_id: inv.id, amount: 80.01 });
  assert.ok(over.error, 'oltre il saldo');
  assert.match(over.error.message, /saldo/);

  assert.ifError((await staff.from('payments').insert({ invoice_id: inv.id, amount: 80 })).error);
  ov = (await owner.from('invoice_overview').select('status, balance, paid_at').eq('id', inv.id).single()).data;
  assert.equal(ov.status, 'pagata');
  assert.equal(Number(ov.balance), 0);
  assert.ok(ov.paid_at);

  assert.ok((await owner.from('invoices').update({ lines: [{ description: 'x', quantity: 1, unit_price: 1, vat_rate: 0 }] }).eq('id', inv.id)).error, 'righe bloccate se pagata');
  assert.ok((await owner.from('invoices').update({ status: 'annullata' }).eq('id', inv.id)).error, 'non si annulla con pagamenti');

  const sdel = await staff.from('payments').delete().eq('id', p1.data.id).select();
  assert.equal(sdel.data?.length || 0, 0, 'lo staff non elimina pagamenti');
  const odel = await owner.from('payments').delete().eq('id', p1.data.id).select();
  assert.equal(odel.data?.length, 1);
  ov = (await owner.from('invoice_overview').select('status, balance').eq('id', inv.id).single()).data;
  assert.equal(ov.status, 'emessa', 'torna da incassare');
  assert.equal(Number(ov.balance), 120);
});

test('fatture: annullata senza pagamenti, poi non si modifica', async () => {
  const c = await newClient();
  const inv = await newInvoice(c.id, { status: 'emessa' });
  const an = await owner.from('invoices').update({ status: 'annullata' }).eq('id', inv.id).select('status, cancelled_at, number').single();
  assert.ifError(an.error);
  assert.ok(an.data.cancelled_at);
  assert.ok(an.data.number, 'il numero resta');
  assert.ok((await owner.from('invoices').update({ notes: 'modifica' }).eq('id', inv.id)).error);
});

/* ---------------- dati di fatturazione ---------------- */
test('dati di fatturazione: tutti gli admin leggono, solo il titolare cambia', async () => {
  const r = await staff.from('invoice_settings').select('data').single();
  assert.ifError(r.error);
  const s = await staff.from('invoice_settings').update({ data: { ragione_sociale: 'Hack' } }).eq('id', true).select();
  assert.equal(s.data?.length || 0, 0, 'lo staff non cambia i dati di fatturazione');
  const o = await owner.from('invoice_settings').update({ data: { ...settingsBefore, prefisso: 'T-' } }).eq('id', true).select('data').single();
  assert.ifError(o.error);
  assert.equal(o.data.data.prefisso, 'T-');
  await owner.from('invoice_settings').update({ data: settingsBefore }).eq('id', true);
});

/* ---------------- calendario ---------------- */
test('calendario: lo staff crea, modifica ed elimina; fine prima dell\'inizio rifiutata', async () => {
  const start = new Date(Date.now() + 86400000).toISOString();
  const ev = await staff.from('calendar_events').insert({ title: `Consegna ${RUN}`, kind: 'promemoria', starts_at: start }).select().single();
  assert.ifError(ev.error);
  created.events.push(ev.data.id);
  const up = await owner.from('calendar_events').update({ done: true }).eq('id', ev.data.id).select('done').single();
  assert.equal(up.data.done, true);
  assert.ok((await staff.from('calendar_events').insert({ title: 'x', starts_at: start, ends_at: new Date(Date.now()).toISOString() })).error);
  const { data } = await outsider.from('calendar_events').select('id').eq('id', ev.data.id);
  assert.equal(data?.length || 0, 0);
  const del = await staff.from('calendar_events').delete().eq('id', ev.data.id).select();
  assert.equal(del.data?.length, 1);
});

/* ---------------- resi e garanzie ---------------- */
test('resi: numero RMA, prodotti obbligatori, fattura dello stesso cliente', async () => {
  const c = await newClient();
  const other = await newClient();
  const invOther = await newInvoice(other.id, { status: 'emessa' });
  assert.ok((await staff.from('returns').insert({ client_id: c.id, items: [] })).error, 'senza prodotti');
  assert.ok((await staff.from('returns').insert({ client_id: c.id, items: [{ description: 'x', quantity: 1.5 }] })).error, 'quantità non intera');
  assert.ok((await staff.from('returns').insert({ client_id: c.id, invoice_id: invOther.id, items: [{ description: 'x', quantity: 1 }] })).error, 'fattura di un altro cliente');
  assert.ok((await staff.from('returns').insert({ client_id: c.id, opened_on: addDays(today(), 2), items: [{ description: 'x', quantity: 1 }] })).error, 'data futura');

  const r = await staff.from('returns').insert({
    client_id: c.id, kind: 'garanzia', reason: 'difettoso', number: 'FALSO', warranty_months: 24, purchase_date: addDays(today(), -100),
    items: [{ description: '  Cerchio 19  ', code: 'BBS-19', quantity: '2', defect: 'Crepa' }]
  }).select().single();
  assert.ifError(r.error);
  created.returns.push(r.data.id);
  assert.match(r.data.number, new RegExp(`^RMA-${today().slice(0, 4)}-\\d{4}$`));
  assert.deepEqual(r.data.items, [{ description: 'Cerchio 19', code: 'BBS-19', quantity: 2, defect: 'Crepa' }]);
  const ov = (await owner.from('return_overview').select('warranty_status, items_count, client_name').eq('id', r.data.id).single()).data;
  assert.equal(ov.warranty_status, 'in');
  assert.equal(ov.items_count, 2);
  const items = (await owner.from('return_item_overview').select('code, quantity').eq('return_id', r.data.id)).data;
  assert.deepEqual(items, [{ code: 'BBS-19', quantity: 2 }]);
  assert.ok((await owner.from('returns').update({ number: 'RMA-0000-0001' }).eq('id', r.data.id).select('number').single()).data.number.startsWith('RMA-' + today().slice(0, 4)), 'numero immutabile');
});

test('resi: stati, rimborso limitato all\'incassato, storico e cancellazione', async () => {
  const c = await newClient();
  const inv = await newInvoice(c.id, { status: 'emessa' });
  assert.ifError((await owner.from('payments').insert({ invoice_id: inv.id, amount: 150 })).error);
  const r = await staff.from('returns').insert({ client_id: c.id, invoice_id: inv.id, reason: 'danneggiato_trasporto', items: [{ description: 'Cerchio prova', quantity: 1 }] }).select().single();
  assert.ifError(r.error);
  created.returns.push(r.data.id);
  assert.equal(r.data.purchase_date, inv.issue_date || (await service.from('invoices').select('issue_date').eq('id', inv.id).single()).data.issue_date, 'data d\'acquisto dalla fattura');

  const id = r.data.id;
  assert.ok((await staff.from('returns').update({ status: 'approvata' }).eq('id', id)).error, 'approvare senza esito');
  assert.ok((await staff.from('returns').update({ status: 'rifiutata' }).eq('id', id)).error, 'rifiutare senza motivo');
  assert.ok((await staff.from('returns').update({ shipped_on: today() }).eq('id', id)).error, 'spedizione senza sostituzione');
  const tooMuch = await staff.from('returns').update({ resolution: 'rimborso', refund_amount: 150.01 }).eq('id', id);
  assert.ok(tooMuch.error, 'rimborso oltre l\'incassato');
  assert.match(tooMuch.error.message, /150\.00/);

  assert.ifError((await staff.from('returns').update({ status: 'approvata', resolution: 'rimborso', refund_amount: 100 }).eq('id', id)).error);
  assert.ok((await staff.from('returns').update({ status: 'chiusa' }).eq('id', id)).error, 'chiudere senza rimborso pagato');
  const done = await staff.from('returns').update({ refunded_on: today(), status: 'chiusa' }).eq('id', id).select().single();
  assert.ifError(done.error);
  assert.equal(done.data.refund_currency, 'CHF');
  assert.equal(done.data.refund_method, 'bonifico');
  assert.ok(done.data.closed_at);

  // un'altra pratica sulla stessa fattura: restano 50
  const r2 = await staff.from('returns').insert({ client_id: c.id, invoice_id: inv.id, resolution: 'rimborso', refund_amount: 50.01, items: [{ description: 'x', quantity: 1 }] });
  assert.ok(r2.error, 'somma dei rimborsi oltre l\'incassato');

  const ev = (await owner.from('return_events').select('kind, text, actor').eq('return_id', id).order('at')).data;
  assert.deepEqual(ev.map((e) => e.kind), ['creata', 'esito', 'stato', 'rimborso', 'stato']);
  assert.ok(ev.every((e) => e.actor === staffId), 'autore dei passaggi');

  // note: lo staff aggiunge note, non passaggi finti; lo storico non si modifica
  const n = await staff.from('return_events').insert({ return_id: id, kind: 'nota', text: 'Cliente richiamato', actor: null }).select().single();
  assert.ifError(n.error);
  assert.equal(n.data.actor, staffId);
  assert.ok((await staff.from('return_events').insert({ return_id: id, kind: 'rimborso', text: 'Rimborso finto' })).error);
  const edit = await owner.from('return_events').update({ text: 'cambiato' }).eq('id', n.data.id).select();
  assert.equal(edit.data?.length || 0, 0, 'lo storico non si modifica');

  // eliminazione: lo staff mai, il titolare non se il rimborso è pagato
  assert.equal((await staff.from('returns').delete().eq('id', id).select()).data?.length || 0, 0);
  assert.ok((await owner.from('returns').delete().eq('id', id)).error, 'rimborso pagato: non si elimina');

  const st = (await owner.rpc('return_stats')).data;
  assert.ok(Number(st.refunded_year.CHF) >= 100);
});

test('resi: sostituzione chiusa con la spedizione; il titolare elimina una pratica senza rimborso', async () => {
  const c = await newClient();
  const r = await staff.from('returns').insert({ client_id: c.id, kind: 'garanzia', items: [{ description: 'Scarico prova', quantity: 1 }] }).select().single();
  assert.ifError(r.error);
  const id = r.data.id;
  assert.ok((await staff.from('returns').update({ status: 'chiusa', resolution: 'sostituzione' }).eq('id', id)).error, 'chiudere senza spedizione');
  const ok = await staff.from('returns').update({ status: 'chiusa', resolution: 'sostituzione', shipped_on: today(), tracking: 'CH123' }).eq('id', id).select('status').single();
  assert.ifError(ok.error);
  assert.ok((await staff.from('returns').update({ refund_amount: 10 }).eq('id', id)).error, 'rimborso solo con esito rimborso');
  const del = await owner.from('returns').delete().eq('id', id).select();
  assert.equal(del.data?.length, 1);
  const { data } = await service.from('return_events').select('id').eq('return_id', id);
  assert.equal(data.length, 0, 'lo storico se ne va con la pratica');
});

/* ---------------- fatture dalle richieste ---------------- */
test('richieste → fattura: bozza con cliente e prodotti della richiesta, collegata', async () => {
  await service.from('invoice_settings').update({ data: { ...settingsBefore, iva_predefinita: 8.1, scadenza_giorni: 10 } }).eq('id', true);
  // una misura con prezzo e un prodotto «prezzo su richiesta», pubblicati (il reparto attivo lo controlla create_request)
  const vis = (await service.from('product_variants').select('id, product_id, products!inner(status, price_visible)')
    .eq('active', true).not('price', 'is', null).eq('products.status', 'published').eq('products.price_visible', true).limit(30)).data;
  const hid = (await service.from('products').select('id').eq('status', 'published').eq('price_visible', false).limit(30)).data;
  assert.ok(vis?.length && hid?.length, 'servono prodotti pubblicati con e senza prezzo');
  let req = null;
  for (let k = 0; k < 30 && !req; k++) {
    const v = vis[k % vis.length];
    const { data, error } = await service.rpc('create_request', {
      p_customer_name: `Cliente richiesta ${RUN}`, p_email: `Richiesta-${RUN}@Simeone.test`, p_phone: '+41 79 000 00 00', p_message: 'Prova fattura',
      p_items: [{ product_id: v.product_id, variant_id: v.id, quantity: 2 }, { product_id: hid[k % hid.length].id, quantity: 1 }],
      p_source_url: null, p_ip_hash: null, p_user_agent: 'test', p_locale: 'it', p_currency: 'CHF', p_rate: 0.95
    });
    if (!error) req = data[0];
  }
  assert.ok(req, 'richiesta di prova non creata');
  created.requests.push(req.id);
  const items = (await service.from('request_items').select('*').eq('request_id', req.id)).data;
  assert.ok(items.some((i) => i.display_price != null) && items.some((i) => i.display_price == null));

  // permessi
  assert.ok((await anon.rpc('create_invoice_from_request', { p_request_id: req.id })).error, 'anon');
  assert.ok((await outsider.rpc('create_invoice_from_request', { p_request_id: req.id })).error, 'utente non admin');
  assert.ok((await staff.rpc('create_invoice_from_request', { p_request_id: crypto.randomUUID() })).error, 'richiesta inesistente');

  // lo staff crea la bozza: cliente nuovo con i dati della richiesta
  const r1 = await staff.rpc('create_invoice_from_request', { p_request_id: req.id });
  assert.ifError(r1.error);
  created.invoices.push(r1.data);
  const inv = (await staff.from('invoices').select('*').eq('id', r1.data).single()).data;
  created.clients.push(inv.client_id);
  assert.equal(inv.status, 'bozza');
  assert.equal(inv.number, null);
  assert.equal(inv.request_id, req.id);
  assert.equal(inv.currency, 'CHF');
  assert.equal(inv.issue_date, today());
  assert.equal(inv.due_date, addDays(today(), 10), 'scadenza dai dati di fatturazione');
  assert.match(inv.notes, new RegExp(req.number), 'riferimento alla richiesta nelle note');
  assert.equal(inv.customer.name, `Cliente richiesta ${RUN}`);
  assert.equal(inv.customer.email, `richiesta-${RUN}@simeone.test`);
  assert.equal(inv.customer.phone, '+41 79 000 00 00');
  const cl = (await staff.from('clients').select('notes').eq('id', inv.client_id).single()).data;
  assert.match(cl.notes, new RegExp(req.number));
  // righe: prezzo visto dal cliente con l'IVA predefinita scorporata; senza prezzo → 0
  assert.equal(inv.lines.length, items.length);
  for (const it of items) {
    const l = inv.lines.find((x) => x.description.startsWith(it.product_name) && Number(x.quantity) === it.quantity);
    assert.ok(l, `riga per ${it.product_name}`);
    assert.equal(Number(l.vat_rate), 8.1);
    if (it.sku) assert.ok(l.description.includes(it.sku), 'codice nella descrizione');
    const expected = it.display_price == null ? 0 : Number(it.display_price) / 1.081;
    assert.ok(Math.abs(Number(l.unit_price) - expected) < 0.006, `prezzo netto ${l.unit_price} ≈ ${expected}`);
  }
  // cronologia della richiesta
  const ev = (await staff.from('request_events').select('type, actor_id, data').eq('request_id', req.id).eq('type', 'invoice_created')).data;
  assert.equal(ev.length, 1);
  assert.equal(ev[0].actor_id, staffId);
  assert.equal(ev[0].data.invoice_id, r1.data);

  assert.match(inv.notes, /^Riferimento: richiesta /, 'senza lingua: nota in italiano');

  // seconda fattura dalla stessa richiesta, dal pannello in tedesco: stesso
  // cliente (nessun doppione in anagrafica), nota e codici in tedesco
  const r2 = await owner.rpc('create_invoice_from_request', { p_request_id: req.id, p_lang: 'de' });
  assert.ifError(r2.error);
  created.invoices.push(r2.data);
  const inv2 = (await owner.from('invoices').select('client_id, notes, lines').eq('id', r2.data).single()).data;
  assert.equal(inv2.client_id, inv.client_id);
  assert.match(inv2.notes, new RegExp(`^Referenz: Anfrage ${req.number} vom \\d\\d\\.\\d\\d\\.\\d{4}\\.$`));
  for (const it of items.filter((x) => x.sku)) {
    assert.ok(inv2.lines.some((l) => l.description.includes(`(Art.-Nr. ${it.sku})`)), 'codice in tedesco');
  }
  const { count } = await service.from('clients').select('id', { count: 'exact', head: true }).eq('email', `richiesta-${RUN}@simeone.test`);
  assert.equal(count, 1);

  // emessa la prima, eliminata la richiesta: le fatture restano, scollegate
  assert.ifError((await staff.from('invoices').update({ status: 'emessa' }).eq('id', r1.data).select('number').single()).error);
  const del = await owner.from('requests').delete().eq('id', req.id).select('id');
  assert.ifError(del.error);
  assert.equal(del.data.length, 1);
  created.requests = [];
  const rest = (await service.from('invoices').select('id, request_id, status').in('id', [r1.data, r2.data])).data;
  assert.equal(rest.length, 2, 'le fatture restano');
  assert.ok(rest.every((x) => x.request_id === null), 'collegamento azzerato');
  assert.equal(rest.find((x) => x.id === r1.data).status, 'emessa');
});

/* ---------------- sconti ---------------- */
test('fatture: sconto in % per riga, stessi conti nel database e nel pannello', async () => {
  const c = await newClient();
  const inv = await newInvoice(c.id, {
    lines: [
      { description: 'Cerchio', quantity: 4, unit_price: 250, vat_rate: 8.1, discount: 10 },
      { description: 'Montaggio', quantity: 1, unit_price: 80, vat_rate: 8.1 },
      { description: 'Omaggio', quantity: 1, unit_price: 50, vat_rate: 0, discount: 100 },
      { description: 'Bulloni', quantity: 3, unit_price: 33.33, vat_rate: 22, discount: 12.5 }
    ]
  });
  // 900 + 80 + 0 + round(99.99 × 0.875) = 87.49
  assert.equal(Number(inv.net_amount), 1067.49);
  assert.equal(Number(inv.vat_amount), 98.63, 'IVA sugli importi scontati: 79.38 + 19.25');
  assert.equal(Number(inv.total_amount), 1166.12);
  assert.equal(Number(inv.lines[0].discount), 10);
  assert.ok(!('discount' in inv.lines[1]), 'una riga senza sconto resta com\'era');
  const t = computeTotals(inv.lines.map(lineToDraft));
  assert.deepEqual([t.net, t.vat, t.total], [1067.49, 98.63, 1166.12], 'il pannello fa gli stessi conti');
  assert.equal(t.gross, 1229.99);
  assert.equal(t.discount, 162.5);

  for (const d of [150, -5, 'abc']) {
    const bad = await owner.from('invoices').update({ lines: [{ description: 'x', quantity: 1, unit_price: 10, vat_rate: 0, discount: d }] }).eq('id', inv.id);
    assert.ok(bad.error, `sconto ${d} rifiutato`);
  }

  // 60 righe a caso (quantità con decimali, prezzi al centesimo, una riga negativa): stessi centesimi
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const lines = Array.from({ length: 60 }, (_, i) => ({
    description: `Riga ${i}`,
    quantity: pick([1, 2, 3, 1.5, 0.333, 7]),
    unit_price: Math.round(Math.random() * 200000) / 100,
    vat_rate: pick([0, 8.1, 22, 2.6]),
    discount: pick([0, 5, 7.5, 12.5, 33.33, 50, 99.99])
  }));
  lines.push({ description: 'Sconto fisso', quantity: 1, unit_price: -10, vat_rate: 22, discount: 0 });
  const up = await owner.from('invoices').update({ lines }).eq('id', inv.id).select().single();
  assert.ifError(up.error);
  const t2 = computeTotals(lines.map((l) => lineToDraft(l)));
  assert.deepEqual([t2.net, t2.vat, t2.total], [Number(up.data.net_amount), Number(up.data.vat_amount), Number(up.data.total_amount)]);
});

test('fatture: le righe salvate prima degli sconti non cambiano (fattura pagata intatta)', async () => {
  const c = await newClient();
  const inv = await newInvoice(c.id, { status: 'emessa', issue_date: today() });
  assert.ifError((await owner.from('payments').insert({ invoice_id: inv.id, paid_on: today(), amount: 200, method: 'contanti' })).error);
  const paid = (await owner.from('invoices').select('status, lines').eq('id', inv.id).single()).data;
  assert.equal(paid.status, 'pagata');
  assert.ok(!('discount' in paid.lines[0]));
  // un aggiornamento che non tocca le righe passa (le righe ricalcolate sono identiche)
  assert.ifError((await owner.from('invoices').update({ notes: 'Grazie' }).eq('id', inv.id)).error);
});
