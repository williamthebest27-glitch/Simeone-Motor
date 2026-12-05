#!/usr/bin/env node
/* ============================================================
   IMPORT LISTINI FORNITORI (cerchi e assetti), in quattro lingue.

   Uso:
     npm run import:listini -- wf    "<WF WHEELS PARTLIST.xlsx>"  [--dry-run]
     npm run import:listini -- brock "<Brock RC ….xlsx>"          [--dry-run]
     npm run import:listini -- mam   "<IT Imperial … Liste.XLSX>" [--dry-run]
     npm run import:listini -- mts   "<database_DE_*.csv>" …      [--dry-run]
     npm run import:listini -- traduzioni-cerchi                   [--dry-run]

   Regole comuni:
     • un prodotto per modello + finitura (cerchi) o per codice base
       (assetti); misure, versioni e assi diventano varianti;
     • doppioni: file identici saltati, righe identiche unite, codici
       ripetuti con dati diversi resi univoci (con avviso), codici già
       presenti in un altro prodotto del catalogo mai sovrascritti;
     • testi generati in italiano, tedesco, francese e inglese;
     • prodotti pubblicati anche senza foto (il sito mostra il
       segnaposto col logo); le foto si aggiungono dal pannello;
     • rilanciarlo è sicuro: i prodotti già importati (import_key)
       mantengono testi e stato; si aggiornano prezzi e dati tecnici
       delle varianti e le compatibilità, si aggiungono le varianti
       nuove, e si completano le traduzioni mancanti.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { readXlsxObjects } from './lib/xlsx.mjs';
import {
  ALTRE, FINITURE, COLORI, finituraIn, coloreIn, descrizioneCerchio, NOTE_VARIANTE,
  CARROZZERIE, TRAZIONI, ALIMENTAZIONI
} from './lib/lingue.mjs';

const args = process.argv.slice(2);
const tipo = args[0];
const files = args.slice(1).filter(a => !a.startsWith('--'));
const DRY = args.includes('--dry-run');
const TIPI = ['wf', 'brock', 'mam', 'mts', 'traduzioni-cerchi'];
if (!TIPI.includes(tipo) || (tipo !== 'traduzioni-cerchi' && !files.length)) {
  console.error(`Uso: npm run import:listini -- <${TIPI.join('|')}> "<file>" … [--dry-run]`);
  process.exit(1);
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if ((!DRY || tipo === 'traduzioni-cerchi') && (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)) {
  console.error('Mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (file .env.local).');
  process.exit(1);
}

/* ---------- utilità ---------- */
const avvisi = [];
const avvisa = (k, msg) => avvisi.push(`${k}: ${msg}`);
const num = s => {
  if (s == null || String(s).trim() === '' || String(s).trim() === '-') return null;
  const n = Number(String(s).replace(',', '.').replace(/[^\d.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const fmt = n => (n == null ? '' : String(Math.round(n * 100) / 100));
const slugify = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/×/g, 'x').replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 150).replace(/-+$/, '');
const titleCase = s => String(s).toLowerCase().replace(/(^|[\s\-+/(])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
const SI = { it: 'Sì', de: 'Ja', fr: 'Oui', en: 'Yes' };
const NO = { it: 'No', de: 'Nein', fr: 'Non', en: 'No' };
const siNo = v => /^(ja|ya|yes|1|true)$/i.test(String(v).trim()) ? SI : /^(nein|no|0|false)$/i.test(String(v).trim()) ? NO : null;
const md5 = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');

/** traduzioni di un prodotto a partire da campi { it, de, fr, en } */
function tradotto(campi) {
  const out = {};
  for (const l of ALTRE) {
    const t = {};
    for (const [k, v] of Object.entries(campi)) {
      if (v == null) continue;
      if (k === 'attributes' || k === 'specs') { if (v[l] && (Array.isArray(v[l]) ? v[l].length : Object.keys(v[l]).length)) t[k] = v[l]; }
      else if (v[l]) t[k] = v[l];
    }
    if (Object.keys(t).length) out[l] = t;
  }
  return out;
}

/** etichette tecniche nelle quattro lingue */
const ET = {
  tecnologia: { it: 'Tecnologia', de: 'Technologie', fr: 'Technologie', en: 'Technology' },
  inverno: { it: 'Adatto all\'uso invernale', de: 'Wintertauglich', fr: 'Compatible hiver', en: 'Winter-proof' },
  tuv: { it: 'Certificato TÜV', de: 'TÜV-Gutachten', fr: 'Certificat TÜV', en: 'TÜV certificate' },
  piastreAnt: { it: 'Piastre di campanatura anteriori incluse', de: 'Sturzplatten vorne enthalten', fr: 'Coupelles de carrossage avant incluses', en: 'Front camber plates included' },
  piastrePost: { it: 'Piastre di campanatura posteriori incluse', de: 'Sturzplatten hinten enthalten', fr: 'Coupelles de carrossage arrière incluses', en: 'Rear camber plates included' },
  regAnt: { it: 'Regolazione aggiuntiva anteriore', de: 'Zusätzliche Verstellung vorne', fr: 'Réglage supplémentaire avant', en: 'Additional front adjustment' },
  regPost: { it: 'Regolazione aggiuntiva posteriore', de: 'Zusätzliche Verstellung hinten', fr: 'Réglage supplémentaire arrière', en: 'Additional rear adjustment' },
  asse: { it: 'Asse', de: 'Achse', fr: 'Essieu', en: 'Axle' },
  ribAgg: { it: 'Ribassamento aggiuntivo', de: 'Zusätzliche Tieferlegung', fr: 'Rabaissement supplémentaire', en: 'Additional lowering' },
  campanatura: { it: 'Regolazione campanatura', de: 'Sturzeinstellung', fr: 'Réglage du carrossage', en: 'Camber adjustment' },
  incidenza: { it: 'Regolazione incidenza', de: 'Nachlaufeinstellung', fr: 'Réglage de la chasse', en: 'Caster adjustment' },
  oem: { it: 'Per ammortizzatori di serie', de: 'Für Serienfahrwerk', fr: 'Pour amortisseurs d\'origine', en: 'For standard suspension' },
  peso: { it: 'Peso', de: 'Gewicht', fr: 'Poids', en: 'Weight' },
  stelo: { it: 'Diametro stelo (A)', de: 'Kolbenstangendurchmesser (A)', fr: 'Diamètre de tige (A)', en: 'Piston rod diameter (A)' },
  passo: { it: 'Filettatura stelo (B)', de: 'Kolbenstangengewinde (B)', fr: 'Filetage de tige (B)', en: 'Piston rod thread (B)' },
  gola: { it: 'Lunghezza gola (C)', de: 'Länge der Nut (C)', fr: 'Longueur de gorge (C)', en: 'Groove length (C)' },
  filetto: { it: 'Lunghezza filetto (D)', de: 'Gewindelänge (D)', fr: 'Longueur filetée (D)', en: 'Thread length (D)' },
  molla: { it: 'Diametro interno molla', de: 'Federinnendurchmesser', fr: 'Diamètre intérieur du ressort', en: 'Spring inner diameter' },
  compatibile: { it: 'Compatibile con', de: 'Passend zu', fr: 'Compatible avec', en: 'Compatible with' },
  versione: { it: 'Versione', de: 'Ausführung', fr: 'Version', en: 'Version' }
};
const spec = (key, val) => ({ key, val });   // val: stringa uguale per tutte le lingue o { it, de, fr, en }
function specsIn(lista) {
  const out = { it: [], de: [], fr: [], en: [] };
  for (const { key, val } of lista) {
    if (val == null || val === '') continue;
    for (const l of Object.keys(out)) out[l].push({ label: ET[key][l], value: typeof val === 'string' ? val : val[l] });
  }
  return out;
}

/* ============================================================
   CERCHI — parti comuni
   ============================================================ */
function prodottoCerchio({ key, category = 'cerchi', brand, model, finIt, finTr, colore, varianti, badge, currency,
  priceVisible = true, specs = [], source, skuBase }) {
  const fin = { it: finIt || '', ...(finTr || finituraIn(finIt, m => avvisa(`${brand} ${model}`, m))) };
  const diametri = [...new Set(varianti.map(v => v.attributes.diametro).filter(n => typeof n === 'number'))].sort((a, b) => a - b);
  const forature = [...new Set(varianti.map(v => String(v.attributes.foratura || '').replace('x', '×')).filter(Boolean))];
  const shortT = descrizioneCerchio({ brand, model, fin, n: varianti.length, diametri: diametri.length ? diametri : [null], forature });
  const name = l => (fin[l] ? `${brand} ${model} – ${fin[l]}` : `${brand} ${model}`);
  const col = coloreIn(colore);
  const sp = specsIn(specs);
  const cat = { it: 'Cerchi in lega', de: 'Leichtmetallfelgen', fr: 'Jantes en alliage', en: 'Alloy wheels' };
  return {
    import_key: key, category, brand,
    name: name('it'), slug: slugify(`${brand} ${model} ${finIt || ''}`),
    sku: (skuBase || `${slugify(brand)}-${slugify(model)}${finIt ? '-' + slugify(finIt) : ''}`).toUpperCase().slice(0, 70),
    short_description: shortT.it, description: '',
    attributes: { ...(colore ? { colore } : {}), ...(finIt ? { finitura: finIt } : {}) },
    specs: sp.it,
    seo_title: `${name('it')} | ${cat.it}`.slice(0, 120), seo_description: shortT.it.slice(0, 320),
    translations: tradotto({
      name: Object.fromEntries(ALTRE.map(l => [l, name(l)])),
      short_description: shortT,
      seo_title: Object.fromEntries(ALTRE.map(l => [l, `${name(l)} | ${cat[l]}`.slice(0, 120)])),
      seo_description: Object.fromEntries(ALTRE.map(l => [l, shortT[l].slice(0, 320)])),
      attributes: Object.fromEntries(ALTRE.map(l => [l, { ...(colore ? { colore: col[l] } : {}), ...(finIt ? { finitura: fin[l] } : {}) }])),
      specs: sp
    }),
    currency, price_visible: priceVisible, availability: varianti.some(v => v.availability === 'in_stock') ? 'in_stock' : 'on_order',
    badge: badge || null, source, varianti
  };
}

const etichettaMisura = a =>
  `${fmt(a.larghezza)}×${fmt(a.diametro)}"` + (a.foratura ? ` · ${String(a.foratura).replace('x', '×')}` : '') + (a.et != null && a.et !== '' ? ` · ET${a.et}` : '');

function ordinaMisure(vs) {
  return vs.sort((a, b) => (a.attributes.diametro - b.attributes.diametro) || (a.attributes.larghezza - b.attributes.larghezza)
    || String(a.attributes.foratura).localeCompare(String(b.attributes.foratura)) || (num(a.attributes.et) - num(b.attributes.et)))
    .map((v, i) => ({ ...v, sort_order: i }));
}

/** codici articolo ripetuti: righe identiche unite, dati diversi → suffisso */
function codiciUnivoci(righe, chiave, firma) {
  const visti = new Map();
  const out = [];
  for (const r of righe) {
    const k = chiave(r);
    const f = firma(r);
    if (!visti.has(k)) { visti.set(k, new Set([f])); out.push(r); continue; }
    const set = visti.get(k);
    if (set.has(f)) { avvisa(k, 'riga ripetuta identica nel listino → unita'); continue; }
    set.add(f);
    r.__suffisso = set.size;
    avvisa(k, `stesso codice con dati diversi → reso univoco come ${k}-${set.size}`);
    out.push(r);
  }
  return out;
}

/* ============================================================
   WF WHEELS (Wheelforce) — prezzi consigliati in EUR
   ============================================================ */
function leggiWF(file) {
  const righe = readXlsxObjects(file, 2).filter(r => r['ARTICLE NUMBER'] && r['ARTICLE NUMBER'] !== 'ARTICLE NUMBER');
  const source = { supplier: 'Wheelforce', file: path.basename(file), imported_at: new Date().toISOString(), price: 'UVP brutto EUR' };
  const COLORE_WF = [[/BLACK/, 'Nero'], [/BRONZE/, 'Bronzo'], [/SILVER|RHOD/, 'Argento'], [/GOLD/, 'Oro'], [/TITANIUM/, 'Titanio'], [/STEEL|SHADOW/, 'Grigio']];
  const TECNO = {
    'FLOWFORGED': { it: 'Flow Forged', de: 'Flow Forged', fr: 'Flow Forged', en: 'Flow Forged' },
    'FLOWFORGED + CNC': { it: 'Flow Forged + CNC', de: 'Flow Forged + CNC', fr: 'Flow Forged + CNC', en: 'Flow Forged + CNC' },
    'FORGED': { it: 'Forgiato', de: 'Geschmiedet', fr: 'Forgé', en: 'Forged' },
    'CASTING': { it: 'Fusione', de: 'Gegossen', fr: 'Coulé', en: 'Cast' }
  };
  const PROFILI = { DC: 'DC', XDC: 'XDC', UC: 'UC', 'UC+': 'UC+', SXC: 'SXC', FLAT: 'Flat' };
  const descr = r => String(r.DESCRIPTION || '').replace(/\r/g, '');
  const modello = r => (descr(r).match(/MODEL:\s*([^\n]+)/i) || [])[1]?.trim().replace(/\s+-\s+/g, ' ') || String(r.DESIGN).trim();
  const normModel = s => s.toUpperCase().replace(/[\s.\-]/g, '');
  const finitura = r => {
    let f = String(r.FINISH || '').trim().toUpperCase();
    if (f === 'RHODUIM') { avvisa(r['ARTICLE NUMBER'], 'finitura "RHODUIM" corretta in "Rhodium"'); f = 'RHODIUM'; }
    return f;
  };

  const ruote = [], accessori = [];
  for (const r of righe) (num(r.SIZE) ? ruote : accessori).push(r);
  const out = [];

  // --- cerchi ---
  const univoche = codiciUnivoci(ruote, r => r['ARTICLE NUMBER'], r => JSON.stringify([finitura(r), r.SIZE, r['WIDH (J)'], r.OFFSET ?? r['OFFSET RANGES'], descr(r)]));
  const gruppi = new Map();
  for (const r of univoche) {
    const raw = !!PROFILI[finitura(r)];
    const fin = raw ? 'RAW' : finitura(r);
    const k = `${normModel(modello(r))}|${fin}`;
    if (!gruppi.has(k)) gruppi.set(k, { model: modello(r), fin, raw, righe: [] });
    gruppi.get(k).righe.push(r);
  }
  for (const g of gruppi.values()) {
    const varianti = g.righe.map(r => {
      const sku = r['ARTICLE NUMBER'] + (r.__suffisso ? `-${r.__suffisso}` : '');
      const d = descr(r);
      const m = d.match(/SIZE:\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*(?:ET\s*(-?\d+)\s*)?(\d)x(\d+(?:[.,]\d+)?)?\s*(?:ET\s*(-?\d+))?\s*(DC|XDC|UC\+?|SXC)?/i);
      const offset = r.OFFSET ?? r['OFFSET RANGES'];
      const a = {
        diametro: num(r.SIZE), larghezza: num(r['WIDH (J)']),
        foratura: g.raw ? '5x108-120' : String(r.PCD || '').replace('/', 'x').replace(/\s+/g, ''),
        et: g.raw ? String(offset).replace('-', '–') : num(offset),
        foro_centrale: num(r.CB), peso: num(r['WEIGHT (kg)']) ?? num(r['Estimated Weight (KG)']),
        carico: num(r.MAXLOAD)
      };
      if (!g.raw) a.foratura = a.foratura.replace(',', '.');
      // il codice articolo è la fonte più affidabile: MODELLO-<fori><pcd>-<canale><diametro><ET><finitura>
      const c = !g.raw && String(r['ARTICLE NUMBER']).match(/-(\d)(\d{3})-(\d{6,7})[A-Z]/);
      if (c) {
        const digits = c[3];
        const w = digits.length === 7 ? digits.slice(0, 3) : digits.slice(0, 2);
        const fromCode = {
          foratura: `${c[1]}x${c[2] === '114' ? '114.3' : c[2]}`,
          larghezza: Number(w) / 10 < 6 ? Number(w) : Number(w) / 10,
          diametro: Number(digits.slice(w.length, w.length + 2)),
          et: Number(digits.slice(w.length + 2))
        };
        for (const [k, v] of Object.entries(fromCode)) {
          if (a[k] !== v) avvisa(sku, `${k}: colonna ${a[k] ?? '—'}, codice articolo ${v} → uso il codice`);
          a[k] = v;
        }
      }
      if (m && m[7]) a.profilo = m[7].toUpperCase();
      if (g.raw) a.profilo = PROFILI[finitura(r)];
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      const label = etichettaMisura(a) + (a.profilo ? ` · ${a.profilo}` : '');
      return {
        sku, label, attributes: a, price: num(r['UVP BRUTTO']), cost_price: num(r['EK Netto Preis']),
        availability: 'on_order', supplier_ref: null,
        translations: g.raw ? Object.fromEntries(ALTRE.map(l => [l, { label: label.replace('5×108-120', { de: '5×108–120 nach Wahl', fr: '5×108–120 au choix', en: '5×108–120 to order' }[l]) }])) : {}
      };
    });
    if (g.raw) for (const v of varianti) v.label = v.label.replace('5×108-120', '5×108–120 a scelta');
    const tec = TECNO[String(g.righe[0].TECHNOLOGIE || '').trim().toUpperCase()];
    const inverno = siNo(g.righe[0].WINTERIZED);
    const finIt = g.raw ? 'Grezzo da personalizzare' : titleCase(g.fin);
    const finTr = g.raw ? { de: 'Roh zur Individualisierung', fr: 'Brut à personnaliser', en: 'Raw, to be customised' }
      : { de: finIt, fr: finIt, en: finIt };   // nomi commerciali Wheelforce: invariati
    const colore = g.raw ? 'Grezzo' : (COLORE_WF.find(([re]) => re.test(g.fin)) || [])[1] || null;
    out.push(prodottoCerchio({
      key: `wf:${slugify(g.model)}:${slugify(g.fin)}`, brand: 'Wheelforce', model: g.model, finIt, finTr, colore,
      varianti: ordinaMisure(varianti), currency: 'EUR', source,
      specs: [spec('tecnologia', tec || null), spec('inverno', g.raw ? null : inverno)]
    }));
  }

  // --- accessori (coprimozzi, tappi valvola, griglie) ---
  const acc = codiciUnivoci(accessori, r => r['ARTICLE NUMBER'], r => JSON.stringify([finitura(r), descr(r)]));
  const gruppiAcc = new Map();
  for (const r of acc) {
    const lines = descr(r).split('\n').map(s => s.trim()).filter(Boolean);
    const nome = (lines[1] || '').replace(/^WF[.\s]?/i, '').replace(/\s*\|\s*/g, ' ').trim();
    const k = slugify(nome.replace(/\bCAPS?\b/i, 'cap'));
    if (!gruppiAcc.has(k)) gruppiAcc.set(k, { nome, righe: [] });
    gruppiAcc.get(k).righe.push(r);
  }
  const TIPO_ACC = [
    [/VALVE/i, { it: 'Tappi valvola', de: 'Ventilkappen', fr: 'Bouchons de valve', en: 'Valve caps' }],
    [/RACEGITTER/i, { it: 'Set griglie racing', de: 'Racegitter-Satz', fr: 'Kit grilles racing', en: 'Race grille set' }],
    [/CAP/i, { it: 'Coprimozzi', de: 'Nabendeckel', fr: 'Caches-moyeux', en: 'Centre caps' }]
  ];
  for (const g of gruppiAcc.values()) {
    const tipoAcc = (TIPO_ACC.find(([re]) => re.test(g.nome)) || [null, { it: 'Accessorio', de: 'Zubehör', fr: 'Accessoire', en: 'Accessory' }])[1];
    const modello = titleCase(g.nome.replace(/\bVALVE CAPS\b|\bRACEGITTER SATZ\b/i, '').replace(/\bCAPS?\b/i, '').replace(/\s+/g, ' ').trim());
    const varianti = g.righe.map((r, i) => {
      const f = finitura(r) || '';
      const fin = titleCase(f.replace('DEEP BLACK + RED', 'Deep Black, Red Letters'));
      return {
        sku: r['ARTICLE NUMBER'] + (r.__suffisso ? `-${r.__suffisso}` : ''), label: fin, attributes: fin ? { finitura: fin } : {},
        price: num(r['UVP BRUTTO']), cost_price: num(r['EK Netto Preis']), availability: 'on_order', sort_order: i, supplier_ref: null, translations: {}
      };
    });
    const nome = l => `${tipoAcc[l]} Wheelforce${modello ? ' ' + modello : ''}`;
    const breve = {
      it: `${tipoAcc.it} originali Wheelforce${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, in ${varianti.length} finiture` : ''}.`,
      de: `Original Wheelforce ${tipoAcc.de}${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, in ${varianti.length} Ausführungen` : ''}.`,
      fr: `${tipoAcc.fr} d'origine Wheelforce${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, en ${varianti.length} finitions` : ''}.`,
      en: `Genuine Wheelforce ${tipoAcc.en.toLowerCase()}${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, in ${varianti.length} finishes` : ''}.`
    };
    out.push({
      import_key: `wf-acc:${slugify(g.nome)}`, category: 'accessori-cerchi', brand: 'Wheelforce',
      name: nome('it'), slug: slugify(`wheelforce ${tipoAcc.it} ${modello}`), sku: `WF-${slugify(g.nome)}`.toUpperCase().slice(0, 70),
      short_description: breve.it, description: '', attributes: {}, specs: [],
      seo_title: `${nome('it')} | Accessori per cerchi`, seo_description: breve.it,
      translations: tradotto({
        name: Object.fromEntries(ALTRE.map(l => [l, nome(l)])), short_description: breve,
        seo_title: { de: `${nome('de')} | Felgenzubehör`, fr: `${nome('fr')} | Accessoires de jantes`, en: `${nome('en')} | Wheel accessories` },
        seo_description: breve
      }),
      currency: 'EUR', price_visible: true, availability: 'on_order', badge: null, source, varianti
    });
  }
  return out;
}

/* ============================================================
   BROCK / RC DESIGN — prezzi in CHF (IVA inclusa)
   ============================================================ */
function leggiBrock(file) {
  const righe = readXlsxObjects(file);
  const source = { supplier: 'Brock / RC Design', file: path.basename(file), imported_at: new Date().toISOString(), price: 'brutto CHF inkl. MWST' };
  const COLORI_DE = {
    'Schwarz Glanz': ['Nero lucido', 'Nero'],
    'Schwarz Glanz Voll-Poliert': ['Nero lucido, frontale completamente lucidato', 'Nero'],
    'Schwarz Klar Matt': ['Nero opaco trasparente', 'Nero'],
    'Kristallsilber': ['Argento cristallo', 'Argento'],
    'Himalaya Grey Matt': ['Grigio Himalaya opaco', 'Grigio'],
    'Satin Black Matt': ['Nero satinato opaco', 'Nero']
  };
  const gruppi = new Map();
  for (const r of codiciUnivoci(righe, r => String(r.manufacturerArticleId), r => JSON.stringify(r))) {
    const d = String(r.Beschreibung);
    const m = d.match(/^(Brock|RC Design)\s+(.+?),\s/);
    const aus = String(r['Ausführung'] || '');
    const colDe = aus && d.includes(` ${aus} `) ? d.replace(/\s*\([A-Z]+\)\s*$/, '').split(` ${aus} `).pop() : '';
    if (!m || !colDe) { avvisa(r.manufacturerArticleId, `descrizione non leggibile, riga saltata: "${d}"`); continue; }
    const [, brand, model] = m;
    if (!COLORI_DE[colDe.trim()]) { avvisa(r.manufacturerArticleId, `colore "${colDe}" senza traduzione, riga saltata`); continue; }
    const k = `${brand}|${model}|${colDe.trim()}`;
    if (!gruppi.has(k)) gruppi.set(k, { brand, model, colDe: colDe.trim(), righe: [] });
    gruppi.get(k).righe.push(r);
  }
  const out = [];
  for (const g of gruppi.values()) {
    const [finIt, colore] = COLORI_DE[g.colDe];
    const varianti = g.righe.map(r => {
      const a = {
        diametro: num(r.inch), larghezza: num(r.width), foratura: `${r.numberOfHoles}x${fmt(num(r.pcd))}`,
        et: num(r.offset), foro_centrale: num(r.NB), peso: num(r.wheelKg), carico: num(r.wheelLoad),
        ean: String(r.eanCod || ''), versione: String(r['Ausführung'] || '')
      };
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      return {
        sku: String(r.manufacturerArticleId) + (r.__suffisso ? `-${r.__suffisso}` : ''),
        label: etichettaMisura(a) + (a.versione ? ` · ${a.versione}` : ''), attributes: a,
        price: num(r['brutto CHF, inkl. MWST']), cost_price: num(r['netto CHF, exkl. MWST']),
        availability: 'on_order', supplier_ref: String(r.eanCod || '') || null, translations: {}
      };
    });
    out.push(prodottoCerchio({
      key: `brock:${slugify(g.brand)}:${slugify(g.model)}:${slugify(g.colDe)}`, brand: g.brand, model: g.model, finIt, colore,
      varianti: ordinaMisure(varianti), currency: 'CHF', badge: 'new', source
    }));
  }
  return out;
}

/* ============================================================
   MAM / KESKIN (listino IT Imperial) — prezzo su richiesta,
   il prezzo d'acquisto resta solo nel pannello
   ============================================================ */
function leggiMAM(file) {
  const righe = readXlsxObjects(file);
  const source = { supplier: 'MAM / Keskin', file: path.basename(file), imported_at: new Date().toISOString(),
    price: "Ihre Preisen = prezzo d'acquisto (valuta non indicata nel file)" };
  // codici colore certi; gli altri restano col codice del produttore (segnalati)
  const CODICI = {
    BP: ['Nero', 'Nero'], BFP: ['Nero, frontale lucidato', 'Nero'], BLP: ['Nero, bordo lucidato', 'Nero'],
    MBP: ['Nero opaco', 'Nero'], MBLP: ['Nero opaco, bordo lucidato', 'Nero'], MBFP: ['Nero opaco, frontale lucidato', 'Nero'],
    SL: ['Argento', 'Argento'], SLP: ['Argento, bordo lucidato', 'Argento'], SFP: ['Argento, frontale lucidato', 'Argento'],
    PP: ['Palladio', 'Palladio'], PFP: ['Palladio, frontale lucidato', 'Palladio'], PLP: ['Palladio, bordo lucidato', 'Palladio'],
    CH: ['Cromato', 'Cromato'], WFP: ['Bianco, frontale lucidato', 'Bianco'], WLP: ['Bianco, bordo lucidato', 'Bianco']
  };
  const ignoti = new Map();
  const gruppi = new Map();
  for (const r of righe) {
    const t = String(r.Materialkurztext).replace(/\s+/g, ' ').trim();
    const brand = t.startsWith('KESKIN') ? 'Keskin' : t.startsWith('MAM') ? 'MAM' : null;
    if (!brand) { avvisa(r.Material, `marca non riconosciuta: "${t}"`); continue; }
    const model = String(r['Ext.Warengruppenbez.']).trim();
    let code = String(r['FE-Farbabkürzung'] || '').trim().toUpperCase();
    const unp = /\bUNP\.?$/i.test(t);
    if (!code && unp) code = 'UNP';
    const k = `${brand}|${model}|${code}`;
    if (!gruppi.has(k)) gruppi.set(k, { brand, model, code, righe: [] });
    gruppi.get(k).righe.push(r);
  }
  const out = [];
  for (const g of gruppi.values()) {
    let finIt = '', colore = null, finTr = null;
    if (g.code === 'UNP') { finIt = 'Non verniciato'; }
    else if (CODICI[g.code]) [finIt, colore] = CODICI[g.code];
    else if (g.code) {
      finIt = `Finitura ${g.code}`;
      finTr = { de: `Ausführung ${g.code}`, fr: `Finition ${g.code}`, en: `Finish ${g.code}` };
      ignoti.set(g.code, (ignoti.get(g.code) || 0) + g.righe.length);
    }
    const eanVisti = new Set();
    const varianti = g.righe.map(r => {
      const t = String(r.Materialkurztext).replace(/\s+/g, ' ');
      const m = t.match(/(\d+(?:,\d+)?)\s*Jx(\d+)/i);
      const pcd = t.match(/\s(\d)\/(\d+(?:,\d+)?)\s/);
      const et = t.match(/ET(-?\d+)/i);
      const hub = t.match(/\s(\d{2,3},\d)\s/);
      const rohling = /ROHLING/i.test(t);
      const a = {
        diametro: num(r['FR-Durchmesser']) ?? (m ? num(m[2]) : null), larghezza: num(r['FR-Breite']) ?? (m ? num(m[1]) : null),
        foratura: rohling ? 'Da forare' : pcd ? `${pcd[1]}x${fmt(num(pcd[2]))}` : null,
        et: et ? num(et[1]) : null, foro_centrale: hub ? num(hub[1]) : null,
        ean: String(r['EAN/UPC-Code'] || '')
      };
      if (a.ean && eanVisti.has(a.ean)) avvisa(r.Material, `EAN ${a.ean} ripetuto nello stesso modello`);
      if (a.ean) eanVisti.add(a.ean);
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      const stock = num(r.Bestand) || 0;
      const label = etichettaMisura(a);
      return {
        sku: String(r.Material), label, attributes: a, price: null, cost_price: num(r['Ihre Preisen']),
        availability: stock > 0 ? 'in_stock' : 'on_order', supplier_ref: a.ean || null,
        translations: rohling ? Object.fromEntries(ALTRE.map(l => [l, {
          label: label.replace('Da forare', { de: 'Ungebohrt', fr: 'À percer', en: 'Undrilled' }[l]),
          attributes: { foratura: { de: 'Ungebohrt (Rohling)', fr: 'À percer (brut)', en: 'Undrilled (blank)' }[l] }
        }])) : {}
      };
    });
    out.push(prodottoCerchio({
      key: `mam:${slugify(g.brand)}:${slugify(g.model)}:${slugify(g.code || 'std')}`, brand: g.brand, model: g.model,
      finIt, finTr, colore, varianti: ordinaMisure(varianti), currency: 'CHF', priceVisible: false, source,
      skuBase: `${g.brand}-${g.model}-${g.code || 'STD'}`.replace(/\s+/g, '-')
    }));
  }
  if (ignoti.size) avvisa('MAM/Keskin', `codici colore senza nome certo (mostrati col codice): ${[...ignoti.entries()].map(([c, n]) => `${c} (${n})`).join(', ')}`);
  return out;
}

/* ============================================================
   MTS TECHNIK — assetti con compatibilità veicoli (EUR)
   ============================================================ */
const MTS_TIPI = {
  gewindefahrwerke:    { kind: 'ghiera', cat: 'assetti-ghiera', base: p => p.replace(/^X(?=MTS)/, '').replace(/-(S|C)$/, ''),
    label: { it: 'Assetto a ghiera', de: 'Gewindefahrwerk', fr: 'Combiné fileté', en: 'Coilover kit' } },
  gewindefedern:       { kind: 'molle-ghiera', cat: 'molle-ghiera', base: p => p,
    label: { it: 'Molle a ghiera', de: 'Gewindefedern', fr: 'Ressorts filetés', en: 'Threaded spring kit' } },
  sportfahrwerke:      { kind: 'kit', cat: 'kit-assetto', base: p => p.replace(/-1$/, ''),
    label: { it: 'Kit assetto sportivo', de: 'Sportfahrwerk', fr: 'Kit suspension sport', en: 'Sports suspension kit' } },
  sturzplatten:        { kind: 'piastre', cat: 'piastre-campanatura', base: p => p, label: null },
  tieferlegungsfedern: { kind: 'molle', cat: 'molle-ribassate', base: p => p.replace(/(VA|HA)$/, ''),
    label: { it: 'Molle ribassate', de: 'Tieferlegungsfedern', fr: 'Ressorts courts', en: 'Lowering springs' } }
};
const PIASTRE = {
  'Einstellbare Camber / Caster Sturzplatten': { it: 'Piastre di campanatura regolabili camber/caster', de: 'Einstellbare Camber-/Caster-Sturzplatten', fr: 'Coupelles de carrossage réglables carrossage/chasse', en: 'Adjustable camber/caster plates' },
  'Polyurethan Sturzplatten': { it: 'Supporti duomo in poliuretano', de: 'Polyurethan-Stützlager', fr: 'Coupelles en polyuréthane', en: 'Polyurethane top mounts' },
  'Einstellbare Camber / Caster Stützlager': { it: 'Supporti duomo regolabili camber/caster', de: 'Einstellbare Camber-/Caster-Stützlager', fr: 'Coupelles réglables carrossage/chasse', en: 'Adjustable camber/caster top mounts' },
  'Einstellbare Camber Stützlager': { it: 'Supporti duomo regolabili camber', de: 'Einstellbare Camber-Stützlager', fr: 'Coupelles réglables en carrossage', en: 'Adjustable camber top mounts' },
  'Verstärkt Stützlager': { it: 'Supporti duomo rinforzati', de: 'Verstärkte Stützlager', fr: 'Coupelles renforcées', en: 'Reinforced top mounts' },
  'Verstärkter hinterer Stützlager': { it: 'Supporti duomo posteriori rinforzati', de: 'Verstärkte hintere Stützlager', fr: 'Coupelles arrière renforcées', en: 'Reinforced rear top mounts' }
};
const ASSI = {
  VA: { it: 'asse anteriore', de: 'Vorderachse', fr: 'essieu avant', en: 'front axle' },
  HA: { it: 'asse posteriore', de: 'Hinterachse', fr: 'essieu arrière', en: 'rear axle' },
  vorderachse: { it: 'Anteriore', de: 'Vorderachse', fr: 'Avant', en: 'Front' },
  hinterachse: { it: 'Posteriore', de: 'Hinterachse', fr: 'Arrière', en: 'Rear' },
  'vorder- und hinterachse': { it: 'Anteriore e posteriore', de: 'Vorder- und Hinterachse', fr: 'Avant et arrière', en: 'Front and rear' }
};
const FORNITURA = {
  set: { it: 'Set completo (ant. + post.)', de: 'Komplettsatz (VA + HA)', fr: 'Kit complet (AV + AR)', en: 'Complete set (front + rear)' },
  VA: { it: 'Solo asse anteriore', de: 'Nur Vorderachse', fr: 'Essieu avant seul', en: 'Front axle only' },
  HA: { it: 'Solo asse posteriore', de: 'Nur Hinterachse', fr: 'Essieu arrière seul', en: 'Rear axle only' }
};
const bis = s => String(s || '').trim();
const range = v => {
  const s = bis(v);
  if (!s) return null;
  return { it: s.replace(/\s*bis\s*/i, ' … '), de: s, fr: s.replace(/\s*bis\s*/i, ' à '), en: s.replace(/\s*bis\s*/i, ' to ') };
};
const anno = (mm, yy) => {
  if (!yy) return null;
  const y = Number(yy);
  return y >= 40 ? 1900 + y : 2000 + y;
};
/** Un estremo del periodo: "05/03", "05/2003" o "2003" → 2003. */
const annoLato = s => {
  let m;
  if ((m = /^(\d\d)\/(\d\d)$/.exec(s))) return anno(m[1], m[2]);
  if ((m = /^\d\d\/(\d{4})$/.exec(s))) return Number(m[1]);
  if ((m = /^(\d{4})$/.exec(s))) return Number(m[1]);
  return null;
};
/** "05/03 - 08/12", "2000 - 02/07", "01/13 - 2017", "1972 -", "2000" → [da, a] (a null = ancora in produzione). */
function anniProduzione(years) {
  const s = String(years || '').trim();
  if (!s) return [null, null];
  if (!s.includes('-')) { const y = annoLato(s); return [y, y]; }
  const [a, b] = s.split('-').map(x => x.trim());
  return [a ? annoLato(a) : null, b ? annoLato(b) : null];
}

function splitNote(s) {
  return bis(s).split(/,\s(?=M?\d+\s-\s)/).map(n => n.trim()).filter(Boolean).map(n => {
    const m = n.match(/^(M?\d+)\s-\s([\s\S]*)$/);
    return m ? { code: m[1], de: m[2].trim() } : { code: '', de: n };
  });
}

function leggiMTS(fileList) {
  const visti = new Map();
  const parti = new Map();           // part → dati
  for (const f of fileList) {
    const h = md5(f);
    if (visti.has(h)) { console.log(`  = ${path.basename(f)}: identico a ${path.basename(visti.get(h))}, saltato`); continue; }
    visti.set(h, f);
    const tipoKey = Object.keys(MTS_TIPI).find(k => path.basename(f).toLowerCase().includes(k));
    if (!tipoKey) { console.error(`✗ ${path.basename(f)}: tipo di listino MTS non riconosciuto`); process.exit(1); }
    const t = MTS_TIPI[tipoKey];
    const text = fs.readFileSync(f, 'utf8');
    const rows = parseCsv(text);
    let n = 0;
    for (const r of rows) {
      const part = bis(r.part_number);
      if (!part) continue;
      n++;
      if (!parti.has(part)) parti.set(part, { part, t, base: t.base(part), primo: r, righe: [] });
      const p = parti.get(part);
      if (p.t !== t) { avvisa(part, 'codice presente in due listini MTS diversi → tenuto il primo'); continue; }
      p.righe.push(r);
    }
    console.log(`  · ${path.basename(f)}: ${n} righe`);
  }

  const veicoli = new Map();
  const testi = { note: new Map(), info: new Map() };    // de → code
  const veicoloDi = r => {
    const body = CARROZZERIE[bis(r.body_type)] ?? (bis(r.body_type) ? (avvisa('veicoli', `carrozzeria "${r.body_type}" senza chiave`), slugify(r.body_type)) : '');
    const drive = TRAZIONI[bis(r.drive_type)] ?? (bis(r.drive_type) ? slugify(r.drive_type) : '');
    const fuel = ALIMENTAZIONI[bis(r.fuel_type)] ?? (bis(r.fuel_type) ? (avvisa('veicoli', `alimentazione "${r.fuel_type}" senza chiave`), slugify(r.fuel_type)) : '');
    const v = {
      make: bis(r.make), model: bis(r.model), engine: bis(r.engine), type_code: bis(r.type) === '-' ? '' : bis(r.type),
      years: bis(r.year), power_kw: num(r.power_kw), power_hp: num(r.power_km), ccm: num(r.capacity_ccm), body, drive, fuel
    };
    [v.year_from, v.year_to] = anniProduzione(v.years);
    v.key = [v.make, v.model, v.engine, v.type_code, v.years, v.power_kw, v.body, v.drive, v.fuel, v.ccm].join('|').toLowerCase();
    const prev = veicoli.get(v.key);
    const codes = bis(r.engine_code).split(';').map(s => s.trim()).filter(Boolean);
    if (prev) { for (const c of codes) prev.codes.add(c); return prev; }
    v.codes = new Set(codes);
    v.make_slug = slugify(v.make); v.model_slug = slugify(v.model);
    veicoli.set(v.key, v);
    return v;
  };

  // prodotti per codice base
  const perBase = new Map();
  for (const p of parti.values()) {
    const k = `${p.t.kind}|${p.base}`;
    if (!perBase.has(k)) perBase.set(k, { t: p.t, base: p.base, parti: [] });
    perBase.get(k).parti.push(p);
  }

  const out = [];
  for (const g of perBase.values()) {
    const { t } = g;
    g.parti.sort((a, b) => a.part.localeCompare(b.part));
    const fitments = [];
    const modelli = new Map();       // "Make Model" → n
    const veicoliTutti = new Set();
    const noteTutte = [];
    const varianti = g.parti.map((p, i) => {
      const r0 = p.primo;
      const viste = new Set();
      for (const r of p.righe) {
        const v = veicoloDi(r);
        if (viste.has(v.key)) continue;
        viste.add(v.key);
        veicoliTutti.add(v.key);
        const note = splitNote(r.product_notes);
        for (const n of note) testi.note.set(n.de, n.code);
        const info = bis(r.additional_information);
        if (info) testi.info.set(info, '');
        fitments.push({
          sku: p.part, vehicleKey: v.key,
          lowering_front: bis(r.lowering_fa) === '-' ? '' : bis(r.lowering_fa), lowering_rear: bis(r.lowering_ra) === '-' ? '' : bis(r.lowering_ra),
          axle_load_front: bis(r.max_axle_load_fa) === '-' ? '' : bis(r.max_axle_load_fa), axle_load_rear: bis(r.max_axle_load_ra) === '-' ? '' : bis(r.max_axle_load_ra),
          info, notes: note.map(n => n.de)
        });
        noteTutte.push(note.map(n => n.de));
        const mm = `${v.make} ${v.model}`;
        modelli.set(mm, (modelli.get(mm) || 0) + 1);
      }
      let label = '', attributes = {}, translations = {};
      if (t.kind === 'ghiera') {
        attributes = { serie: bis(r0.series), corpo: bis(r0.housing) };
        label = `${attributes.serie} · ${attributes.corpo}`;
      } else if (t.kind === 'molle') {
        const asse = /VA$/.test(p.part) ? 'VA' : /HA$/.test(p.part) ? 'HA' : 'set';
        attributes = { asse: FORNITURA[asse].it };
        label = FORNITURA[asse].it;
        translations = Object.fromEntries(ALTRE.map(l => [l, { label: FORNITURA[asse][l], attributes: { asse: FORNITURA[asse][l] } }]));
      } else if (t.kind === 'kit') {
        label = p.part;
      }
      const tuv = siNo(r0.tuv_certificate);
      if (tuv && t.kind !== 'piastre') attributes.tuv = tuv.it;
      if (tuv && t.kind !== 'piastre') for (const l of ALTRE) translations[l] = { ...(translations[l] || {}), attributes: { ...(translations[l]?.attributes || {}), tuv: tuv[l] } };
      return {
        sku: p.part, label, attributes, price: num(r0.msrp), cost_price: null, availability: 'on_order',
        sort_order: i, supplier_ref: null, translations,
        __r0: r0
      };
    });
    // etichette univoche (stessa serie/corpo su due codici)
    const cont = new Map();
    for (const v of varianti) cont.set(v.label, (cont.get(v.label) || 0) + 1);
    for (const v of varianti) if (v.label && cont.get(v.label) > 1) {
      v.label += ` · ${v.sku}`;
      for (const l of Object.keys(v.translations)) if (v.translations[l].label) v.translations[l].label += ` · ${v.sku}`;
    }
    for (const v of varianti) if (!v.price) avvisa(v.sku, 'senza prezzo nel listino → prezzo su richiesta');

    // nome del prodotto
    const r0 = g.parti[0].primo;
    let label = t.label;
    if (t.kind === 'kit' && /Pro-Kit/i.test(bis(r0.name))) label = { it: 'Kit assetto sportivo MTS x Pro-Kit', de: 'Sportfahrwerk MTS x Pro-Kit', fr: 'Kit suspension sport MTS x Pro-Kit', en: 'MTS x Pro-Kit sports suspension kit' };
    if (t.kind === 'piastre') {
      const nm = bis(r0.name).replace(/\s*-\s*MTS\S+$/, '');
      const am = nm.match(/^(.*?)\s*\((VA|HA)\)$/);
      const tipoP = PIASTRE[am ? am[1] : nm] || PIASTRE[bis(r0.version)];
      if (!tipoP) { avvisa(g.base, `tipo di piastra non riconosciuto: "${nm || r0.version}"`); continue; }
      const asse = am ? ASSI[am[2]] : ASSI[bis(r0.axle) === 'hinterachse' ? 'HA' : 'VA'];
      label = Object.fromEntries(['it', 'de', 'fr', 'en'].map(l => [l, `${tipoP[l]} (${asse[l]})`]));
    }
    const top = [...modelli.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m);
    const sommario = top.slice(0, 2).join(', ') + (top.length > 2 ? ` +${top.length - 2}` : '');
    const nome = l => `${label[l]} ${g.base} – ${sommario}`.slice(0, 200);

    // ribassamento (se uguale per tutti i veicoli)
    const rib = new Set(fitments.map(f => `${f.lowering_front}|${f.lowering_rear}`).filter(s => s !== '|'));
    const [ra, rp] = rib.size === 1 ? [...rib][0].split('|') : [null, null];
    const ribT = {
      it: rib.size === 1 ? `Ribassamento${ra ? ` anteriore ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` posteriore ${rp}` : ''}.` : rib.size ? 'Ribassamento in base al veicolo.' : '',
      de: rib.size === 1 ? `Tieferlegung${ra ? ` vorne ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` hinten ${rp}` : ''}.` : rib.size ? 'Tieferlegung je nach Fahrzeug.' : '',
      fr: rib.size === 1 ? `Rabaissement${ra ? ` avant ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` arrière ${rp}` : ''}.` : rib.size ? 'Rabaissement selon le véhicule.' : '',
      en: rib.size === 1 ? `Lowering${ra ? ` front ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` rear ${rp}` : ''}.` : rib.size ? 'Lowering depends on the vehicle.' : ''
    };
    const veicoliN = veicoliTutti.size;
    const serie = t.kind === 'ghiera' ? [...new Set(varianti.map(v => v.attributes.serie))].join(', ') : '';
    const corpi = t.kind === 'ghiera' ? [...new Set(varianti.map(v => v.attributes.corpo))].join(' / ') : '';
    const breve = {
      it: `${label.it} MTS Technik per ${sommario}. Compatibile con ${veicoliN} ${veicoliN === 1 ? 'versione' : 'versioni'} di veicolo: controlla la tua nell'elenco. ${ribT.it}${serie ? ` Serie ${serie}, corpo ${corpi}.` : ''}`.trim(),
      de: `${label.de} von MTS Technik für ${sommario}. Passend für ${veicoliN} Fahrzeugversion${veicoliN === 1 ? '' : 'en'}: Prüfen Sie Ihre in der Liste. ${ribT.de}${serie ? ` Serie ${serie}, Gehäuse ${corpi}.` : ''}`.trim(),
      fr: `${label.fr} MTS Technik pour ${sommario}. Compatible avec ${veicoliN} version${veicoliN === 1 ? '' : 's'} de véhicule : vérifiez la vôtre dans la liste. ${ribT.fr}${serie ? ` Série ${serie}, corps ${corpi}.` : ''}`.trim(),
      en: `MTS Technik ${label.en.charAt(0).toLowerCase() + label.en.slice(1)} for ${sommario}. Fits ${veicoliN} vehicle version${veicoliN === 1 ? '' : 's'}: check yours in the list. ${ribT.en}${serie ? ` ${serie} series, ${corpi} body.` : ''}`.trim()
    };

    // specifiche
    const specs = [];
    const tuvSet = new Set(varianti.map(v => v.attributes.tuv).filter(Boolean));
    if (t.kind === 'ghiera') {
      specs.push(spec('piastreAnt', siNo(r0.with_camber_plates_fa)), spec('piastrePost', siNo(r0.with_camber_plates_ra)));
      if (bis(r0.additional_adjustment_fa)) specs.push(spec('regAnt', bis(r0.additional_adjustment_fa)));
      if (bis(r0.additional_adjustment_ra)) specs.push(spec('regPost', bis(r0.additional_adjustment_ra)));
    }
    if (t.kind === 'piastre') {
      specs.push(
        spec('asse', ASSI[bis(r0.axle)] || null), spec('ribAgg', bis(r0.additional_lowering)),
        spec('campanatura', range(r0.adjustment_camber_range)), spec('incidenza', range(r0.adjustment_caster_range)),
        spec('oem', siNo(r0.fitting_for_oem_suspension)), spec('peso', bis(r0.weight)),
        spec('stelo', bis(r0.a_piston_rod_diameter)), spec('passo', bis(r0.b_piston_rod_thread_pitch)),
        spec('gola', bis(r0.c_length_of_the_groove)), spec('filetto', bis(r0.d_piston_rod_thread_length)),
        spec('molla', bis(r0.dedicated_spring_inside_diameter)),
        spec('compatibile', [...new Set(g.parti.flatMap(p => p.righe.map(r => bis(r.compatibility))).flatMap(s => s.split(',')).map(s => s.trim()).filter(Boolean))].join(', ') || null),
        spec('tuv', siNo(r0.tuv_certificate))
      );
    }
    const sp = specsIn(specs);

    // note comuni a tutti i veicoli → descrizione
    const comuni = noteTutte.length ? noteTutte.reduce((acc, ns) => acc.filter(n => ns.includes(n))) : [];
    const prezzo = varianti.map(v => v.price).filter(Boolean);
    out.push({
      import_key: `mts:${t.kind}:${g.base}`, category: t.cat, brand: 'MTS Technik',
      name: nome('it'), slug: slugify(`${label.it} ${g.base} ${top[0] || ''}`), sku: g.base,
      short_description: breve.it.slice(0, 500), description: '', __noteComuni: comuni,
      attributes: {}, specs: sp.it,
      seo_title: `${label.it} ${g.base} – ${top[0] || ''} | MTS Technik`.slice(0, 120), seo_description: breve.it.slice(0, 320),
      translations: tradotto({
        name: Object.fromEntries(ALTRE.map(l => [l, nome(l)])),
        short_description: Object.fromEntries(ALTRE.map(l => [l, breve[l].slice(0, 500)])),
        seo_title: Object.fromEntries(ALTRE.map(l => [l, `${label[l]} ${g.base} – ${top[0] || ''} | MTS Technik`.slice(0, 120)])),
        seo_description: Object.fromEntries(ALTRE.map(l => [l, breve[l].slice(0, 320)])),
        specs: sp
      }),
      currency: 'EUR', price_visible: prezzo.length > 0, availability: 'on_order', badge: null,
      source: { supplier: 'MTS Technik', files: [...visti.values()].map(f => path.basename(f)), imported_at: new Date().toISOString(), price: 'msrp EUR' },
      varianti: varianti.map(({ __r0, ...v }) => v), fitments,
      __tuv: tuvSet
    });
  }
  return { prodotti: out, veicoli: [...veicoli.values()], testi };
}

/** descrizioni lunghe MTS: note di montaggio nelle quattro lingue */
function descrizioniMTS(prodotti, trad) {
  const titolo = { it: 'Note di montaggio', de: 'Montagehinweise', fr: 'Notes de montage', en: 'Fitting notes' };
  const lista = { it: 'Elenco dei veicoli compatibili nella scheda.', de: 'Liste der passenden Fahrzeuge auf der Produktseite.', fr: 'Liste des véhicules compatibles sur la fiche produit.', en: 'List of compatible vehicles on the product page.' };
  const mancanti = new Set();
  for (const p of prodotti) {
    if (!p.__noteComuni) continue;
    const d = {};
    for (const l of ['it', 'de', 'fr', 'en']) {
      const righe = p.__noteComuni.map(n => {
        if (l === 'de') return n;
        const t = trad[l]?.note?.[n];
        if (!t) { mancanti.add(`${l}: ${n.slice(0, 60)}`); return n; }
        return t;
      });
      d[l] = (righe.length ? `${titolo[l]}:\n${righe.map(r => `• ${r}`).join('\n')}\n\n` : '') + lista[l];
    }
    p.description = d.it.slice(0, 20000);
    for (const l of ALTRE) p.translations[l] = { ...(p.translations[l] || {}), description: d[l].slice(0, 20000) };
    delete p.__noteComuni;
  }
  if (mancanti.size) avvisa('traduzioni', `${mancanti.size} note senza traduzione (lasciate in tedesco), es.: ${[...mancanti].slice(0, 3).join(' | ')}`);
}

/* ---------- CSV (";" e campi tra virgolette su più righe) ---------- */
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/* ============================================================
   SCRITTURA SU SUPABASE
   ============================================================ */
const db = SUPABASE_URL ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
const must = (res, cosa) => { if (res.error) { console.error(`✗ ${cosa}: ${res.error.message}`); process.exit(1); } return res.data; };
const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

async function tutte(tabella, colonne, filtro) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(tabella).select(colonne).range(from, from + 999);
    if (filtro) q = filtro(q);
    const data = must(await q, `lettura ${tabella}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

async function scrivi(prodotti, extra = {}) {
  const cats = must(await db.from('categories').select('id, slug'), 'lettura categorie');
  const catId = Object.fromEntries(cats.map(c => [c.slug, c.id]));
  for (const p of prodotti) if (!catId[p.category]) { console.error(`✗ categoria "${p.category}" inesistente: applica le migrazioni`); process.exit(1); }

  const esistenti = await tutte('products', 'id, import_key, slug, sku, translations');
  const perKey = new Map(esistenti.filter(p => p.import_key).map(p => [p.import_key, p]));
  const slugUsati = new Set(esistenti.map(p => p.slug));
  const skuUsati = new Set(esistenti.map(p => p.sku).filter(Boolean));

  // nuovi prodotti
  const nuovi = prodotti.filter(p => !perKey.has(p.import_key));
  for (const p of nuovi) {
    let s = p.slug || slugify(p.name), i = 2;
    const base = s;
    while (slugUsati.has(s)) s = `${base}-${i++}`;
    slugUsati.add(s); p.slug = s;
    let k = p.sku, j = 2;
    while (k && skuUsati.has(k)) k = `${p.sku}-${j++}`;
    if (k) skuUsati.add(k); p.sku = k;
  }
  let creati = 0;
  for (const blocco of chunks(nuovi, 250)) {
    const rows = blocco.map(p => ({
      category_id: catId[p.category], import_key: p.import_key, name: p.name, slug: p.slug, sku: p.sku, brand: p.brand,
      short_description: p.short_description, description: p.description || '', attributes: p.attributes, specs: p.specs || [],
      translations: p.translations, currency: p.currency, price_visible: p.price_visible, availability: p.availability,
      badge: p.badge, seo_title: p.seo_title, seo_description: p.seo_description, status: 'published',
      published_at: new Date().toISOString(), source: p.source
    }));
    const data = must(await db.from('products').insert(rows).select('id, import_key, slug, sku, translations'), 'creazione prodotti');
    for (const d of data) perKey.set(d.import_key, d);
    creati += data.length;
    process.stdout.write(`\r  prodotti creati: ${creati}/${nuovi.length}`);
  }
  if (nuovi.length) process.stdout.write('\n');

  // prodotti già presenti: solo traduzioni mancanti
  let tradotti = 0;
  for (const p of prodotti.filter(p => !nuovi.includes(p))) {
    const e = perKey.get(p.import_key);
    const manca = ALTRE.filter(l => !e.translations?.[l]?.name && p.translations[l]);
    if (!manca.length) continue;
    const tr = { ...(e.translations || {}) };
    for (const l of manca) tr[l] = p.translations[l];
    must(await db.from('products').update({ translations: tr }).eq('id', e.id), `traduzioni ${p.name}`);
    tradotti++;
  }

  // varianti
  const ids = prodotti.map(p => perKey.get(p.import_key).id);
  const idSet = new Set(ids);
  const tutteVar = await tutte('product_variants', 'id, sku, product_id');
  const varPerSku = new Map(tutteVar.map(v => [v.sku, v]));
  const daScrivere = [];
  let saltate = 0;
  for (const p of prodotti) {
    const pid = perKey.get(p.import_key).id;
    for (const v of p.varianti) {
      const e = varPerSku.get(v.sku);
      if (e && e.product_id !== pid) {
        if (!idSet.has(e.product_id)) { avvisa(v.sku, 'codice già presente in un altro prodotto del catalogo → doppione non importato'); saltate++; continue; }
        avvisa(v.sku, 'codice in un altro prodotto dello stesso listino → lasciato dov\'è'); saltate++; continue;
      }
      daScrivere.push({
        product_id: pid, sku: v.sku, label: v.label, attributes: v.attributes, translations: v.translations || {},
        price: v.price, cost_price: v.cost_price, availability: v.availability, sort_order: v.sort_order ?? 0,
        supplier_ref: v.supplier_ref
      });
    }
  }
  let scritte = 0;
  const varId = new Map();
  for (const blocco of chunks(daScrivere, 1000)) {
    const data = must(await db.from('product_variants').upsert(blocco, { onConflict: 'sku' }).select('id, sku'), 'scrittura varianti');
    for (const d of data) varId.set(d.sku, d.id);
    scritte += data.length;
    process.stdout.write(`\r  varianti scritte: ${scritte}/${daScrivere.length}`);
  }
  if (daScrivere.length) process.stdout.write('\n');

  // veicoli, testi e compatibilità (solo MTS)
  let fit = 0;
  if (extra.veicoli) {
    const vehId = new Map();
    const righeV = extra.veicoli.map(v => ({
      make: v.make, model: v.model, make_slug: v.make_slug, model_slug: v.model_slug, engine: v.engine, type_code: v.type_code,
      years: v.years, year_from: v.year_from, year_to: v.year_to, power_kw: v.power_kw, power_hp: v.power_hp, ccm: v.ccm,
      body: v.body, drive: v.drive, fuel: v.fuel, engine_codes: [...v.codes].join(', '), key: v.key
    }));
    let nv = 0;
    for (const blocco of chunks(righeV, 1000)) {
      const data = must(await db.from('vehicles').upsert(blocco, { onConflict: 'key' }).select('id, key'), 'scrittura veicoli');
      for (const d of data) vehId.set(d.key, d.id);
      nv += data.length;
      process.stdout.write(`\r  veicoli: ${nv}/${righeV.length}`);
    }
    process.stdout.write('\n');

    const esist = await tutte('fitment_texts', 'id, kind, de');
    const testoId = { note: new Map(), info: new Map() };
    let maxId = 0;
    for (const t of esist) { testoId[t.kind].set(t.de, t.id); maxId = Math.max(maxId, t.id); }
    const nuoviT = [];
    for (const kind of ['note', 'info']) {
      for (const [de, code] of extra.testi[kind]) {
        if (testoId[kind].has(de)) continue;
        const id = ++maxId;
        testoId[kind].set(de, id);
        const tr = l => extra.trad[l]?.[kind]?.[de] || '';
        nuoviT.push({ id, kind, code: code || '', de, it: tr('it'), fr: tr('fr'), en: tr('en') });
      }
    }
    for (const blocco of chunks(nuoviT, 500)) must(await db.from('fitment_texts').insert(blocco), 'testi compatibilità');
    // completa le traduzioni mancanti dei testi già presenti
    for (const t of esist) {
      const tr = l => extra.trad[l]?.[t.kind]?.[t.de] || '';
      if (tr('it')) must(await db.from('fitment_texts').update({ it: tr('it'), fr: tr('fr'), en: tr('en') }).eq('id', t.id).eq('it', ''), 'traduzioni testi');
    }

    const righeF = [];
    for (const p of prodotti) {
      const pid = perKey.get(p.import_key).id;
      for (const f of p.fitments || []) {
        const vid = varId.get(f.sku);
        if (!vid) continue;
        righeF.push({
          variant_id: vid, vehicle_id: vehId.get(f.vehicleKey), product_id: pid,
          lowering_front: f.lowering_front, lowering_rear: f.lowering_rear,
          axle_load_front: f.axle_load_front, axle_load_rear: f.axle_load_rear,
          info_id: f.info ? testoId.info.get(f.info) : null,
          note_ids: f.notes.map(n => testoId.note.get(n)).filter(Boolean)
        });
      }
    }
    for (const blocco of chunks(righeF, 2000)) {
      must(await db.from('product_fitments').upsert(blocco, { onConflict: 'variant_id,vehicle_id' }), 'scrittura compatibilità');
      fit += blocco.length;
      process.stdout.write(`\r  compatibilità: ${fit}/${righeF.length}`);
    }
    process.stdout.write('\n');
  }

  console.log(`\n✓ prodotti creati: ${creati} · già presenti: ${prodotti.length - nuovi.length}${tradotti ? ` (traduzioni completate: ${tradotti})` : ''}`);
  console.log(`✓ varianti scritte: ${scritte}${saltate ? ` · doppioni non importati: ${saltate}` : ''}`);
  if (extra.veicoli) console.log(`✓ veicoli: ${extra.veicoli.length} · compatibilità: ${fit}`);
}

/* ============================================================
   TRADUZIONI DEI CERCHI GIÀ IN CATALOGO (listini "Felgen")
   ============================================================ */
async function traduciCerchiEsistenti() {
  const prodotti = await tutte('products', 'id, name, brand, attributes, translations, import_key, product_variants(id, sku, label, attributes, translations)',
    q => q.like('import_key', 'felgen:%'));
  let n = 0;
  for (const p of prodotti) {
    const finIt = p.attributes?.finitura || '';
    const prefix = `${p.brand} `;
    let model = p.name.startsWith(prefix) ? p.name.slice(prefix.length) : p.name;
    if (finIt) model = model.replace(new RegExp(`\\s+–\\s+${finIt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
    const fin = { it: finIt, ...finituraIn(finIt, m => avvisa(p.name, m)) };
    const col = coloreIn(p.attributes?.colore);
    const vs = p.product_variants || [];
    const diametri = [...new Set(vs.map(v => v.attributes?.diametro).filter(x => typeof x === 'number'))].sort((a, b) => a - b);
    const forature = [...new Set(vs.map(v => String(v.attributes?.foratura || '').replace('x', '×')).filter(Boolean))];
    const breve = descrizioneCerchio({ brand: p.brand, model, fin, n: vs.length, diametri: diametri.length ? diametri : [null], forature });
    const cat = { de: 'Leichtmetallfelgen', fr: 'Jantes en alliage', en: 'Alloy wheels' };
    const tr = { ...(p.translations || {}) };
    let cambiato = false;
    for (const l of ALTRE) {
      if (tr[l]?.name) continue;
      const name = finIt ? `${p.brand} ${model} – ${fin[l]}` : `${p.brand} ${model}`;
      tr[l] = {
        name, short_description: breve[l], seo_title: `${name} | ${cat[l]}`.slice(0, 120), seo_description: breve[l].slice(0, 320),
        attributes: { ...(p.attributes?.colore ? { colore: col[l] } : {}), ...(finIt ? { finitura: fin[l] } : {}) }
      };
      cambiato = true;
    }
    if (cambiato && !DRY) must(await db.from('products').update({ translations: tr }).eq('id', p.id), `traduzioni ${p.name}`);
    // varianti con finitura o nota diverse dal prodotto
    for (const v of vs) {
      const a = v.attributes || {};
      if (!a.finitura && !a.nota) continue;
      if (v.translations && Object.keys(v.translations).length) continue;
      const vt = {};
      for (const l of ALTRE) {
        let label = v.label;
        const ta = {};
        if (a.finitura) { const f = finituraIn(a.finitura, m => avvisa(v.sku, m))[l]; label = label.replace(a.finitura, f); ta.finitura = f; }
        if (a.nota) {
          const nt = a.nota.split(', ').map(x => NOTE_VARIANTE[x]?.[l] || x).join(', ');
          label = label.replace(a.nota, nt); ta.nota = nt;
        }
        vt[l] = { label, attributes: ta };
      }
      if (!DRY) must(await db.from('product_variants').update({ translations: vt }).eq('id', v.id), `traduzioni ${v.sku}`);
    }
    if (cambiato) n++;
    if (DRY && n <= 3 && cambiato) console.log(`  · ${p.name} → ${tr.de.name} / ${tr.fr.name} / ${tr.en.name}`);
  }
  console.log(`✓ cerchi già in catalogo tradotti: ${n} su ${prodotti.length}${DRY ? ' (prova, nulla salvato)' : ''}`);
}

/* ============================================================
   AVVIO
   ============================================================ */
console.log(`\nImport listini · ${tipo}${DRY ? ' · PROVA (nessuna scrittura)' : ''}`);
if (tipo === 'traduzioni-cerchi') {
  await traduciCerchiEsistenti();
} else {
  let prodotti, extra = {};
  if (tipo === 'wf') prodotti = leggiWF(files[0]);
  if (tipo === 'brock') prodotti = leggiBrock(files[0]);
  if (tipo === 'mam') prodotti = leggiMAM(files[0]);
  if (tipo === 'mts') {
    const r = leggiMTS(files);
    prodotti = r.prodotti;
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dati');
    const trad = {};
    for (const l of ['it', 'fr', 'en']) {
      const f = path.join(dir, `mts-testi-${l}.json`);
      if (fs.existsSync(f)) trad[l] = JSON.parse(fs.readFileSync(f, 'utf8'));
      else avvisa('traduzioni', `manca ${path.basename(f)}: note di montaggio in ${l} lasciate in tedesco`);
    }
    descrizioniMTS(prodotti, trad);
    extra = { veicoli: r.veicoli, testi: r.testi, trad };
  }
  const nVar = prodotti.reduce((s, p) => s + p.varianti.length, 0);
  const nFit = prodotti.reduce((s, p) => s + (p.fitments?.length || 0), 0);
  const perCat = {};
  for (const p of prodotti) perCat[p.category] = (perCat[p.category] || 0) + 1;
  console.log(`  → ${prodotti.length} prodotti, ${nVar} varianti${nFit ? `, ${nFit} compatibilità, ${extra.veicoli.length} veicoli` : ''}`);
  console.log(`  per categoria: ${Object.entries(perCat).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  if (DRY) {
    for (const p of prodotti.slice(0, 12)) console.log(`  · [${p.category}] ${p.name}  (${p.varianti.length} var.)  ${p.currency} ${p.varianti.map(v => v.price).filter(Boolean).sort((a, b) => a - b)[0] ?? '—'}\n      de: ${p.translations.de?.name}\n      ${p.short_description}`);
  } else {
    await scrivi(prodotti, extra);
  }
}
if (avvisi.length) {
  console.log(`\nAvvisi (${avvisi.length}):`);
  const unici = [...new Set(avvisi)];
  const mostra = unici.length > 60 ? unici.slice(0, 60) : unici;
  mostra.forEach(a => console.log('  ! ' + a));
  if (unici.length > 60) console.log(`  … e altri ${unici.length - 60}`);
}
