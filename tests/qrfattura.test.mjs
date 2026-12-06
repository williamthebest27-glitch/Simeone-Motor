/* ============================================================
   Test della QR-fattura svizzera (admin/src/lib/qrfattura.ts).
   Non toccano database né rete: controllano riferimenti, IBAN e
   contenuto del codice con gli esempi delle specifiche svizzere.
   ============================================================ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import {
  buildQrBill, countryCode, creditorReference, isQrIban, isSwissCustomer, mod10Recursive, qrBillPossible,
  qrModulesPath, qrReference, splitStreet, swissIbanValid
} from '../admin/src/lib/qrfattura.ts';

const ISSUER = {
  ragione_sociale: 'Imperial Performance', indirizzo: 'Via Cannata 53', cap: '88069', citta: 'Stalettì', paese: 'Italia',
  iban: 'IT60 X054 2811 1010 0000 0123 456', iban_qr: 'CH93 0076 2011 6238 5295 7'
};
const SWISS = { name: 'Garage Muster AG', address: 'Bahnhofstrasse 12', postal_code: '8001', city: 'Zürich', country: 'Svizzera' };

test('IBAN: solo svizzeri o del Liechtenstein con le cifre giuste; QR-IBAN riconosciuto', () => {
  assert.equal(swissIbanValid('CH93 0076 2011 6238 5295 7'), true);
  assert.equal(swissIbanValid('CH93 0076 2011 6238 5295 8'), false, 'cifra sbagliata');
  assert.equal(swissIbanValid('IT60X0542811101000000123456'), false, 'IBAN italiano');
  assert.equal(swissIbanValid('CH44 3199 9123 0008 8901 2'), true);
  assert.equal(isQrIban('CH44 3199 9123 0008 8901 2'), true);
  assert.equal(isQrIban('CH93 0076 2011 6238 5295 7'), false);
});

test('riferimenti: ISO 11649 (RF) e riferimento QR con modulo 10 ricorsivo', () => {
  assert.equal(creditorReference('539007547034'), 'RF18539007547034', 'esempio della norma ISO 11649');
  assert.equal(mod10Recursive('21000000000313947143000901'), 7, 'esempio delle polizze svizzere');
  const base = '2026001'.padStart(26, '0');
  assert.equal(qrReference('2026-001'), base + mod10Recursive(base));
  assert.match(qrReference('IP-2026-014'), /^\d{27}$/);
  assert.match(creditorReference('IP-2026-014'), /^RF\d{2}IP2026014$/);
});

test('paese: solo i clienti in Svizzera hanno la QR-fattura', () => {
  for (const p of ['Svizzera', 'Schweiz', 'Suisse', 'Switzerland', 'CH', ' svizzera ']) assert.equal(countryCode(p), 'CH', p);
  assert.equal(countryCode('Italia'), 'IT');
  assert.equal(isSwissCustomer(SWISS), true);
  assert.equal(isSwissCustomer({ ...SWISS, country: 'Italia' }), false);
  assert.equal(isSwissCustomer({ ...SWISS, country: 'Germania' }), false);
  assert.equal(isSwissCustomer({ ...SWISS, country: '' }), false);
});

test('dati di fatturazione: serve un IBAN svizzero, dedicato o principale', () => {
  assert.equal(qrBillPossible({ ...ISSUER, iban_qr: '' }).ok, false, 'solo IBAN italiano');
  assert.equal(qrBillPossible(ISSUER).ok, true);
  assert.equal(qrBillPossible({ ...ISSUER, iban_qr: '', iban: 'CH93 0076 2011 6238 5295 7' }).ok, true, 'IBAN principale svizzero');
  assert.equal(qrBillPossible({ ...ISSUER, cap: '' }).ok, false, 'indirizzo incompleto');
});

test('via e civico separati (indirizzo strutturato)', () => {
  assert.deepEqual(splitStreet('Via Cannata 53'), { street: 'Via Cannata', number: '53' });
  assert.deepEqual(splitStreet('Bahnhofstrasse 12a'), { street: 'Bahnhofstrasse', number: '12a' });
  assert.deepEqual(splitStreet('Casella postale'), { street: 'Casella postale', number: '' });
});

test('contenuto del codice: 31 righe nell\'ordine dello standard', () => {
  const r = buildQrBill({ number: '2026-014', amount: 1800, currency: 'CHF', issuer: ISSUER, customer: SWISS });
  assert.equal(r.ok, true);
  const lines = r.qr.payload.split('\n');
  assert.equal(lines.length, 31);
  assert.deepEqual(lines.slice(0, 4), ['SPC', '0200', '1', 'CH9300762011623852957']);
  assert.deepEqual(lines.slice(4, 11), ['S', 'Imperial Performance', 'Via Cannata', '53', '88069', 'Stalettì', 'IT']);
  assert.deepEqual(lines.slice(11, 18), ['', '', '', '', '', '', '']);
  assert.deepEqual(lines.slice(18, 20), ['1800.00', 'CHF']);
  assert.deepEqual(lines.slice(20, 27), ['S', 'Garage Muster AG', 'Bahnhofstrasse', '12', '8001', 'Zürich', 'CH']);
  assert.equal(lines[27], 'SCOR');
  assert.equal(lines[28], creditorReference('2026-014'));
  assert.equal(lines[29], 'Fattura 2026-014');
  assert.equal(lines[30], 'EPD');

  const q = buildQrBill({ number: '2026-014', amount: 72.5, currency: 'EUR', issuer: { ...ISSUER, iban_qr: 'CH4431999123000889012' }, customer: { ...SWISS, postal_code: '' } });
  assert.equal(q.qr.refType, 'QRR');
  assert.match(q.qr.payload.split('\n')[28], /^\d{27}$/);
  assert.equal(q.qr.amount, '72.50');
  assert.equal(q.qr.debtor, null, 'senza CAP il riquadro di chi paga resta da compilare');
  assert.equal(buildQrBill({ number: '2026-1', amount: 0, currency: 'CHF', issuer: ISSUER, customer: SWISS }).ok, false, 'importo zero');
});

test('disegno: il tracciato SVG riproduce esattamente i moduli del codice', () => {
  const r = buildQrBill({ number: '2026-014', amount: 1800, currency: 'CHF', issuer: ISSUER, customer: SWISS });
  const { d, size } = qrModulesPath(r.qr.payload);
  const m = QRCode.create(r.qr.payload, { errorCorrectionLevel: 'M' }).modules;
  assert.equal(size, m.size);
  const grid = Array.from({ length: size }, () => new Array(size).fill(false));
  for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let i = 0; i < Number(w); i++) grid[Number(y)][Number(x) + i] = true;
  }
  for (let r2 = 0; r2 < size; r2++) for (let c = 0; c < size; c++) assert.equal(grid[r2][c], !!m.get(r2, c), `modulo ${r2},${c}`);
  // 46 mm divisi per i moduli: ogni modulo resta sopra il minimo di 0.4 mm
  assert.ok(46 / size >= 0.4, `modulo di ${(46 / size).toFixed(2)} mm`);
});
