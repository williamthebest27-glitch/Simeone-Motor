/* ============================================================
   LISTINI AEROTECHNIK — tabelle e lettura dei dati grezzi.
   Usato da scripts/import-listini.mjs (tipo "aerotechnik").

   File del fornitore (cartella "cataloghi Simeone/Aerotechnik"):
     felgen_stammdaten.csv     cerchi (Barracuda, Corspeed, Sigma, Team82, WORK)
     felgenanwendungen.csv     compatibilità cerchi ↔ veicoli (≈ 350 000 righe)
     remus_pw_stammdaten.csv   scarichi Remus per auto (nomi in inglese)
     remus_moto_stammdaten.csv scarichi Remus per moto (nomi in tedesco)
     bestand_aero.csv          giacenze di magazzino
   Qui solo funzioni pure (nessun accesso al database).
   ============================================================ */
import fs from 'node:fs';

export const L4 = ['it', 'de', 'fr', 'en'];
export const per4 = f => Object.fromEntries(L4.map(l => [l, f(l)]));
export const stesso = s => per4(() => s);
const bis = s => String(s ?? '').trim();

/* ---------- CSV ---------- */
/** Righe di un CSV come array (le colonne con lo stesso nome restano distinte;
 *  campi tra virgolette anche su più righe). Generatore: non tiene tutto in memoria. */
export function* csvRighe(text, sep = ';') {
  const SEP = sep.charCodeAt(0);
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = text.length;
  while (i < n) {
    const row = [];
    for (;;) {
      let val;
      if (text[i] === '"') {
        let j = i + 1, s = '';
        for (;;) {
          const k = text.indexOf('"', j);
          if (k < 0) { s += text.slice(j); j = n; break; }
          s += text.slice(j, k);
          if (text[k + 1] === '"') { s += '"'; j = k + 2; } else { j = k + 1; break; }
        }
        i = j;
        // testo dopo la virgoletta di chiusura (raro, CSV non pulito): resta nel campo
        let j2 = i;
        while (j2 < n) { const c = text.charCodeAt(j2); if (c === SEP || c === 10 || c === 13) break; j2++; }
        val = s + text.slice(i, j2); i = j2;
      } else {
        let j = i;
        while (j < n) { const c = text.charCodeAt(j); if (c === SEP || c === 10 || c === 13) break; j++; }
        val = text.slice(i, j); i = j;
      }
      row.push(val);
      if (i >= n) break;
      if (text.charCodeAt(i) === SEP) { i++; continue; }
      if (text[i] === '\r' && text[i + 1] === '\n') i += 2; else i++;
      break;
    }
    if (row.some(c => c.trim() !== '')) yield row;
  }
}
/** { head, rows } di un CSV piccolo */
export function leggiCsv(file, sep = ';') {
  const it = csvRighe(fs.readFileSync(file, 'utf8'), sep);
  const head = it.next().value.map(h => h.trim());
  return { head, rows: [...it] };
}
/** testo pulito: spazi invisibili, entità HTML, spazi doppi */
export function pulito(s) {
  return decodeHtml(String(s ?? '')).replace(/[​-‍﻿⁠­]/g, '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim();
}
export function decodeHtml(s) {
  let out = String(s ?? '');
  for (let k = 0; k < 2; k++) {   // alcune descrizioni sono codificate due volte
    out = out.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : m; }
      return ENT[e.toLowerCase()] ?? m;
    });
  }
  return out;
}
const ENT = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü',
  szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', ndash: '–', mdash: '—', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  sbquo: '‚', deg: '°', reg: '®', trade: '™', copy: '©', bull: '•', hellip: '…', times: '×', oslash: 'ø', euro: '€', shy: '', laquo: '«', raquo: '»',
  sup2: '²', sup3: '³', frac12: '½', plusmn: '±', middot: '·', acute: '´', iuml: 'ï', euml: 'ë', ccedil: 'ç', ocirc: 'ô', acirc: 'â', ecirc: 'ê'
};

/* ---------- giacenze ---------- */
/** bestand_aero.csv → Map(codice → true se disponibile in magazzino) */
export function leggiGiacenze(file) {
  const { head, rows } = leggiCsv(file);
  const iA = head.indexOf('Artikelnummer'), iB = head.indexOf('Bestand');
  const out = new Map();
  for (const r of rows) {
    const art = bis(r[iA]); if (!art) continue;
    const b = bis(r[iB]);
    const disp = b === '20+' || Number(String(b).replace(',', '.')) > 0;
    out.set(art, (out.get(art) || false) || disp);
  }
  return out;
}

/* ============================================================
   CERCHI
   ============================================================ */
/** Marca = prima parola del Design */
export const MARCHE_CERCHI = { BARRACUDA: 'Barracuda', CORSPEED: 'Corspeed', SIGMA: 'Sigma', TEAM82: 'Team82', WORK: 'WORK' };
const ACRONIMI = new Set(['SUV', 'RS', 'GT', 'GTS', 'AMG', 'JCW']);
/** "PROJECT TWO" → "Project Two"; "G-FORGED AF35" → "G-Forged AF35"; "SenZZo", "VorteX" restano */
export function modelloCerchio(s) {
  return bis(s).split(/\s+/).map(t => {
    if (/\d/.test(t) || ACRONIMI.has(t)) return t;
    if (/^[A-Z][A-Z-]+$/.test(t)) return t.toLowerCase().replace(/(^|-)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    return t;
  }).join(' ');
}
/** colore del listino → chiave normalizzata ("Higloss-Black" e "HIGLOSSBLACK" → "GLOSS BLACK") */
export function chiaveColore(s) {
  return bis(s).toUpperCase().replace(/[-/]/g, ' ').replace(/\s+/g, ' ')
    .replace(/\bHIGLOSS ?/g, 'GLOSS ').replace(/\bGLOSSY\b/g, 'GLOSS')
    .replace(/\bMATT(?=BLACK|GUNMETAL|BRONZE)/g, 'MATT ').replace(/\bSATIN(?=BLACK)/g, 'SATIN ').replace(/\bHYPER(?=SILVER|BLACK)/g, 'HYPER ')
    .replace(/\bRACING(?=WHITE)/g, 'RACING ').replace(/\bGUN METAL\b/g, 'GUNMETAL').replace(/\bCHROM\b/g, 'CHROME').replace(/\bPOLISH\b/g, 'POLISHED')
    .replace(/\s+/g, ' ').trim();
}
/** colori Aerotechnik non presenti nella tabella comune: [it, de, fr, en, colore di base] */
export const COLORI_AERO = {
  'SILVER BRUSHED SURFACE': ['Argento, superficie spazzolata', 'Silber, Oberfläche gebürstet', 'Argent, surface brossée', 'Silver, brushed surface', 'Argento'],
  'MATT BLACK GEFRÄST': ['Nero opaco, diamantato', 'Schwarz matt, gefräst', 'Noir mat, diamanté', 'Matt black, machined', 'Nero'],
  // PureSports (Barracuda): base nero opaco con anello colorato intercambiabile (Color Trim)
  'PURESPORTS': ['Nero opaco PureSports', 'Schwarz matt PureSports', 'Noir mat PureSports', 'Matt black PureSports', 'Nero'],
  'MATT BLACK PURESPORTS': ['Nero opaco PureSports', 'Schwarz matt PureSports', 'Noir mat PureSports', 'Matt black PureSports', 'Nero'],
  'FULL POLISHED': ['Completamente lucidato', 'Vollpoliert', 'Entièrement poli', 'Full polished', 'Argento'],
  'POLISHED': ['Lucidato', 'Poliert', 'Poli', 'Polished', 'Argento'],
  'GLOSS BRONZE BRUSHED SURFACE': ['Bronzo lucido, superficie spazzolata', 'Bronze glänzend, Oberfläche gebürstet', 'Bronze brillant, surface brossée', 'Gloss bronze, brushed surface', 'Bronzo'],
  'GLOSS BLACK INOX LIP': ['Nero lucido, bordo inox', 'Schwarz glänzend, Felgenbett Edelstahl', 'Noir brillant, lèvre inox', 'Gloss black, stainless steel lip', 'Nero'],
  'GLOSS BLACK BRUSHED SURFACE': ['Nero lucido, superficie spazzolata', 'Schwarz glänzend, Oberfläche gebürstet', 'Noir brillant, surface brossée', 'Gloss black, brushed surface', 'Nero'],
  'GLOSS GUNMETAL POLISHED': ['Gunmetal lucido e lucidato', 'Gunmetal glänzend poliert', 'Gunmetal brillant poli', 'Gloss gunmetal polished', 'Gunmetal'],
  'RACING WHITE': ['Bianco racing', 'Racing-Weiss', 'Blanc racing', 'Racing white', 'Bianco'],
  'MATT BLACK POLISHED': ['Nero opaco e lucidato', 'Schwarz matt poliert', 'Noir mat poli', 'Matt black polished', 'Nero'],
  'SATIN BLACK ML': ['Nero satinato, bordo diamantato', 'Schwarz satiniert, Felgenhorn glanzgedreht', 'Noir satiné, lèvre diamantée', 'Satin black, machined lip', 'Nero'],
  // argento "hyper" scuro (Team82 RS118): come hyper_black_silver negli altri listini
  'HYPER BLACK SILVER': ['Hyper Black Silver', 'Hyper Black Silver', 'Hyper Black Silver', 'Hyper Black Silver', 'Argento'],
  'BLACK CHROME': ['Cromo nero', 'Schwarzchrom', 'Chrome noir', 'Black chrome', 'Nero'],
  'BLACK MACHINED RIM': ['Nero, bordo diamantato', 'Schwarz, Felgenhorn glanzgedreht', 'Noir, lèvre diamantée', 'Black, machined lip', 'Nero'],
  'BLACK MACHINED LIP': ['Nero, bordo diamantato', 'Schwarz, Felgenhorn glanzgedreht', 'Noir, lèvre diamantée', 'Black, machined lip', 'Nero'],
  'POLISHED SILVER': ['Argento lucidato', 'Silber poliert', 'Argent poli', 'Polished silver', 'Argento'],
  'SILVER POLISHED': ['Argento lucidato', 'Silber poliert', 'Argent poli', 'Polished silver', 'Argento'],
  'SILVER BRUSHED POLISHED': ['Argento, spazzolato e lucidato', 'Silber, gebürstet und poliert', 'Argent, brossé et poli', 'Silver, brushed and polished', 'Argento'],
  'MATT BLACK BRONZE': ['Nero opaco e bronzo', 'Schwarz matt und Bronze', 'Noir mat et bronze', 'Matt black and bronze', 'Nero'],
  'LIGHT GOLD': ['Oro chiaro', 'Hellgold', 'Or clair', 'Light gold', 'Oro'],
  'SATIN GUNMETAL POLISHED': ['Gunmetal satinato e lucidato', 'Gunmetal satiniert poliert', 'Gunmetal satiné poli', 'Satin gunmetal polished', 'Gunmetal'],
  'LIGHT BRONZE': ['Bronzo chiaro', 'Hellbronze', 'Bronze clair', 'Light bronze', 'Bronzo'],
  'FULL SILVER': ['Argento integrale', 'Vollsilber', 'Argent intégral', 'Full silver', 'Argento'],
  'BRUSHED': ['Spazzolato', 'Gebürstet', 'Brossé', 'Brushed', 'Argento'],
  'POLISHED CHAMPAGNE': ['Champagne lucidato', 'Champagner poliert', 'Champagne poli', 'Polished champagne', 'Oro'],
  'DARK BRONZE': ['Bronzo scuro', 'Dunkelbronze', 'Bronze foncé', 'Dark bronze', 'Bronzo'],
  'FULL BRUSHED': ['Completamente spazzolato', 'Vollgebürstet', 'Entièrement brossé', 'Full brushed', 'Argento'],
  'FLAT BLACK MACHINED LIP': ['Nero opaco, bordo diamantato', 'Schwarz matt, Felgenhorn glanzgedreht', 'Noir mat, lèvre diamantée', 'Flat black, machined lip', 'Nero'],
  'ASH TITANIUM': ['Ash Titanium', 'Ash Titanium', 'Ash Titanium', 'Ash Titanium', 'Titanio'],
  'GLIM BLACK': ['Glim Black', 'Glim Black', 'Glim Black', 'Glim Black', 'Nero'],
  'ICE WHITE': ['Bianco ghiaccio', 'Eisweiss', 'Blanc glacier', 'Ice white', 'Bianco'],
  'BLACK DIAMOND LIP CUT': ['Nero, bordo diamantato', 'Schwarz, Felgenhorn diamantgedreht', 'Noir, lèvre diamantée', 'Black, diamond cut lip', 'Nero'],
  'GLIM BLACK DIAMOND CUT RIM': ['Glim Black, bordo diamantato', 'Glim Black, Felgenhorn diamantgedreht', 'Glim Black, lèvre diamantée', 'Glim Black, diamond cut lip', 'Nero'],
  'TITANIUM DIAMOND LIP CUT': ['Titanio, bordo diamantato', 'Titan, Felgenhorn diamantgedreht', 'Titane, lèvre diamantée', 'Titanium, diamond cut lip', 'Titanio']
};
const FLASH = {
  COPPER: ['rame', 'Kupfer', 'cuivre', 'copper'], GREEN: ['verde', 'Grün', 'vert', 'green'], ORANGE: ['arancione', 'Orange', 'orange', 'orange'],
  RED: ['rosso', 'Rot', 'rouge', 'red'], YELLOWGOLD: ['oro giallo', 'Gelbgold', 'or jaune', 'yellow gold']
};
/** colore Aerotechnik: { it, de, fr, en, colore } o null (allora si usa la tabella comune) */
export function coloreAero(k) {
  const t = COLORI_AERO[k];
  if (t) return { it: t[0], de: t[1], fr: t[2], en: t[3], colore: t[4] };
  const m = k.match(/^(.+) (COPPER|GREEN|ORANGE|RED|YELLOWGOLD) FLASHCOLOR$/);
  const base = m && coloreAero(m[1]);
  if (base) {
    const f = FLASH[m[2]];
    return { it: `${base.it}, Flash Color ${f[0]}`, de: `${base.de}, Flash Color ${f[1]}`, fr: `${base.fr}, Flash Color ${f[2]}`, en: `${base.en}, ${f[3]} Flash Color`, colore: base.colore };
  }
  return null;
}
/** dati del nome articolo che distinguono le misure ("deep concave", "Monoblock", "conical drilling") */
export function extraNomeCerchio(nome) {
  const s = bis(nome);
  return {
    profilo: /deep\s*concave/i.test(s) ? 'Deep Concave' : null,
    extra: /monoblock/i.test(s) ? stesso('Monoblock')
      : /conical\s*drilling/i.test(s) ? { it: 'sede conica', de: 'Kegelbund', fr: 'portée conique', en: 'conical seat' } : null,
    forgiato: /forged/i.test(s)
  };
}
/** TYP del listino ("WP292 ww.  F1641ww. TR38") → "WP292 / F1641 / TR38" */
export const tipoOmologazione = s => bis(s).replace(/\s*\bww\.\s*/gi, ' / ').replace(/\s+/g, ' ').replace(/^\/\s*|\s*\/$/g, '').trim();

/* ============================================================
   VEICOLI DEI CERCHI (felgenanwendungen.csv)
   ============================================================ */
const MARCHE_VEICOLI = {
  'MERCEDES': 'Mercedes-Benz', 'MERCEDES-AMG': 'Mercedes-Benz', 'MERCEDES BENZ': 'Mercedes-Benz', 'MERCEDES-BENZ': 'Mercedes-Benz',
  'VW': 'Volkswagen', 'VOLKSWAGEN': 'Volkswagen', 'SSANGYONG': 'SsangYong', 'DS': 'DS', 'MG': 'MG', 'BYD': 'BYD', 'NIO': 'NIO',
  'JAC': 'JAC', 'BAIC': 'BAIC', 'BMW': 'BMW', 'GMC': 'GMC', 'KTM': 'KTM', 'CUPRA': 'Cupra', 'MINI': 'Mini', 'CITROËN': 'Citroen',
  'ROLLS ROYCE': 'Rolls-Royce', 'ROLLS-ROYCE': 'Rolls-Royce', 'MCLAREN': 'McLaren', 'LYNK & CO': 'Lynk & Co'
};
export function marcaVeicolo(s) {
  const k = bis(s).toUpperCase().replace(/\s+/g, ' ');
  if (MARCHE_VEICOLI[k]) return MARCHE_VEICOLI[k];
  return k.toLowerCase().replace(/(^|[\s-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
}
/** refusi e grafie dei modelli (Typ) */
const MODELLI_FIX = {
  'Coupée': 'Coupé', 'Scoupée': 'S-Coupé', 'Flyng Spur': 'Flying Spur', 'Flyng Spur V8': 'Flying Spur V8', 'Flyng Spur W12': 'Flying Spur W12',
  'Clubmann': 'Clubman', 'Capture': 'Captur', 'Megane': 'Mégane', 'Cee`d': "Cee'd", '3008 MHVE': '3008 MHEV', '5008 PureTec': '5008 PureTech',
  'Rafalee': 'Rafale', 'E-TRON': 'e-tron', 'IX1': 'iX1', 'T-CROSS': 'T-Cross', 'UP': 'up!', 'EOS': 'Eos', 'ID.BUZZ': 'ID. Buzz',
  'ACEMAN': 'Aceman', 'COOPER E': 'Cooper E', 'One MINIMALIST': 'One Minimalist', 'ELROQ': 'Elroq', 'SEAL': 'Seal', 'SEAL U': 'Seal U',
  'SEALION': 'Sealion', 'EXEO': 'Exeo', 'LEAF': 'Leaf', 'Bz4X': 'bZ4X', 'IEV7S': 'iEV7S', 'AMG-GT': 'AMG GT', 'GT-AMG': 'AMG GT',
  'C-MAX': 'C-Max', 'C3 Airc': 'C3 Aircross', 'e Ny1': 'e:Ny1', 'Cooper 5x112': 'Cooper'
};
export function modelloVeicolo(make, typ) {
  let m = bis(typ).replace(/\s+/g, ' ');
  m = MODELLI_FIX[m] || m;
  if (make === 'BMW') m = m.replace(/^(\d)\s?(?:er|Series)\b/i, '$1');
  return m;
}
const ANNO4 = '(?:19|20)\\d\\d';
const anno2 = s => { const y = Number(s); return y >= 40 ? 1900 + y : 2000 + y; };
/** un estremo: "2016", "04.2008", "11. 2003", "'96", "96", "('00)" → { y, m } */
function estremo(s) {
  let t = bis(s).replace(/^\(|\)$/g, '').replace(/^'|'$/g, '').trim();
  let m;
  if ((m = t.match(/^(\d{1,2})\.\s*((?:19|20)\d\d)$/))) return { y: Number(m[2]), m: Number(m[1]) };
  if ((m = t.match(/^(\d{1,2})\/((?:19|20)\d\d)$/))) return { y: Number(m[2]), m: Number(m[1]) };
  if ((m = t.match(/^((?:19|20)\d\d)$/))) return { y: Number(m[1]), m: null };
  if ((m = t.match(/^\(?'?(\d\d)'?\)?$/))) return { y: anno2(m[1]), m: null };
  return null;
}
const fmtEstremo = e => (e.m ? `${String(e.m).padStart(2, '0')}/${String(e.y).slice(2)}` : String(e.y));
/** periodo da un testo che è SOLO un periodo ("(2016-", "'96-'97", "-87", "04.2008 -", "1998 - 10. 2003"); altrimenti null */
export function soloPeriodo(h) {
  const s = bis(h).replace(/\s*-+>\s*$/, '-').replace(/^\((.*)\)$/, '$1').replace(/^\(([^)]*)$/, '$1');
  if (!s || !/\d/.test(s)) return null;
  const m = s.match(/^(.*?)\s*-\s*(.*)$/);
  if (!m) return null;
  const a = m[1] ? estremo(m[1]) : null, b = m[2] ? estremo(m[2]) : null;
  if ((m[1] && !a) || (m[2] && !b) || (!a && !b)) return null;
  return periodo(a, b);
}
function periodo(a, b) {
  let invertito = false;
  if (a && b && b.y < a.y) {
    // "(2005-2001)": nel listino 2011 scritto 2001 → corretto (+10); altrimenti l'inizio è il refuso
    // ("20018-2017" → letto 2018) e tengo solo la fine
    if (b.y % 10 === 1 && b.y + 10 >= a.y) b = { ...b, y: b.y + 10 }; else a = null;
    invertito = true;
  }
  const years = a && b ? `${fmtEstremo(a)} - ${fmtEstremo(b)}` : a ? `${fmtEstremo(a)} -` : `- ${fmtEstremo(b)}`;
  return { years, year_from: a?.y ?? null, year_to: b?.y ?? null, invertito };
}
const PAROLE_MOTORE = [
  [/\bbis\s*(?=\d)/gi, '≤ '], [/\bab\s*(?=\d)/gi, '≥ '], [/\b(?:exkl|excl)\b\.?/gi, 'excl.'], [/\b(?:inkl|incl)\b\.?/gi, 'incl.'],
  [/\bohne\b/gi, 'without'], [/\bmit\b/gi, 'with'], [/\bnur\b/gi, 'only'], [/\bBremse\b/g, 'brakes'], [/\ballrad\b/gi, 'AWD'],
  [/\(Achslast\)\s*HA\s*-\s*(\d+)\s*kg/i, 'rear axle load ≤ $1 kg'], [/\balle Modelle\b/gi, ''], [/^\s*alle\s*$/i, '']
];
/** sigle di versione, non di telaio ("M5 F10", "RS6 C8", "C63"): restano nel motore */
const VERSIONE = /^(?:M\d|M\d{3}[a-z]?|RS\d|RSQ\d|S\d|SQ\d)$/;
const NON_TELAIO = new Set(['AMG', 'GT', 'GTI', 'GTD', 'TDI', 'TSI', 'TFSI', 'JCW', 'RS', 'QV', 'ST', 'SRT', 'V6', 'V8', 'V10', 'V12', 'W12', 'OPC', 'SUV', 'PHEV', 'AWD', 'HDI', 'TURBO', 'ALL', 'GTS', 'CC']);
/** Typ + Modell (+ eventuale periodo dal Hinweis) → { model, engine, years, year_from, year_to, power_kw } */
export function veicoloCerchio(make, typ, modell, periodoHinweis) {
  const model0 = modelloVeicolo(make, typ);
  let s = ' ' + bis(modell).replace(/\s+/g, ' ').replace(/\b200(1\d)\b/g, '20$1') + ' ';   // "20011" → "2011"
  // periodo: l'ultimo "(2016-", "(1994-2001)", "2019-->", "2016 ->" ecc.
  let per = null;
  const reAnni = new RegExp(`\\(?\\s*(${ANNO4})\\s*(?:-+>?|–)\\s*(${ANNO4})?\\s*\\)?`, 'g');
  const trovati = [...s.matchAll(reAnni)];
  if (trovati.length) {
    const t = trovati[trovati.length - 1];
    per = periodo({ y: Number(t[1]), m: null }, t[2] ? { y: Number(t[2]), m: null } : null);
    s = s.replace(reAnni, ' ');
  } else {
    const m2 = s.match(/\(?\b(\d\d)\s*-\s*(\d\d)\b\)?/);   // "STS 05-07", "(91-05)"
    if (m2) { per = periodo({ y: anno2(m2[1]), m: null }, { y: anno2(m2[2]), m: null }); s = s.replace(m2[0], ' '); }
    const m3 = !m2 && s.match(/\((\d{3})\s*-\s*((?:19|20)\d\d)\)/);   // "(199-2005)": inizio illeggibile
    if (m3) { per = periodo(null, { y: Number(m3[2]), m: null }); s = s.replace(m3[0], ' '); }
  }
  if (periodoHinweis) per = periodoHinweis;
  // foratura scritta nel modello: "(5 x 112)", "5X114.3" → "5×112"
  s = s.replace(/\(?\b(\d)\s*[xX]\s*(\d{2,3}(?:[.,]\d)?)\b\)?/g, (m, a, b) => ` ${a}×${b.replace(',', '.')} `);
  s = s.replace(/\s+/g, ' ').trim();
  // tolgo il nome del modello ripetuto all'inizio ("164 2.0l" → "2.0l")
  const pref = [bis(typ), model0].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const p of pref) {
    const re = new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$|,)`, 'i');
    if (re.test(s)) { s = s.replace(re, '').trim(); break; }
  }
  // codice telaio: "Typ: F5", "Typ 940" o il primo codice ("8V", "W212/W207", "SD/SR", "246");
  // "M5 F10": telaio F10, la sigla di versione "M5" resta nel motore
  let telaio = '';
  const codice = p => (/[A-Z]/.test(p) && /^[A-Z0-9-]+$/.test(p) && p.length <= 6 && !NON_TELAIO.has(p) && !VERSIONE.test(p)) || /^\d{3}$/.test(p);
  const mv = s.match(/^(\S+)\s+([A-Z][A-Z0-9]{1,4}(?:\/[A-Z0-9]{2,5})*)(?=\s|$|\()/);
  const mt = s.match(/\b(?:Typ|TYP|Type|TYPE)\s*:?\s*([A-Z0-9][A-Za-z0-9]*(?:\s*[/&]\s*[A-Z0-9][A-Za-z0-9]*)*)/);
  if (mv && VERSIONE.test(mv[1]) && /\d/.test(mv[2]) && mv[2].split('/').every(codice)) { telaio = mv[2]; s = `${mv[1]} ${s.slice(mv[0].length)}`; }
  else if (mt) { telaio = mt[1].replace(/\s*[/&]\s*/g, '/'); s = s.replace(mt[0], ' '); }
  else {
    const mf = s.match(/^([A-Z0-9][A-Za-z0-9]*(?:-[A-Z0-9]+)?(?:\s*[/&]\s*[A-Z0-9][A-Za-z0-9]*(?:-[A-Z0-9]+)?)*)(?=\s|$|\()/);
    if (mf) {
      const tok = mf[1];
      const parti = tok.split(/\s*[/&]\s*/);
      const lettera = /^[A-Z]$/.test(tok);
      // una lettera sola ("U", "F") è un telaio solo se non segue altro
      if ((!lettera && parti.every(codice) && !/^\d\.\d/.test(tok)) || (lettera && s.trim() === tok)) {
        telaio = parti.join('/');
        s = s.slice(tok.length);
      }
    }
  }
  // parole tedesche → forma neutra; kW
  for (const [re, r] of PAROLE_MOTORE) s = s.replace(re, r);
  s = s.replace(/\(\s*-\s*(\d+)\s*kw\s*\)/gi, '≤ $1 kW').replace(/(\d+)\s*kw(?=\b|ohne|$)/gi, '$1 kW').replace(/kWohne/g, 'kW without')
    .replace(/(\d)(?:\s*)L\b/g, '$1l').replace(/\(\s*\)/g, '').replace(/\s*,\s*$/, '').replace(/^\s*[,;-]\s*/, '')
    .replace(/\s+/g, ' ').trim();
  if (/^\(([^()]*)\)$/.test(s)) s = s.slice(1, -1).trim();
  const kws = [...s.matchAll(/(\d{2,3})\s*kW/g)];
  const powerKw = kws.length === 1 && !/[≤≥]|\d\s*kW\s*-|-\s*\d+\s*kW|\/\s*\d+\s*kW|\d\s*\/\s*\d+\s*kW/.test(s) ? Number(kws[0][1]) : null;
  const model = telaio ? `${model0} (${telaio})` : model0;
  return { model, engine: s, years: per?.years || '', year_from: per?.year_from ?? null, year_to: per?.year_to ?? null, invertito: !!per?.invertito, power_kw: powerKw };
}

/* ---------- note di montaggio dei cerchi ---------- */
const ASSE = {
  front: { it: "sull'asse anteriore", de: 'an der Vorderachse', fr: "à l'essieu avant", en: 'on the front axle' },
  rear: { it: "sull'asse posteriore", de: 'an der Hinterachse', fr: "à l'essieu arrière", en: 'on the rear axle' },
  both: { it: 'su entrambi gli assi', de: 'an beiden Achsen', fr: 'sur les deux essieux', en: 'on both axles' }
};
const O = { it: ' oppure ', de: ' oder ', fr: ' ou ', en: ' or ' };
const SENZA_DIST = { it: 'senza distanziali', de: 'ohne Distanzscheiben', fr: 'sans élargisseurs', en: 'without spacers' };
const COD = { it: 'cod.', de: 'Art.-Nr.', fr: 'réf.', en: 'part no.' };
export const SOLO_ANT = { it: 'Solo asse anteriore', de: 'Nur Vorderachse', fr: 'Essieu avant uniquement', en: 'Front axle only' };
export const SOLO_POST = { it: 'Solo asse posteriore', de: 'Nur Hinterachse', fr: 'Essieu arrière uniquement', en: 'Rear axle only' };
/** distanziale "10mm" + "S12-180" → chiave ordinabile */
export const distanziale = (mm, art) => { const n = bis(mm).replace(/\s*mm$/i, ''); return n ? `${n}|${bis(art)}` : ''; };
function testoDist(d, l) {
  if (!d) return SENZA_DIST[l];
  const [mm, art] = d.split('|');
  return `${mm} mm${art ? ` (${COD[l]} ${art})` : ''}`;
}
const ordDist = (a, b) => (a === '' ? 1 : b === '' ? -1 : parseFloat(a) - parseFloat(b) || a.localeCompare(b));
/** nota sui distanziali per un asse ('front'|'rear'|'both') e le alternative possibili (Set di chiavi, '' = senza) */
export function notaDistanziali(asse, alternative) {
  const alt = [...alternative].sort(ordDist);
  if (!alt.some(Boolean)) return null;
  return per4(l => {
    const t = alt.map(d => testoDist(d, l)).join(O[l]);
    return l === 'it' ? `Montaggio con distanziali ${ASSE[asse].it}: ${t}`
      : l === 'de' ? `Montage mit Distanzscheiben ${ASSE[asse].de}: ${t}`
      : l === 'fr' ? `Montage avec élargisseurs de voie ${ASSE[asse].fr} : ${t}`
      : `Fitted with wheel spacers ${ASSE[asse].en}: ${t}`;
  });
}
const numEt = s => String(Number(String(s).replace(',', '.')));
const DIZ_HINWEIS = [
  [/\b(?:excl|exkl)\b\.?/gi, { it: 'escl.', de: 'exkl.', fr: 'excl.', en: 'excl.' }],
  [/\b(?:incl|inkl)\b\.?/gi, { it: 'incl.', de: 'inkl.', fr: 'incl.', en: 'incl.' }],
  [/\b(?:ohne|without)\b/gi, { it: 'senza', de: 'ohne', fr: 'sans', en: 'without' }],
  [/\b(?:mit|with)\b/gi, { it: 'con', de: 'mit', fr: 'avec', en: 'with' }],
  [/\b(?:nur|only)\b/gi, { it: 'solo', de: 'nur', fr: 'uniquement', en: 'only' }],
  [/\b(?:alle|all)\b/gi, { it: 'tutti', de: 'alle', fr: 'tous', en: 'all' }],
  [/\b(?:Typ|TYP|Type|TYPE)\b:?/g, { it: 'tipo', de: 'Typ', fr: 'type', en: 'type' }],
  [/\bMotorcode\b/gi, { it: 'codice motore', de: 'Motorcode', fr: 'code moteur', en: 'engine code' }],
  [/\bab\b(?=\s*['\d(])/gi, { it: 'da', de: 'ab', fr: 'à partir de', en: 'from' }],
  [/\bbis\b(?=\s*['\d(])/gi, { it: 'fino a', de: 'bis', fr: "jusqu'à", en: 'up to' }],
  [/\bBremsen?\b/g, { it: 'freni', de: 'Bremse', fr: 'freins', en: 'brakes' }],
  [/\bModell\b/g, { it: 'modello', de: 'Modell', fr: 'modèle', en: 'model' }],
  [/\bLimousine\b/gi, { it: 'berlina', de: 'Limousine', fr: 'berline', en: 'saloon' }],
  [/\bKombi\b/gi, { it: 'station wagon', de: 'Kombi', fr: 'break', en: 'estate' }],
  [/\bAllrad\b/gi, { it: 'trazione integrale', de: 'Allrad', fr: 'transmission intégrale', en: 'all-wheel drive' }],
  [/\bund\b/g, { it: 'e', de: 'und', fr: 'et', en: 'and' }],
  [/\b([A-Z]{1,3})[- ]Klasse\b/g, { it: 'Classe $1', de: '$1-Klasse', fr: 'Classe $1', en: '$1-Class' }],
  [/\b([A-Z]{1,3})-Class\b/g, { it: 'Classe $1', de: '$1-Klasse', fr: 'Classe $1', en: '$1-Class' }],
  [/\bBJ\b/g, { it: 'anno', de: 'BJ', fr: 'année', en: 'year' }],
  [/\bErdgas\b/g, { it: 'metano', de: 'Erdgas', fr: 'gaz naturel', en: 'natural gas' }],
  [/\bCoup[eéê]e?(?![\wé])/g, { it: 'Coupé', de: 'Coupé', fr: 'Coupé', en: 'Coupé' }],
  [/\boder\b/g, { it: 'o', de: 'oder', fr: 'ou', en: 'or' }]
];
const traduciHinweis = s0 => {
  const s = s0.replace(/\b(Typ|TYP|Type|TYPE):\s*/g, '$1 ');
  return per4(l => DIZ_HINWEIS.reduce((t, [re, w]) => t.replace(re, w[l]), s).replace(/(\d)\s*kw\b/gi, '$1 kW').replace(/\s+/g, ' ').trim());
};
const ET_ORIG = { it: 'ET originale del veicolo', de: 'Original-ET des Fahrzeugs', fr: "ET d'origine du véhicule", en: "Vehicle's original ET" };
const ANT = { it: 'anteriore', de: 'vorne', fr: 'avant', en: 'front' }, POST = { it: 'posteriore', de: 'hinten', fr: 'arrière', en: 'rear' };
/** nota dal Hinweis (testo libero) in quattro lingue */
export function notaHinweis(h) {
  const s = bis(h).replace(/\s+/g, ' ');
  let m = s.match(/^original ET front ([\d.,]+) \/ ([\d.,]+) rear$/i);
  if (m) {
    const a = numEt(m[1]), b = numEt(m[2]);
    return per4(l => (a === b ? `${ET_ORIG[l]}: ${a}` : `${ET_ORIG[l]}: ${ANT[l]} ${a} / ${POST[l]} ${b}`).replace(' :', l === 'fr' ? ' :' : ':'));
  }
  m = s.match(/^(.*?)\s*Orig\.?\s*(?:VA\s*\+\s*HA\s*)?ET\s*(\d+(?:[.,]\d+)?)\s*(.*)$/i);
  if (m) {
    const pre = m[1] ? traduciHinweis(m[1]) : null, post = m[3] ? traduciHinweis(m[3]) : null;
    return per4(l => `${pre ? pre[l] + ': ' : ''}${ET_ORIG[l]}${l === 'fr' ? ' : ' : ': '}${numEt(m[2])}${post ? ' ' + post[l] : ''}`);
  }
  return traduciHinweis(s);
}
const STOP = new Set(['typ', 'type', 'all', 'alle', 'and', 'und', 'the', 'mercedes', 'benz', 'vw', 'volkswagen', 'alfa', 'romeo', 'class', 'klasse', 'er', 'series']);
const parole = s => bis(s).toLowerCase().replace(/[^a-z0-9äöüéè.]+/g, ' ').split(' ').map(t => t.replace(/^\.+|\.+$/g, '')).filter(Boolean);
/** Hinweis che ripete solo marca/modello/telaio ("AUDI A3 8V") → true (si ignora) */
export function hinweisRidondante(h, marke, typ, modell) {
  const noti = new Set([...parole(marke), ...parole(typ), ...parole(modell), ...parole(marcaVeicolo(marke))]);
  // "ALFA ROMEO 4C" / "Mini Clubman" / "A5 Typ B8" ecc.
  return parole(h).every(t => noti.has(t) || STOP.has(t) || /^(?:19|20)\d\d$/.test(t));
}

/* ============================================================
   REMUS AUTO (remus_pw_stammdaten.csv, testi in inglese)
   ============================================================ */
const MARCHE_PW = ['ALFA ROMEO', 'ASTON MARTIN', 'LAND ROVER', 'MERCEDES BENZ', 'MERCEDES-BENZ', 'MERCEDES-AMG', 'ROLLS ROYCE', 'LYNK & CO'];
const NON_TELAIO_PW = new Set(['GR', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'DCT', 'GT', 'GTI', 'RS', 'AMG', 'JCW', 'ST', 'GTS', 'R', 'S', 'M', 'GTD', 'SVR', 'SVJ', 'SV', 'LP', 'CS', 'TT', 'X', 'Z', 'GTC', 'TCR', 'RC', 'HP', 'GP', 'SP']);
/** telaio → modello BMW per "X Series" / "Z Series" */
const BMW_SERIE = {
  E84: 'X1', F48: 'X1', U11: 'X1', F39: 'X2', U10: 'X2', E83: 'X3', F25: 'X3', G01: 'X3', G45: 'X3', F97: 'X3 M',
  F26: 'X4', G02: 'X4', F98: 'X4 M', E70: 'X5', F15: 'X5', G05: 'X5', F85: 'X5 M', F95: 'X5 M', E71: 'X6', F16: 'X6', G06: 'X6',
  F86: 'X6 M', F96: 'X6 M', G07: 'X7', E85: 'Z4', E89: 'Z4', G29: 'Z4'
};
/** "AUDI RS3 8Y (GY), Facelift, 2.5l TFSI, S tronic 294 kW, 2025, (with GPF)" → dati del veicolo, o null se non è un veicolo */
export function veicoloPW(raw) {
  let s = pulito(raw).replace(/\s+,/g, ',');
  if (!s || /^(?:OPT\b|Adaptor\b|UNIVERSAL\b)/i.test(s) || /\bAdaptor\b.*:/.test(s)) return null;
  let gpf = null;
  const mg = s.match(/,\s*\((with|without) GPF\)\s*$/i);
  if (mg) { gpf = mg[1].toLowerCase() === 'with'; s = s.slice(0, mg.index); }
  // data finale
  let data = null;
  const md = s.match(/,\s*(\d{2}\/\d{4}|\d{4}|0)\s*$/);
  if (md) { data = md[1]; s = s.slice(0, md.index); }
  const parti = s.split(/,\s*/);
  const testa = parti.shift();
  // motore: dalla prima parte che comincia con una cilindrata ("2.0l", "1.4 TSI") o contiene kW
  let iMot = parti.findIndex(p => /^\d+(?:[.,]\d+)?\s?l\b|^\d\.\d/i.test(p));
  if (iMot < 0) iMot = parti.findIndex(p => /\bkW\b/.test(p));
  let extra = iMot < 0 ? parti : parti.slice(0, iMot);
  let motore = iMot < 0 ? '' : parti.slice(iMot).join(', ');
  // marca
  let marcaRaw = MARCHE_PW.find(m => testa.toUpperCase().startsWith(m + ' '));
  let resto;
  if (marcaRaw) resto = testa.slice(marcaRaw.length).trim();
  else { const i = testa.indexOf(' '); marcaRaw = i < 0 ? testa : testa.slice(0, i); resto = i < 0 ? '' : testa.slice(i + 1).trim(); }
  const make = marcaVeicolo(marcaRaw === 'MERCEDES BENZ' ? 'MERCEDES' : marcaRaw);
  if (!motore && !/kW/.test(s)) {
    // "FIAT 124 Spider 1.4l Turbo 103 kW" senza virgola tra modello e motore
    const mm = resto.match(/^(.*?)\s+(\d+(?:\.\d+)?l\b.*\bkW)$/);
    if (mm) { resto = mm[1]; motore = mm[2]; }
  } else if (!motore) {
    const mm = resto.match(/^(.*?)\s+(\d+(?:\.\d+)?l\b.*\bkW)$/);
    if (mm) { resto = mm[1]; motore = mm[2]; extra = parti; }
  }
  // tipo tra parentesi e telaio in coda
  let typeCode = '';
  const mp = resto.match(/\s*\(([^)]+)\)\s*$/);
  if (mp) { typeCode = mp[1].trim(); resto = resto.slice(0, mp.index).trim(); }
  // "M3 G80 LCI": il restyling va con il motore, non nel telaio
  if (/\sLCI$/.test(resto)) { resto = resto.replace(/\s+LCI$/, ''); extra = [...extra, 'LCI']; }
  const tok = resto.split(/\s+/);
  const telaio = [];
  while (tok.length > 1) {
    const t = tok[tok.length - 1];
    if ((/\d/.test(t) && /[A-Za-z]/.test(t) && t.length <= 6 && !/^\d+(?:\.\d+)?l$/.test(t)) || (/^[A-Z]{2,3}$/.test(t) && !NON_TELAIO_PW.has(t))
      || /^\d{3}$/.test(t) || /^[A-Z0-9]{2,5}\/[A-Z0-9]{2,5}$/.test(t)) {
      telaio.unshift(tok.pop());
    } else break;
    if (telaio.length >= 2) break;
  }
  let modelName = tok.join(' ');
  if (make === 'BMW') modelName = modelName.replace(/^(\d) Series$/, '$1').replace(/^(\d) Series\b/, '$1');
  // "BMW X Series F25" → X3: il listino non dice quale X
  if (make === 'BMW' && /^[XZ] Series$/.test(modelName) && BMW_SERIE[telaio[0]]) modelName = BMW_SERIE[telaio[0]];
  if (make === 'Volkswagen') modelName = modelName.replace(/^Golf (\d)\b/, (m, n) => `Golf ${['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][Number(n)] || n}`);
  const model = telaio.length ? `${modelName} (${telaio.join('/')})` : modelName;
  // potenza, carburante
  const mk = motore.match(/(\d+(?:[.,]\d+)?)\s*kW/);
  const power_kw = mk ? Math.round(Number(mk[1].replace(',', '.'))) : null;
  let engine = motore.replace(/\s*\d+(?:[.,]\d+)?\s*kW\s*$/, '').trim();
  const fuel = /\b(?:TDI|TDCi|CDI|CRDI|CRDi|dCi|D-4D|HDi|BlueHDi|Diesel|TurboDiesel|JTD|JTDM|MultiJet|TDV6|SDV6)\b|\b\d{3}d\b|\bd\b/i.test(motore) ? 'diesel'
    : /hybrid/i.test(motore) ? 'hybrid_petrol' : 'petrol';
  const ext = extra.filter(Boolean).map(x => x.trim());
  const extraTxt = ext.filter(x => !/^(?:Facelift|LCI|Phase \d|MY ?\d+)$/i.test(x));
  const fl = ext.filter(x => /^(?:Facelift|LCI|Phase \d|MY ?\d+)$/i.test(x));
  engine = [engine, ...fl].filter(Boolean).join(', ');
  if (gpf != null) engine = `${engine}${engine ? ', ' : ''}${gpf ? 'GPF' : 'no GPF'}`;
  if (extraTxt.length) engine = `${engine}${engine ? ' · ' : ''}${extraTxt.join(', ')}`;
  let yf = null, years = '';
  if (data && data !== '0') {
    const m = data.match(/^(\d{2})\/(\d{4})$/);
    if (m) { yf = Number(m[2]); years = `${m[1]}/${m[2].slice(2)} -`; } else { yf = Number(data); years = `${data} -`; }
  }
  return { make, model, engine, type_code: typeCode, years, year_from: yf, year_to: null, power_kw, fuel, raw: pulito(raw) };
}

/* ---------- tipi e componenti (inglese → quattro lingue) ---------- */
export const TIPI_SCARICO = {
  catback: { it: 'Cat-back', de: 'Cat-back', fr: 'Cat-back', en: 'Cat-back' },
  gpfback: { it: 'GPF-back', de: 'GPF-back', fr: 'GPF-back', en: 'GPF-back' },
  axleback: { it: 'Axle-back', de: 'Axle-back', fr: 'Axle-back', en: 'Axle-back' },
  sport: { it: 'Scarico sportivo', de: 'Sportauspuff', fr: 'Échappement sport', en: 'Sports exhaust' },
  silenziatore: { it: 'Silenziatore', de: 'Schalldämpfer', fr: 'Silencieux', en: 'Silencer' },
  terminali: { it: 'Terminali', de: 'Endrohre', fr: 'Embouts', en: 'Tailpipes' },
  tubi: { it: 'Tubi e raccordi', de: 'Rohre und Verbindungen', fr: 'Tubes et raccords', en: 'Pipes and connections' },
  adattatori: { it: 'Adattatori', de: 'Adapter', fr: 'Adaptateurs', en: 'Adaptors' },
  downpipe: { it: 'Downpipe', de: 'Downpipe', fr: 'Downpipe', en: 'Downpipe' },
  accessori: { it: 'Accessori', de: 'Zubehör', fr: 'Accessoires', en: 'Accessories' },
  completo: { it: 'Impianto completo', de: 'Komplettanlage', fr: 'Ligne complète', en: 'Full system' },
  slipon: { it: 'Slip-on', de: 'Slip-on', fr: 'Slip-on', en: 'Slip-on' },
  collettore: { it: 'Collettore', de: 'Krümmer', fr: 'Collecteur', en: 'Header' },
  catalizzatore: { it: 'Catalizzatore', de: 'Katalysator', fr: 'Catalyseur', en: 'Catalytic converter' },
  fondello: { it: 'Fondelli', de: 'Endkappen', fr: 'Embouts de silencieux', en: 'End caps' }
};
/** nome dell'impianto (testa del nome, inglese) → [tipo, nome in 4 lingue] */
const TESTE_PW = [
  [/^(?:titanium\s+)?racing\s+gpf[- ]?back(?:[- ]front)?[- ]?(?:sport\s+)?(?:exhaust(?:\s+system)?|system)/i, 'gpfback', { it: 'Scarico GPF-back Racing', de: 'GPF-Back-Anlage Racing', fr: 'Échappement GPF-back Racing', en: 'Racing GPF-back exhaust' }],
  [/^gpf[- ]?back\s+racing\s+exhaust(?:\s+system)?/i, 'gpfback', { it: 'Scarico GPF-back Racing', de: 'GPF-Back-Anlage Racing', fr: 'Échappement GPF-back Racing', en: 'Racing GPF-back exhaust' }],
  [/^gpf[- ]?back(?:[- ](?:sport\s+)?exhaust(?:[- ]system)?|[- ]system)?/i, 'gpfback', { it: 'Scarico GPF-back', de: 'GPF-Back-Anlage', fr: 'Échappement GPF-back', en: 'GPF-back exhaust' }],
  [/^racing\s+axle[- ]back(?:[- ](?:sport\s+)?exhaust(?:[- ]system)?|[- ]system)?/i, 'axleback', { it: 'Scarico axle-back Racing', de: 'Axle-Back-Anlage Racing', fr: 'Échappement axle-back Racing', en: 'Racing axle-back exhaust' }],
  [/^axle[- ]back\s*\/\s*cat[- ]back(?:[- ]system)?/i, 'axleback', { it: 'Scarico axle-back / cat-back', de: 'Axle-Back- / Cat-Back-Anlage', fr: 'Échappement axle-back / cat-back', en: 'Axle-back / cat-back exhaust' }],
  [/^axle[- ]back(?:[- ](?:sport\s+)?exhaust(?:[- ]system)?|[- ]system)?/i, 'axleback', { it: 'Scarico axle-back', de: 'Axle-Back-Anlage', fr: 'Échappement axle-back', en: 'Axle-back exhaust' }],
  [/^racing\s+cat[- ]?back(?:[- ](?:sport\s+)?exhaust(?:[- ]system)?|[- ]system)?(?:\s+L\/R)?/i, 'catback', { it: 'Scarico cat-back Racing', de: 'Cat-Back-Anlage Racing', fr: 'Échappement cat-back Racing', en: 'Racing cat-back exhaust' }],
  [/^cat[- ]?back(?:[- ](?:sport\s+)?exhaust(?:[- ]system)?|[- ]system)?(?:\s+(?:L\/R|LHD|RHD))?/i, 'catback', { it: 'Scarico cat-back', de: 'Cat-Back-Anlage', fr: 'Échappement cat-back', en: 'Cat-back exhaust' }],
  [/^(?:sport\s+)?exhaust\s+(?:bundle|set)/i, 'sport', { it: 'Kit scarico sportivo', de: 'Sportauspuff-Set', fr: "Kit d'échappement sport", en: 'Sports exhaust kit' }],
  [/^sport\s*exhaust\s+system/i, 'sport', { it: 'Impianto di scarico sportivo', de: 'Sportauspuffanlage', fr: "Système d'échappement sport", en: 'Sports exhaust system' }],
  [/^(?:titanium\s+)?racing\s+(?:sport\s+)?exhaust(?:\s+system)?/i, 'sport', { it: 'Scarico sportivo Racing', de: 'Racing-Sportauspuff', fr: 'Échappement sport Racing', en: 'Racing sports exhaust' }],
  [/^sport\s*exhaust/i, 'sport', { it: 'Scarico sportivo', de: 'Sportauspuff', fr: 'Échappement sport', en: 'Sports exhaust' }],
  [/^exhaust\s+system/i, 'sport', { it: 'Impianto di scarico', de: 'Auspuffanlage', fr: "Système d'échappement", en: 'Exhaust system' }]
];
/** veicoli nel nome Remus: refusi e marche in maiuscolo ("FORD Mustang" → "Ford Mustang") */
const MARCHE_MAIUSC = /\b(FORD|HONDA|HYUNDAI|CUPRA|TOYOTA|SEAT|SKODA|AUDI|PORSCHE|NISSAN|SUZUKI|MAZDA|KIA|OPEL|RENAULT|PEUGEOT|FIAT|ABARTH|ALFA ROMEO|JEEP|VOLVO|MERCEDES|MINI|SUBARU|MITSUBISHI|LEXUS|JAGUAR|LAND ROVER)\b/g;
export function pulisciPerChi(s) {
  return pulito(s).replace(/\bFaclift\b/gi, 'Facelift').replace(/\bCompetiton\b/gi, 'Competition').replace(/\bTyp\(e\)/g, 'Type')
    .replace(MARCHE_MAIUSC, m => m.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()))
    .replace(/\s*\(EC ap?proved\)/gi, '').replace(/\s+,/g, ',').trim();
}
/** nome di un impianto: "Cat-Back System for Cooper F57 …" → { tipo, testa, perChi, coda } */
export function testaPW(nome) {
  const s = pulito(nome);
  const m = s.match(/^(.*?)\s+for\s+(?:the\s+)?(.+)$/i);
  const head = m ? m[1] : s;
  for (const [re, tipo, t] of TESTE_PW) {
    const mm = head.match(re);
    if (!mm) continue;
    const resto = head.slice(mm[0].length).trim().replace(/^[,;]\s*/, '');
    // "Racing GPF Back System, centered for …": "centered" passa nella configurazione
    const qual = resto.match(/^(centered|L\/R|LHD|RHD)$/i);
    if (m && (resto === '' || qual)) return { tipo, testa: t, perChi: pulisciPerChi(m[2]), qualifica: qual ? qual[1] : '' };
    // senza "for": "GPF-Back Exhaust System Audi S3 Sportback 8Y", "Sport Exhaust System, F22 Coupe"
    if (!m && resto && !/^(?:section|tube|pipe|replacement|centered|left|right|L\/R|with|without|incl|front|rear|cent|middle|mid\b|silencer|tail|\(|,|EC\b)/i.test(resto)) return { tipo, testa: t, perChi: pulisciPerChi(resto), qualifica: '' };
    if (!m && !resto) return { tipo, testa: t, perChi: '', qualifica: '' };
  }
  return null;
}
/** tipo di un componente dal nome inglese */
export function tipoComponente(nome) {
  const s = pulito(nome);
  if (/^(?:titanium\s+)?(?:racing\s+)?(?:powersound\s+)?sport\s*exhaust|^sportexhaust|racing exhaust|^universal sport exhaust/i.test(s)) return 'sport';
  if (/silencer/i.test(s)) return 'silenziatore';
  if (/sound controller/i.test(s)) return 'accessori';
  if (/adaptor|adapter/i.test(s) && !/tube|pipe/i.test(s)) return 'adattatori';
  if (/tail\s?pipe|\btips?\b/i.test(s)) return 'terminali';
  if (/downpipe/i.test(s)) return 'downpipe';
  if (/^cat[- ]?back[- ]system/i.test(s)) return 'catback';
  if (/^gpf[- ]?back[- ]system/i.test(s)) return 'gpfback';
  if (/tube|pipe|section|replacement/i.test(s)) return 'tubi';
  if (/exhaust/i.test(s)) return 'sport';
  return 'accessori';
}
/** pezzi riconoscibili in fondo alla prima parte della descrizione ("… Audi S3 8Y GPF-Back Front Section") */
const PEZZO_FINALE = /\s(GPF-Back Front Section|Racing Sport Silencer|Racing Rear Silencer|Sport Silencer|Rear Silencer|Centered Silencer|Mid(?:dle)? Silencer|Non-Resonated|Resonated|Sport Valve Exhaust|Sound Controller|Front Section|Connection Tubes?|Outlet Tubes?|Decat Pipe|Downpipe|Cat-Back|GPF-Back|Racing|Sport Exhaust)$/i;
/** configurazione dalla descrizione: se comincia col nome, il resto; altrimenti i pezzi riconoscibili */
export function configPW(nome, descr) {
  const n = pulito(nome), d = pulito(descr);
  if (d.toLowerCase().startsWith(n.toLowerCase())) return { config: d.slice(n.length).trim().replace(/^[|+,]\s*/, ''), primo: n };
  // "Racing GPF Back System, centered for …" nel nome, senza virgola nella descrizione
  const senzaVirgole = x => x.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const nn = senzaVirgole(n), dd = senzaVirgole(d);
  if (dd.toLowerCase().startsWith(nn.toLowerCase())) return { config: dd.slice(nn.length).trim().replace(/^[|+]\s*/, ''), primo: n };
  const seg = d.split(/\s*\|\s*/);
  const parti = seg[0].split(/\s+\+\s+/);
  // "… F60 Racing Non-Resonated": più pezzi in coda, uno dopo l'altro
  let primo = parti[0];
  const coda = [];
  for (let m; (m = primo.match(PEZZO_FINALE));) { coda.unshift(m[1]); primo = primo.slice(0, m.index).trim(); }
  const pezzi = [coda.join(' '), ...parti.slice(1)].filter(Boolean).join(' + ');
  return { config: [pezzi, ...seg.slice(1)].filter(Boolean).join(' | '), primo };
}

/* componenti: frasi inglesi → quattro lingue (ordine: dal più specifico) */
const T = (it, de, fr, en) => ({ it, de, fr, en });
const FRASI_PW = [
  // finiture e materiali
  [/\bblack[- ]chrome[d]?\b/gi, T('cromo nero', 'Schwarzchrom', 'chrome noir', 'black chrome')],
  [/\btitanium black(?: coated)?\b/gi, T('titanio nero', 'Titan schwarz', 'titane noir', 'black titanium')],
  [/\btitanium,? brushed\b|\bbrushed titanium\b/gi, T('titanio spazzolato', 'Titan gebürstet', 'titane brossé', 'brushed titanium')],
  [/\btitanium,? scotched\b/gi, T('titanio satinato', 'Titan satiniert', 'titane satiné', 'scotched titanium')],
  [/\btitanium internals\b/gi, T('interno in titanio', 'Innenteil aus Titan', 'intérieur en titane', 'titanium internals')],
  [/\bstainless?\s+steel\b/gi, T('acciaio inox', 'Edelstahl', 'acier inoxydable', 'stainless steel')],
  [/\bblack painted\b/gi, T('verniciato nero', 'schwarz lackiert', 'peint en noir', 'black painted')],
  [/\bcarbon insert\b/gi, T('inserto in carbonio', 'Carbon-Einsatz', 'insert en carbone', 'carbon insert')],
  [/\bcarbon angled\b/gi, T('carbonio obliquo', 'Carbon schräg', 'carbone biseauté', 'carbon angled')],
  [/\bchrome angled\b/gi, T('cromato obliquo', 'verchromt schräg', 'chromé biseauté', 'chrome angled')],
  [/\bsatin black\b/gi, T('nero satinato', 'schwarz satiniert', 'noir satiné', 'satin black')],
  [/\bchromed?\b(?! noir)/gi, T('cromato', 'verchromt', 'chromé', 'chrome')],
  [/\btitanium\b/gi, T('titanio', 'Titan', 'titane', 'titanium')],
  [/\bcarbon\b(?! race)/gi, T('carbonio', 'Carbon', 'carbone', 'carbon')],
  [/\bblack\b/gi, T('nero', 'schwarz', 'noir', 'black')],
  [/\bbrushed\b/gi, T('spazzolato', 'gebürstet', 'brossé', 'brushed')],
  [/\bscotched\b/gi, T('satinato', 'satiniert', 'satiné', 'scotched')],
  [/\bengraved\b/gi, T('con incisione', 'graviert', 'gravé', 'engraved')],
  [/\brolled edge\b/gi, T('bordo arrotolato', 'gerollter Rand', 'bord roulé', 'rolled edge')],
  [/\bstraight[- ]cut\b|\bstraight\b/gi, T('taglio dritto', 'gerade', 'coupe droite', 'straight cut')],
  [/\bangled\b/gi, T('obliquo', 'schräg', 'biseauté', 'angled')],
  [/\bR[- ]Logo\b/g, T('logo R', 'R-Logo', 'logo R', 'R logo')],
  [/\bRacing Look\b/g, T('look Racing', 'Racing-Look', 'look Racing', 'Racing look')],
  [/\bquad flow\b/gi, T('quattro uscite', 'Quad-Flow', 'quatre sorties', 'quad flow')],
  // pezzi
  [/\b(\d)[- ]Piece\s+(?:OPT\s+)?(?:GT\s+)?(?:Titanium\s+)?(?:OPT\s+)?(?:Carbon\s+|Black chrome\s+)?Tail\s?pipes?(?:\s+Set)?\b/gi, null],   // gestito a parte
  [/\bThe REMUS Sound Controller \(APP-compatible until incl\.? Android (\d+)\/iOS (\d+)\)?/gi, T('REMUS Sound Controller (compatibile con l\'app fino ad Android $1 / iOS $2 inclusi)', 'REMUS Sound Controller (App-kompatibel bis einschliesslich Android $1 / iOS $2)', "REMUS Sound Controller (compatible avec l'application jusqu'à Android $1 / iOS $2 inclus)", 'REMUS Sound Controller (app-compatible up to and including Android $1 / iOS $2)')],
  [/\b(?:OPT\s+)?tail\s?pipe adaptor\b/gi, T('adattatore terminali', 'Endrohradapter', "adaptateur d'embouts", 'tailpipe adaptor')],
  [/\bset of adaptors\b/gi, T('set di adattatori', 'Adaptersatz', "jeu d'adaptateurs", 'set of adaptors')],
  [/\b(\d)[- ]pcs[- ]set\b/gi, T('set da $1 pezzi', '$1-teiliges Set', 'kit de $1 pièces', '$1-piece set')],
  [/\b(\d+)\s?-?pcs\b/gi, T('$1 pz', '$1 Stk.', '$1 pcs', '$1 pcs')],
  [/\b(\d) pieces?\b/gi, T('$1 pz', '$1 Stk.', '$1 pcs', '$1 pcs')],
  [/\bon models with\b/gi, T('sui modelli con', 'an Modellen mit', 'sur les modèles avec', 'on models with')],
  [/\binstead of (?:the )?original cent(?:er|re) silencer\b/gi, T('al posto del silenziatore centrale originale', 'anstelle des originalen Mittelschalldämpfers', "à la place du silencieux central d'origine", 'instead of the original center silencer')],
  [/\binstead of (?:the )?front silencer\b/gi, T('al posto del silenziatore anteriore', 'anstelle des Vorschalldämpfers', 'à la place du silencieux avant', 'instead of the front silencer')],
  [/\binstead of\b/gi, T('al posto di', 'anstelle von', 'à la place de', 'instead of')],
  [/\bfrom GPF[- ]back[- ]front[- ]section\b/gi, T('dalla sezione anteriore GPF-back', 'ab GPF-Back-Frontteil', 'depuis la section avant GPF-back', 'from GPF-back front section')],
  [/\bto sport\s?exhaust\b/gi, T('verso lo scarico sportivo', 'zum Sportauspuff', "vers l'échappement sport", 'to sports exhaust')],
  [/\breplaces (?:the )?original front[- ]silencer\b/gi, T('sostituisce il silenziatore anteriore originale', 'ersetzt den originalen Vorschalldämpfer', "remplace le silencieux avant d'origine", 'replaces the original front silencer')],
  [/\breplaces (?:the )?original cat[- ]back[- ]section\b/gi, T('sostituisce la sezione cat-back originale', 'ersetzt den originalen Cat-Back-Teil', "remplace la section cat-back d'origine", 'replaces the original cat-back section')],
  [/\bsport catalytic conver[ts]or\b/gi, T('catalizzatore sportivo', 'Sportkatalysator', 'catalyseur sport', 'sports catalytic converter')],
  [/\bABS rear diffus[eo]r\b/gi, T('diffusore posteriore in ABS', 'ABS-Heckdiffusor', 'diffuseur arrière en ABS', 'ABS rear diffuser')],
  [/\brear diffus[eo]r\b/gi, T('diffusore posteriore', 'Heckdiffusor', 'diffuseur arrière', 'rear diffuser')],
  [/\bdiffus[eo]r\b/gi, T('diffusore', 'Diffusor', 'diffuseur', 'diffuser')],
  [/\bright side\b/gi, T('lato destro', 'rechte Seite', 'côté droit', 'right side')],
  [/\bleft side\b/gi, T('lato sinistro', 'linke Seite', 'côté gauche', 'left side')],
  [/\bLHD\b/g, T('(guida a sinistra)', '(Linkslenker)', '(conduite à gauche)', '(LHD)')],
  [/\s&\s/g, T(' e ', ' und ', ' et ', ' & ')],
  [/\bY-(?:tube|pipe)\b/gi, T('tubo a Y', 'Y-Rohr', 'tube en Y', 'Y-pipe')],
  [/\bfront ?pipe\b/gi, T('tubo anteriore', 'Frontrohr', 'tube avant', 'front pipe')],
  [/\bblack tail\s?pipes\b/gi, T('terminali neri', 'schwarze Endrohre', 'embouts noirs', 'black tailpipes')],
  [/\bshort\b/gi, T('corto', 'kurz', 'court', 'short')],
  [/\bconsisting of\b/gi, T('composto da', 'bestehend aus', 'composé de', 'consisting of')],
  [/\bfor mounting of the sport exhaust\b/gi, T('per il montaggio dello scarico sportivo', 'für die Montage des Sportauspuffs', "pour le montage de l'échappement sport", 'for mounting the sports exhaust')],
  [/\b(?:OPT\s+)?GT\s+Tail\s?pipe\s+Set\b/gi, T('set di terminali GT', 'GT-Endrohrset', "kit d'embouts GT", 'GT tailpipe set')],
  [/\b(?:OPT\s+)?Tail\s?pipe\s+Set\b|\bTail pipe set\b|\bTailpipe set\b/gi, T('set di terminali', 'Endrohrset', "kit d'embouts", 'tailpipe set')],
  [/\b(?:OPT\s+)?GT\s+Tail\s?pipes?\b/gi, T('terminale GT', 'GT-Endrohr', 'embout GT', 'GT tailpipe')],
  [/\b(?:OPT\s+)?Tail\s?pipes\b/gi, T('terminali', 'Endrohre', 'embouts', 'tailpipes')],
  [/\b(?:OPT\s+)?Tail\s?pipe\b/gi, T('terminale', 'Endrohr', 'embout', 'tailpipe')],
  [/\bAdaptor for mounting\b/gi, T('adattatore per il montaggio', 'Montageadapter', 'adaptateur de montage', 'adaptor for mounting')],
  [/\bAdaptor\b/gi, T('adattatore', 'Adapter', 'adaptateur', 'adaptor')],
  [/\bDistance tube\b/gi, T('tubo distanziale', 'Distanzrohr', "tube d'écartement", 'distance tube')],
  // tubi sostitutivi (prima dei silenziatori, sennò "front silencer" viene tradotto da solo)
  [/\bsecondary[- ]cat[- ]back section\b/gi, T('sezione cat-back secondaria', 'sekundärer Cat-Back-Teil', 'section cat-back secondaire', 'secondary cat-back section')],
  [/\bsecondary cat replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo del catalizzatore secondario', 'Nachkat-Ersatzrohr', 'tube de remplacement du catalyseur secondaire', 'secondary cat replacement tube')],
  [/\bGPF[- ]replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo del GPF', 'GPF-Ersatzrohr', 'tube de remplacement du GPF', 'GPF replacement tube')],
  [/\bGPF replacement section\b|\bGPF replacement\b/gi, T('sostituisce il GPF', 'GPF-Ersatz', 'remplacement du GPF', 'GPF replacement')],
  [/\bfront[- ]silencer replacement(?: (?:tube|pipe))?\b/gi, T('tubo sostitutivo del silenziatore anteriore', 'Vorschalldämpfer-Ersatzrohr', 'tube de remplacement du silencieux avant', 'front silencer replacement tube')],
  [/\b(?:middle|mid|cent(?:er|re)) silencer replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo del silenziatore centrale', 'Mittelschalldämpfer-Ersatzrohr', 'tube de remplacement du silencieux central', 'middle silencer replacement tube')],
  [/\bcent(?:er|re) section replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo della sezione centrale', 'Mittelteil-Ersatzrohr', 'tube de remplacement de la section centrale', 'center section replacement tube')],
  [/\bfront[- ]section replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo della sezione anteriore', 'Frontteil-Ersatzrohr', 'tube de remplacement de la section avant', 'front section replacement tube')],
  [/\bsport exhaust replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo dello scarico sportivo', 'Sportauspuff-Ersatzrohr', "tube de remplacement de l'échappement sport", 'sports exhaust replacement tube')],
  [/\b(?:silencer|muffler) replacement (?:tube|pipe)\b/gi, T('tubo sostitutivo del silenziatore', 'Schalldämpfer-Ersatzrohr', 'tube de remplacement du silencieux', 'silencer replacement tube')],
  [/\bsection replacement\b/gi, T('sezione sostitutiva', 'Ersatzteil', 'section de remplacement', 'replacement section')],
  [/\breplacement (?:tube|pipe)\b/gi, T('tubo sostitutivo', 'Ersatzrohr', 'tube de remplacement', 'replacement tube')],
  [/\bRacing\s+Sport\s+Silencer\b/gi, T('silenziatore sportivo Racing', 'Racing-Sportschalldämpfer', 'silencieux sport Racing', 'Racing sport silencer')],
  [/\bSport\s+Silencer\b/gi, T('silenziatore sportivo', 'Sportschalldämpfer', 'silencieux sport', 'sport silencer')],
  [/\bRear\s+Silencer\b/gi, T('silenziatore posteriore', 'Endschalldämpfer', 'silencieux arrière', 'rear silencer')],
  [/\bFront[- ]silencer\b/gi, T('silenziatore anteriore', 'Vorschalldämpfer', 'silencieux avant', 'front silencer')],
  [/\b(?:Middle|Mid|Center|Centre)\s+Silencer\b/gi, T('silenziatore centrale', 'Mittelschalldämpfer', 'silencieux central', 'middle silencer')],
  [/\bSilencer\b|\bMuffler\b/gi, T('silenziatore', 'Schalldämpfer', 'silencieux', 'silencer')],
  [/\bSport\s*exhaust system\b/gi, T('impianto di scarico sportivo', 'Sportauspuffanlage', "système d'échappement sport", 'sports exhaust system')],
  [/\bSport\s*exhausts\b/gi, T('scarichi sportivi', 'Sportauspuffe', 'échappements sport', 'sports exhausts')],
  [/\bSport\s*exhaust\b|\bSportexhaust\b/gi, T('scarico sportivo', 'Sportauspuff', 'échappement sport', 'sports exhaust')],
  [/\bExhaust\b/gi, T('scarico', 'Auspuff', 'échappement', 'exhaust')],
  [/\bSet of outlet tubes\b/gi, T('set di tubi di uscita', 'Satz Auslassrohre', 'jeu de tubes de sortie', 'set of outlet tubes')],
  [/\bOutlet tubes?\b/gi, T('tubi di uscita', 'Auslassrohre', 'tubes de sortie', 'outlet tubes')],
  [/\bConnection tube package\b/gi, T('kit tubi di raccordo', 'Verbindungsrohr-Paket', 'kit de tubes de raccordement', 'connection tube package')],
  [/\bConnection tubes\b/gi, T('tubi di raccordo', 'Verbindungsrohre', 'tubes de raccordement', 'connection tubes')],
  [/\bCon+onnection tube\b|\bConnection tube\b/gi, T('tubo di raccordo', 'Verbindungsrohr', 'tube de raccordement', 'connection tube')],
  [/\bintermediate pipe\b/gi, T('tubo intermedio', 'Zwischenrohr', 'tube intermédiaire', 'intermediate pipe')],
  [/\bspherical connection\b/gi, T('raccordo sferico', 'Kugelverbindung', 'raccord sphérique', 'spherical connection')],
  [/\bDecat pipe\b/gi, T('tubo decat', 'Decat-Rohr', 'tube décata', 'decat pipe')],
  [/\bDownpipe\b/gi, T('downpipe', 'Downpipe', 'downpipe', 'downpipe')],
  [/\bGPF[- ]back[- ]front section\b|\bGPF-Back Front Section\b/gi, T('sezione anteriore GPF-back', 'GPF-Back-Frontteil', 'section avant GPF-back', 'GPF-back front section')],
  [/\bGPF[- ]back[- ]section\b/gi, T('sezione GPF-back', 'GPF-Back-Teil', 'section GPF-back', 'GPF-back section')],
  [/\bcat[- ]?back[- ]front section\b/gi, T('sezione anteriore cat-back', 'Cat-Back-Frontteil', 'section avant cat-back', 'cat-back front section')],
  [/\bcat[- ]?back[- ]section\b/gi, T('sezione cat-back', 'Cat-Back-Teil', 'section cat-back', 'cat-back section')],
  [/\bcat[- ]?back[- ]system\b/gi, T('impianto cat-back', 'Cat-Back-Anlage', 'système cat-back', 'cat-back system')],
  [/\bGPF[- ]?back[- ]system\b/gi, T('impianto GPF-back', 'GPF-Back-Anlage', 'système GPF-back', 'GPF-back system')],
  [/\baxle[- ]back[- ]system\b/gi, T('impianto axle-back', 'Axle-Back-Anlage', 'système axle-back', 'axle-back system')],
  [/\bfront[- ]section\b/gi, T('sezione anteriore', 'Frontteil', 'section avant', 'front section')],
  [/\bcenter section\b|\bcentre section\b/gi, T('sezione centrale', 'Mittelteil', 'section centrale', 'center section')],
  [/\bSound Controller\b/g, T('Sound Controller', 'Sound Controller', 'Sound Controller', 'Sound Controller')],
  [/\bmanual valve control system\b/gi, T('sistema manuale di controllo delle valvole', 'manueller Klappensteuerung', 'système de commande manuelle des valves', 'manual valve control system')],
  [/\bvalve control system\b/gi, T('sistema di controllo delle valvole', 'Klappensteuerung', 'système de commande des valves', 'valve control system')],
  [/\bintegrated valves\b/gi, T('valvole integrate', 'integrierten Klappen', 'valves intégrées', 'integrated valves')],
  [/\bintegrated valve\b/gi, T('valvola integrata', 'integrierter Klappe', 'valve intégrée', 'integrated valve')],
  [/\belectric valves\b/gi, T('valvole elettriche', 'elektrischen Klappen', 'valves électriques', 'electric valves')],
  [/\bvalves\b/gi, T('valvole', 'Klappen', 'valves', 'valves')],
  [/\bvalve\b/gi, T('valvola', 'Klappe', 'valve', 'valve')],
  [/\bmanual\b/gi, T('manuale', 'manuell', 'manuel', 'manual')],
  [/\babsorption principle\b/gi, T('principio ad assorbimento', 'Absorptionsprinzip', "principe d'absorption", 'absorption principle')],
  [/\bNon[- ]resonated\b/gi, T('senza risonatore', 'ohne Resonator', 'sans résonateur', 'non-resonated')],
  [/\bResonated\b/gi, T('con risonatore', 'mit Resonator', 'avec résonateur', 'resonated')],
  [/\breplaces original\b/gi, T("sostituisce l'originale", 'ersetzt das Original', "remplace l'original", 'replaces original')],
  [/\bfor mounting\b/gi, T('per il montaggio', 'für die Montage', 'pour le montage', 'for mounting')],
  [/\bL\/R System\b/gi, T('sistema sx/dx', 'L/R-System', 'système G/D', 'L/R system')],
  [/\bL\/R\b/g, T('sx/dx', 'L/R', 'G/D', 'L/R')],
  [/\bleft and\b/gi, T('sinistro e', 'links und', 'gauche et', 'left and')],
  [/\bleft\b/gi, T('sinistro', 'links', 'gauche', 'left')],
  [/\bright\b/gi, T('destro', 'rechts', 'droit', 'right')],
  [/\bcentered\b/gi, T('centrale', 'mittig', 'central', 'centered')],
  [/\bwithout\b/gi, T('senza', 'ohne', 'sans', 'without')],
  [/\bwith\b/gi, T('con', 'mit', 'avec', 'with')],
  [/\bincl\b\.?/gi, T('incl.', 'inkl.', 'incl.', 'incl.')],
  [/\bEC[- ]approved\b/g, T('con omologazione CE', 'mit EG-Genehmigung', 'homologué CE', 'EC approved')],
  [/\bEC approval\b|\bEC\b/g, T('omologazione CE', 'EG-Genehmigung', 'homologation CE', 'EC approval')],
  [/\bReplacement\b/gi, T('sostitutivo', 'Ersatz', 'de remplacement', 'replacement')],
  [/\bsection\b/gi, T('sezione', 'Teil', 'section', 'section')],
  [/\btubes\b/gi, T('tubi', 'Rohre', 'tubes', 'tubes')],
  [/\btube\b|\bpipe\b/gi, T('tubo', 'Rohr', 'tube', 'tube')],
  [/\bfront\b/gi, T('anteriore', 'vorne', 'avant', 'front')],
  [/\brear\b/gi, T('posteriore', 'hinten', 'arrière', 'rear')],
  [/\bsystem\b/gi, T('impianto', 'Anlage', 'système', 'system')],
  [/\bfrom\b/gi, T('da', 'ab', 'depuis', 'from')],
  [/\bto\b/gi, T('verso', 'zum', 'vers', 'to')],
  [/\bfor\b/gi, T('per', 'für', 'pour', 'for')],
  [/\band\b/gi, T('e', 'und', 'et', 'and')],
  [/\bRACING\b/g, T('Racing', 'Racing', 'Racing', 'Racing')],
  [/\bOPT\b/g, T('', '', '', '')],
  [/\bGT\b/g, T('GT', 'GT', 'GT', 'GT')],
  [/\bPart\b/gi, T('Ricambio', 'Teil', 'Pièce', 'Part')],
  [/\bPowerSound\b/g, T('PowerSound', 'PowerSound', 'PowerSound', 'PowerSound')]
];
/** parole inglesi rimaste dopo la traduzione → avviso */
const INGLESE = /\b(?:and|with|without|for|the|of|tube|pipe|silencer|exhaust|tailpipe|section|piece|left|right|rear|front|replacement|mounting|consisting|approved|from|to|instead|original|side|models|on|system)\b|[äöüß]|\b(?:mit|und|zur|auf)\b/i;
/** errori di battitura e voci in tedesco del listino → inglese, prima della traduzione */
const NORM_PW = [
  [/Tailpipe Set, chromailpipe, chromeded/i, 'Tailpipe Set, chromed'],
  [/\bCatback\b/g, 'Cat-back'], [/\bstainles\b/gi, 'stainless'], [/\bCononnection\b/gi, 'Connection'],
  [/\bexhaut\b/gi, 'exhaust'], [/\bTailpie\b/gi, 'Tailpipe'],
  [/^OPT\s+/i, ''],
  [/\btip\(s\)/gi, 'tail pipes'],
  [/^Tailpipe (\d) Set$/i, '$1-Piece Tailpipe Set'],
  [/^Sportschalldämpfer mit li\/re je 1 Endrohr$/i, 'Sport silencer with 1 tail pipe left and 1 tail pipe right'],
  [/^Sportschalldämpfer mit (\d) Endrohren (.+?) schräg$/i, 'Sport silencer with $1 tail pipes $2, angled'],
  [/^Sportschalldämpfer$/i, 'Sport silencer'],
  [/^Adapter zur Montage auf Modelle mit (.+)$/i, 'Adaptor for mounting on models with $1'],
  [/^Cat-Back-Anlage links\/rechts$/i, 'Cat-back system L/R'],
  [/^OPF-Back-Anlage$/i, 'OPF-back system'],
  [/\bCat-Back-Ersatzrohr\b/i, 'Cat-back replacement tube']
];
/** qualificatori in testa al nome ("Non-resonated RACING cat-back section"): in it/fr vanno dopo il nome */
const MOD_PW = [
  ['res', /^non[- ]?resonated\b[,\s-]*/i, T('senza risonatore', 'ohne Resonator', 'sans résonateur', 'non-resonated')],
  ['res', /^resonated\b[,\s-]*/i, T('con risonatore', 'mit Resonator', 'avec résonateur', 'resonated')],
  ['rac', /^racing\b[,\s-]*/i, T('Racing', 'Racing', 'Racing', 'Racing')],
  ['rac', /^power\s?sound\b[,\s-]*/i, T('PowerSound', 'PowerSound', 'PowerSound', 'PowerSound')],
  ['rac', /^universal\b[,\s-]*/i, T('universale', 'Universal', 'universel', 'universal')],
  ['mat', /^stainless?\s+steel\b[,\s-]*/i, T('in acciaio inox', 'Edelstahl', 'en acier inoxydable', 'stainless steel')],
  ['mat', /^titanium\b[,\s-]*/i, T('in titanio', 'Titan', 'en titane', 'titanium')],
  ['mat', /^carbon\b(?!\s+race)[,\s-]*/i, T('in carbonio', 'Carbon', 'en carbone', 'carbon')],
  ['typ', /^cat[- ]?back\b[\s-]*/i, T('cat-back', 'Cat-Back', 'cat-back', 'cat-back')],
  ['typ', /^GPF[- ]?back\b[\s-]*/i, T('GPF-back', 'GPF-Back', 'GPF-back', 'GPF-back')],
  ['typ', /^OPF[- ]?back\b[\s-]*/i, T('OPF-back', 'OPF-Back', 'OPF-back', 'OPF-back')],
  ['typ', /^axle[- ]?back\b[\s-]*/i, T('axle-back', 'Axle-Back', 'axle-back', 'axle-back')],
  ['typ', /^downpipe[- ]back\b[\s-]*/i, T('downpipe-back', 'Downpipe-Back', 'downpipe-back', 'downpipe-back')],
  ['typ', /^GPF\b(?![- ]?(?:back|replacement))[\s-]*/i, T('GPF', 'GPF', 'GPF', 'GPF')]
];
/** dove finisce il nome vero e proprio (dopo vengono dettagli: ", EC", " (…)", " with …") */
const FINE_TESTA = /,|\s\(|\s\/\s|\s(?:incl\b|with\b|without\b|for\b|instead of\b|replaces\b|from\b|to\b|consisting\b|on\b|EC\b|LHD\b|L\/R\b|\d)/i;
const MAT_PEZZI = { titanium: T('in titanio', 'Titan-', 'en titane', 'titanium '), carbon: T('in carbonio', 'Carbon-', 'en carbone', 'carbon '), 'black chrome': T('in cromo nero', 'Schwarzchrom-', 'chrome noir', 'black chrome ') };
/** sostituzioni frase per frase (senza ritocchi finali) */
function frasePW(t, l) {
  // "4-Piece Titanium OPT Tailpipes" → numero di pezzi + materiale
  t = t.replace(/\b(\d)[- ]Piece\s+((?:OPT\s+|GT\s+|Titanium\s+|Carbon\s+|Black chrome\s+)*)Tail\s?pipes?(?:\s+Set)?\b/gi, (m, n, agg) => {
    const a = agg.replace(/\bOPT\b/gi, '').trim().toLowerCase();
    const gt = /\bgt\b/.test(a), mk = Object.keys(MAT_PEZZI).find(k => a.includes(k)), mat = mk ? MAT_PEZZI[mk] : null;
    return {
      it: `set di ${n} terminali${gt ? ' GT' : ''}${mat ? ' ' + mat.it : ''}`,
      de: `${n}-teiliges ${gt ? 'GT-' : ''}${mat ? mat.de : ''}Endrohrset`,
      fr: `kit de ${n} embouts${gt ? ' GT' : ''}${mat ? ' ' + mat.fr : ''}`,
      en: `${n}-piece ${gt ? 'GT ' : ''}${mat ? mat.en : ''}tailpipe set`
    }[l];
  });
  t = t.replace(/\b(\d)\s?x?\s+tail\s?pipes?\b/gi, (m, n) => (n === '1'
    ? { it: '1 terminale', de: '1 Endrohr', fr: '1 embout', en: '1 tailpipe' }
    : { it: `${n} terminali`, de: `${n} Endrohre`, fr: `${n} embouts`, en: `${n} tailpipes` })[l]);
  for (const [re, w] of FRASI_PW) if (w) t = t.replace(re, w[l]);
  return t;
}
/** accordo degli aggettivi coi terminali al plurale ("Set di terminali, obliqui, cromati") e "in" davanti ai materiali */
function concorda(t, l) {
  if (l === 'it') {
    if (/^(?:set di (?:\d+ )?terminali|terminali|\d+ terminali)/i.test(t)) {
      t = t.replace(/(?<!titanio )\b(obliqu|cromat|spazzolat|satinat|verniciat)o\b/g, '$1i').replace(/(?<!titanio |cromo )\bnero\b/g, 'neri');
    }
    if (/^(?:set di (?:\d+ )?terminali|terminali?|\d+ terminali?)/i.test(t)) {
      t = t.replace(/(?<!\bin |\bdi )\b(carbonio|titanio|acciaio inox)\b/g, 'in $1');
    }
  } else if (l === 'fr') {
    if (/^(?:kit (?:de \d+ embouts|d'embouts)|embouts|\d+ embouts)/i.test(t)) {
      t = t.replace(/(?<!titane )\b(biseauté|chromé|brossé|satiné|gravé|peint)(?![a-zé])/g, '$1s').replace(/(?<!titane |chrome )\bnoir\b(?!s)/g, 'noirs');
    }
    if (/^(?:kit (?:de \d+ embouts|d'embouts)|embouts?|\d+ embouts?)/i.test(t)) {
      t = t.replace(/(?<!\ben |\bd'|\bde )\b(carbone|titane|acier inoxydable)\b/g, 'en $1');
    }
  }
  return t;
}
/** frase inglese di un componente → { it, de, fr, en, ignoto } (ignoto: rimaste parole inglesi o tedesche) */
export function traduciComponente(s) {
  let src = pulito(s);
  for (const [re, w] of NORM_PW) src = src.replace(re, w);
  // qualificatori in testa
  const mods = [];
  let rest = src;
  if (!/^\d/.test(rest)) {
    for (let trovato = true; trovato;) {
      trovato = false;
      for (const m of MOD_PW) {
        const x = rest.match(m[1]);
        if (x && rest.length > x[0].length) { mods.push(m); rest = rest.slice(x[0].length); trovato = true; break; }
      }
    }
  }
  let testa = rest, coda = '';
  const i = rest.search(FINE_TESTA);
  if (i > 0) { testa = rest.slice(0, i); coda = rest.slice(i); }
  const usaMod = mods.length && testa && !/^\d/.test(testa);
  const out = {};
  for (const l of L4) {
    let t;
    if (usaMod) {
      const h = frasePW(testa, l).trim();
      const g = k => mods.filter(m => m[0] === k).map(m => m[2][l]);
      let base;
      if (l === 'de') { const pre = mods.filter(m => m[0] !== 'res').map(m => m[2].de); base = [pre.length ? `${pre.join('-')}-${h}` : h, ...g('res')].join(' '); }
      else if (l === 'en') base = [...mods.map(m => m[2].en), h].join(' ');
      else base = [h, ...g('typ'), ...g('rac'), ...g('mat'), ...g('res')].join(' ');
      t = base + frasePW(coda, l);
    } else t = frasePW(src, l);
    t = t.replace(/(\d)\s*mm\b/g, '$1 mm').replace(/\s+,/g, ',').replace(/,\s*$/, '').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
    t = concorda(t.charAt(0).toLowerCase() + t.slice(1), l);
    out[l] = t.charAt(0).toUpperCase() + t.slice(1);
  }
  const ignoto = INGLESE.test(out.it.replace(/Sound Controller|PowerSound|Power Sound|Street Race|Carbon Race|Racing|quad flow/gi, ''));
  return { ...out, ignoto };
}
/** configurazione di un impianto ("Racing + Rear Silencer | 2x 102mm Black Chrome Straight Cut Tips | Sound Controller") */
const PEZZI_CONFIG = [
  [/^Racing Sport Silencer$/i, T('silenziatore sportivo Racing', 'Racing-Sportschalldämpfer', 'silencieux sport Racing', 'Racing sport silencer')],
  [/^Sport Silencer$/i, T('silenziatore sportivo', 'Sportschalldämpfer', 'silencieux sport', 'sport silencer')],
  [/^Racing Rear Silencer$/i, T('silenziatore posteriore Racing', 'Racing-Endschalldämpfer', 'silencieux arrière Racing', 'Racing rear silencer')],
  [/^Rear Silencer$/i, T('silenziatore posteriore', 'Endschalldämpfer', 'silencieux arrière', 'rear silencer')],
  [/^(?:Centered|Mid|Middle|Center) Silencer$/i, T('silenziatore centrale', 'Mittelschalldämpfer', 'silencieux central', 'middle silencer')],
  [/^Non[- ]Resonated$/i, T('senza risonatore', 'ohne Resonator', 'sans résonateur', 'non-resonated')],
  [/^Resonated$/i, T('con risonatore', 'mit Resonator', 'avec résonateur', 'resonated')],
  [/^Racing$/i, T('Racing', 'Racing', 'Racing', 'Racing')],
  [/^Sound Controller$/i, T('Sound Controller', 'Sound Controller', 'Sound Controller', 'Sound Controller')],
  [/^Sport Exhaust$/i, T('scarico sportivo', 'Sportauspuff', 'échappement sport', 'sports exhaust')],
  [/^Sport Valve Exhaust$/i, T('scarico sportivo con valvole', 'Sportauspuff mit Klappen', 'échappement sport à valves', 'sports exhaust with valves')],
  [/^Cat[- ]Back$/i, T('cat-back', 'Cat-Back', 'cat-back', 'cat-back')],
  [/^GPF[- ]Back$/i, T('GPF-back', 'GPF-Back', 'GPF-back', 'GPF-back')],
  [/^GPF[- ]Back Front Section$/i, T('sezione anteriore GPF-back', 'GPF-Back-Frontteil', 'section avant GPF-back', 'GPF-back front section')],
  [/^Front Section$/i, T('sezione anteriore', 'Frontteil', 'section avant', 'front section')],
  [/^Connection Tubes?$/i, T('tubo di raccordo', 'Verbindungsrohr', 'tube de raccordement', 'connection tube')],
  [/^Outlet Tubes?$/i, T('tubi di uscita', 'Auslassrohre', 'tubes de sortie', 'outlet tubes')],
  [/^Decat Pipe$/i, T('tubo decat', 'Decat-Rohr', 'tube décata', 'decat pipe')],
  [/^Standard Tips?$/i, T('terminali standard', 'Standard-Endrohre', 'embouts standard', 'standard tips')],
  [/^Downpipe$/i, T('downpipe', 'Downpipe', 'downpipe', 'downpipe')]
];
const FIN_TIPS = [
  [/^Chrome Rolled Edge$/i, T('cromati, bordo arrotolato', 'verchromt, gerollter Rand', 'chromés, bord roulé', 'chrome, rolled edge')],
  [/^Black Chrome Rolled Edge$/i, T('cromo nero, bordo arrotolato', 'Schwarzchrom, gerollter Rand', 'chrome noir, bord roulé', 'black chrome, rolled edge')],
  [/^Street Race Chrome$/i, T('Street Race cromati', 'Street Race verchromt', 'Street Race chromés', 'Street Race chrome')],
  [/^Street Race Black Chrome$/i, T('Street Race cromo nero', 'Street Race Schwarzchrom', 'Street Race chrome noir', 'Street Race black chrome')],
  [/^Street Race(?: Carbon)?$/i, null],
  [/^Titanium Brushed$/i, T('in titanio spazzolato', 'Titan gebürstet', 'en titane brossé', 'brushed titanium')],
  [/^Titanium Black$/i, T('in titanio nero', 'Titan schwarz', 'en titane noir', 'black titanium')],
  [/^Titanium$/i, T('in titanio', 'Titan', 'en titane', 'titanium')],
  [/^Chrome Straight Cut$/i, T('cromati, taglio dritto', 'verchromt, gerade geschnitten', 'chromés, coupe droite', 'chrome, straight cut')],
  [/^Black Chrome Straight Cut$/i, T('cromo nero, taglio dritto', 'Schwarzchrom, gerade geschnitten', 'chrome noir, coupe droite', 'black chrome, straight cut')],
  [/^Carbon Race$/i, T('Carbon Race', 'Carbon Race', 'Carbon Race', 'Carbon Race')],
  [/^Full Carbon$/i, T('interamente in carbonio', 'Voll-Carbon', 'tout carbone', 'full carbon')],
  [/^Carbon Angled$/i, T('in carbonio, obliqui', 'Carbon, schräg', 'en carbone, biseautés', 'carbon, angled')],
  [/^Carbon$/i, T('in carbonio', 'Carbon', 'en carbone', 'carbon')],
  [/^Chrome R[- ]Logo$/i, T('cromati con logo R', 'verchromt mit R-Logo', 'chromés avec logo R', 'chrome with R logo')],
  [/^Chrome Engraved$/i, T('cromati con incisione', 'verchromt, graviert', 'chromés, gravés', 'chrome, engraved')],
  [/^Black Chrome Engraved$/i, T('cromo nero con incisione', 'Schwarzchrom, graviert', 'chrome noir, gravés', 'black chrome, engraved')],
  [/^GT Titanium Scotched$/i, T('GT in titanio satinato', 'GT Titan satiniert', 'GT en titane satiné', 'GT scotched titanium')],
  [/^GT Black$/i, T('GT neri', 'GT schwarz', 'GT noirs', 'GT black')],
  [/^GT$/i, T('GT', 'GT', 'GT', 'GT')],
  [/^Chrome$/i, T('cromati', 'verchromt', 'chromés', 'chrome')],
  [/^Black Chrome$/i, T('cromo nero', 'Schwarzchrom', 'chrome noir', 'black chrome')],
  [/^Black$/i, T('neri', 'schwarz', 'noirs', 'black')],
  [/^Carbon Set$/i, T('in carbonio', 'Carbon', 'en carbone', 'carbon')],
  [/^Stainless Steel$/i, T('in acciaio inox', 'Edelstahl', 'en acier inoxydable', 'stainless steel')]
];
/** "2x 102mm Black Chrome Straight Cut Tips (#2)" → testo in 4 lingue; null se non è un gruppo di terminali */
function terminaliConfig(p) {
  const m = p.match(/^(\d)x\s*(?:(\d+(?:x\d+)?)\s*mm\s+)?(.*?)\s*Tips?\s*(?:\(#\d+\))?$/i);
  if (!m) return null;
  const n = m[1], d = m[2], fin = m[3].trim();
  let tf = null;
  for (const [re, w] of FIN_TIPS) if (re.test(fin)) { tf = w || stesso(fin); break; }
  if (!tf && fin) return { ...stesso(p), ignoto: true };
  const dia = d ? (d.includes('x') ? ` ${d.replace('x', '×')} mm` : ` Ø ${d} mm`) : '';
  return {
    it: `${n === '1' ? '1 terminale' : `${n} terminali`}${dia}${tf ? ' ' + tf.it : ''}`,
    de: `${n} ${n === '1' ? 'Endrohr' : 'Endrohre'}${dia}${tf ? ' ' + tf.de : ''}`,
    fr: `${n} ${n === '1' ? 'embout' : 'embouts'}${dia}${tf ? ' ' + tf.fr : ''}`,
    en: `${n}${dia}${tf ? ' ' + tf.en : ''} ${n === '1' ? 'tip' : 'tips'}`
  };
}
/** configurazione (coda della descrizione) → { it, de, fr, en, ignoti: [] } */
export function traduciConfig(s) {
  const pezzi = pulito(s).split(/\s*\|\s*/).filter(Boolean);
  const out = { it: [], de: [], fr: [], en: [] }, ignoti = [];
  for (const blocco of pezzi) {
    const parti = blocco.split(/\s+\+\s+/);
    const tr = { it: [], de: [], fr: [], en: [] };
    for (const p of parti) {
      const tt = terminaliConfig(p.trim());
      if (tt) { if (tt.ignoto) ignoti.push(p); for (const l of L4) tr[l].push(tt[l]); continue; }
      const hit = PEZZI_CONFIG.find(([re]) => re.test(p.trim()));
      if (hit) for (const l of L4) tr[l].push(hit[1][l]);
      else { const c = traduciComponente(p); if (c.ignoto) ignoti.push(p); for (const l of L4) tr[l].push(l === 'de' ? c[l] : c[l].charAt(0).toLowerCase() + c[l].slice(1)); }
    }
    for (const l of L4) out[l].push(tr[l].join(' + '));
  }
  return { ...per4(l => out[l].join(' · ')), ignoti };
}
