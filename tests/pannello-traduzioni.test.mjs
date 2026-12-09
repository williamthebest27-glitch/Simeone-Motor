// Pannello in tedesco: ogni testo passato a t(), tp(), tx(), L() o labels()
// deve avere la sua traduzione nel dizionario (admin/src/i18n/de), con gli
// stessi segnaposto {…}; il tedesco è quello svizzero (niente «ß»).
// Non serve il database: legge solo i file del pannello.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = path.resolve('admin/src');
const DIZ = path.join(SRC, 'i18n/de');

/** Tutti i file .ts / .tsx del pannello, tranne il dizionario. */
function sorgenti(dir = SRC) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return p === DIZ ? [] : sorgenti(p);
    return /\.(ts|tsx)$/.test(d.name) && !d.name.endsWith('.d.ts') ? [p] : [];
  });
}

const STR = String.raw`'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|\x60((?:[^\x60\\$]|\\.|\$(?!\{))*)\x60`;
const testo = (m, i = 1) => {
  const raw = m[i] ?? m[i + 1] ?? m[i + 2] ?? '';
  return raw.replace(/\\(['"\x60\\])/g, '$1').replace(/\\n/g, '\n').replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
};

/** I testi da tradurre in un file, con la riga. */
function testiDi(file) {
  // i commenti /* … */ non contano (restano le righe, per i numeri di riga)
  const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const riga = (i) => src.slice(0, i).split('\n').length;
  /** @type {{ s: string, riga: number }[]} */
  const out = [];
  // t('…'), tx('…'), L('…')  (non: .t(, xt(, ecc.)
  for (const m of src.matchAll(new RegExp(String.raw`(?<![\w.$])(?:t|tx|L)\(\s*(?:${STR})`, 'g'))) out.push({ s: testo(m), riga: riga(m.index) });
  // tp(n, '…', '…')
  for (const m of src.matchAll(new RegExp(String.raw`(?<![\w.$])tp\((?:[^,()]|\([^()]*\))+,\s*(?:${STR})\s*,\s*(?:${STR})`, 'g'))) {
    out.push({ s: testo(m, 1), riga: riga(m.index) }, { s: testo(m, 4), riga: riga(m.index) });
  }
  // labels({ chiave: '…', … })
  for (const m of src.matchAll(/(?<![\w.$])labels(?:<[^>]*>)?\(\{([\s\S]*?)\}\)/g)) {
    for (const v of m[1].matchAll(new RegExp(String.raw`:\s*(?:${STR})`, 'g'))) out.push({ s: testo(v), riga: riga(m.index) });
  }
  return out;
}

const segnaposto = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const tag = (s) => [...s.matchAll(/<\/?(b|strong|em|br)\b/g)].map((m) => m[0]).sort().join(',');

async function dizionario() {
  /** @type {Map<string, { de: string, file: string }[]>} */
  const voci = new Map();
  for (const f of fs.readdirSync(DIZ).filter((f) => f.endsWith('.ts') && f !== 'index.ts')) {
    const mod = await import(pathToFileURL(path.join(DIZ, f)).href);
    const obj = Object.values(mod)[0];
    for (const [it, de] of Object.entries(obj)) {
      if (!voci.has(it)) voci.set(it, []);
      voci.get(it).push({ de, file: f });
    }
  }
  return voci;
}

test('pannello: ogni testo ha la traduzione tedesca, con gli stessi segnaposto', async () => {
  const voci = await dizionario();
  const mancanti = [];
  const usati = new Set();
  for (const file of sorgenti()) {
    for (const { s, riga } of testiDi(file)) {
      if (!s.trim()) continue;
      usati.add(s);
      if (!voci.has(s)) mancanti.push(`${path.relative(SRC, file)}:${riga}  ${JSON.stringify(s)}`);
    }
  }
  assert.ok(usati.size > 0, 'nessun testo trovato: il controllo non funziona');
  assert.deepEqual([...new Set(mancanti)], [], `testi senza traduzione tedesca (${mancanti.length})`);
});

test('dizionario tedesco: segnaposto e grassetti uguali, tedesco svizzero, nessuna doppia versione', async () => {
  const voci = await dizionario();
  const errori = [];
  for (const [it, lista] of voci) {
    const versioni = new Set(lista.map((x) => x.de));
    if (versioni.size > 1) errori.push(`due traduzioni diverse per ${JSON.stringify(it)}: ${lista.map((x) => `${x.file} → ${JSON.stringify(x.de)}`).join(' | ')}`);
    for (const { de, file } of lista) {
      if (typeof de !== 'string' || !de.trim()) errori.push(`${file}: traduzione vuota per ${JSON.stringify(it)}`);
      else {
        if (segnaposto(it) !== segnaposto(de)) errori.push(`${file}: segnaposto diversi in ${JSON.stringify(it)} → ${JSON.stringify(de)}`);
        if (tag(it) !== tag(de)) errori.push(`${file}: grassetti diversi in ${JSON.stringify(it)} → ${JSON.stringify(de)}`);
        if (de.includes('ß')) errori.push(`${file}: «ß» (in Svizzera si scrive «ss») in ${JSON.stringify(de)}`);
      }
    }
  }
  assert.deepEqual(errori, []);
});
