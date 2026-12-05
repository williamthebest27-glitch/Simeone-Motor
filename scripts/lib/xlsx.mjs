/* ============================================================
   Lettore XLSX minimo (solo Node, nessuna dipendenza esterna).
   Un .xlsx è uno zip di file XML: si leggono le stringhe condivise
   e il primo foglio, e si restituisce una matrice di valori
   (stringhe o numeri). Basta per i listini dei fornitori.
   ============================================================ */
import fs from 'node:fs';
import zlib from 'node:zlib';

/** Estrae i file di uno zip in memoria: { nome: Buffer } */
function unzip(buf) {
  // fine della directory centrale (EOCD), cercata dal fondo
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('file xlsx non valido (zip senza directory centrale)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('directory zip non valida');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const lNameLen = buf.readUInt16LE(local + 26), lExtraLen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + csize);
    files[name] = method === 8 ? zlib.inflateRawSync(data) : method === 0 ? data : null;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));

/** testo di un elemento <si> o <is>: concatena tutti i <t> */
const textOf = xml => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => decode(m[1])).join('');

const colIndex = ref => {
  const letters = ref.replace(/\d+/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** Legge il primo foglio: matrice di righe (array di valori, '' se vuoto). */
export function readXlsx(file) {
  const files = unzip(fs.readFileSync(file));
  const ss = files['xl/sharedStrings.xml'] ? files['xl/sharedStrings.xml'].toString('utf8') : '';
  const shared = [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => textOf(m[1]));

  // primo foglio secondo workbook.xml + relazioni
  const wb = files['xl/workbook.xml'].toString('utf8');
  const rels = files['xl/_rels/workbook.xml.rels'].toString('utf8');
  const firstSheet = wb.match(/<sheet\b[^>]*r:id="([^"]+)"/);
  let target = 'worksheets/sheet1.xml';
  if (firstSheet) {
    const rel = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].map(m => m[1]).find(a => a.includes(`Id="${firstSheet[1]}"`));
    const t = rel && rel.match(/Target="([^"]+)"/);
    if (t) target = t[1].replace(/^\/?xl\//, '');
  }
  const sheet = files['xl/' + target];
  if (!sheet) throw new Error(`foglio non trovato nel file: ${target}`);
  const xml = sheet.toString('utf8');

  const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1], body = cm[2] || '';
      const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
      const type = (attrs.match(/\bt="(\w+)"/) || [])[1];
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let val = '';
      if (type === 's') val = shared[Number(v)] ?? '';
      else if (type === 'inlineStr') val = textOf(body);
      else if (type === 'str') val = v != null ? decode(v) : '';
      else if (type === 'b') val = v === '1';
      else if (v != null) { const n = Number(v); val = Number.isFinite(n) ? n : decode(v); }
      const idx = ref ? colIndex(ref) : row.length;
      while (row.length < idx) row.push('');
      row[idx] = val;
    }
    rows.push(row);
  }
  return rows;
}

/** Righe come oggetti, con l'intestazione alla riga headerRow (0 = prima). */
export function readXlsxObjects(file, headerRow = 0) {
  const rows = readXlsx(file);
  const head = (rows[headerRow] || []).map(h => String(h ?? '').trim());
  return rows.slice(headerRow + 1)
    .filter(r => r.some(c => c !== '' && c != null))
    .map(r => Object.fromEntries(head.map((h, i) => [h || `col${i}`, typeof r[i] === 'string' ? r[i].trim() : (r[i] ?? '')])));
}
