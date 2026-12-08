/* ============================================================
   REMUS MOTO — remus_moto_stammdaten.csv (Aerotechnik).
   Nomi e descrizioni del fornitore sono in tedesco: qui diventano
   caratteristiche (tipo, linea, materiale, omologazione…) e da queste
   nascono nomi e testi nelle quattro lingue. Solo funzioni pure.
   Usato da scripts/import-listini.mjs (tipo "aerotechnik").
   ============================================================ */
import { pulito, per4, stesso, TIPI_SCARICO } from './aerotechnik.mjs';

const T = (it, de, fr, en) => ({ it, de, fr, en });
const T3 = (it, fr, en) => ({ it, fr, en });   // testi senza tedesco (il tedesco resta quello del fornitore)
const anno2 = s => { const y = Number(s); return y >= 40 ? 1900 + y : 2000 + y; };
const minuscola = s => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const maiuscola = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const num = (s, l) => (l === 'en' ? String(s).replace(',', '.') : String(s).replace('.', ','));
const numOk = s => /^\d+(?:[.,]\d+)?$/.test(s);

/* ============================================================
   VEICOLI ("KTM 390 Duke MY 21- (Euro 5) 1-cylinder, 4-stroke 32 kW")
   ============================================================ */
const MARCHE_MOTO = [
  [/^BMW\b/i, 'BMW Motorrad'], [/^HARLEY[- ]DAVIDSON®?/i, 'Harley-Davidson'], [/^KTM\b/i, 'KTM'], [/^HONDA\b/i, 'Honda Moto'],
  [/^TRIUMPH\b/i, 'Triumph'], [/^YAMAHA\b/i, 'Yamaha'], [/^VESPA\b/i, 'Vespa'], [/^PIAGGIO\b/i, 'Piaggio'], [/^DUCATI\b/i, 'Ducati'],
  [/^HUSQVARNA\b/i, 'Husqvarna'], [/^KAWASAKI\b/i, 'Kawasaki'], [/^SUZUKI\b/i, 'Suzuki Moto'], [/^MOTO GUZZI\b/i, 'Moto Guzzi'],
  [/^CF ?MOTO\b/i, 'CFMOTO'], [/^ROYAL ENFIELD\b/i, 'Royal Enfield'], [/^INDIAN\b/i, 'Indian'], [/^LAMBRETTA\b/i, 'Lambretta'],
  [/^BENELLI\b/i, 'Benelli'], [/^VICTORY\b/i, 'Victory'], [/^APRILIA\b/i, 'Aprilia'], [/^MV AGUSTA\b/i, 'MV Agusta']
];
const SCOOTER = /^(?:C \d{3}\b|X-ADV\b|NC Integra\b)/;
/** grafie dei modelli rese uniformi */
const MODELLI_MOTO = [
  [/^(\d{3}) (Svartpilen|Vitpilen)\b/, '$2 $1'], [/^Z (\d{3})\b/, 'Z$1'], [/\bT (\d{3})\b/, 'T$1'], [/\bblack\b/, 'Black'],
  [/^Trans-Alp XL 750$/, 'Transalp XL750'], [/^S 1000XR$/, 'S 1000 XR'], [/^CRF ?1000L? /, 'CRF1000L '],
  [/^125 \/ GTS 125 Vergasermodell$/, 'GTS 125 (Carb.)'], [/\s*,\s*/g, ' / '], [/\s*\/\s*/g, ' / '], [/\s+/g, ' ']
];
// dove finisce il modello e iniziano i dati (anni, norma, potenza, codici)
const INIZIO_DATI = /\s(?=\(|MY\s*\d|Euo?ro\s*\d|(?:\d{1,2}\/)?(?:19|20)\d\d\s*(?:=>|-)|\d\d\s*(?:-|=>)|ab\s+\d\d\b|\d+(?:[.,]\d+)?\s*kW\b|\d-cy|Twin-Cylinder|twin cylinder|V-Twin|\d-stroke|(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{3,6}[a-z]?,)/i;

function anniMoto(d) {
  let m;
  if ((m = d.match(/(?:\b(\d{1,2})\/)?\b((?:19|20)\d\d)\s*(?:=>|->)/))) return [Number(m[2]), null, m[1] ? Number(m[1]) : null];
  // l'anno di fine non è mai un numero seguito da decimali o da "kW" ("14- 38.3 kW" = dal 2014, 38,3 kW)
  if ((m = d.match(/\b((?:19|20)\d\d)\s*-\s*((?:19|20)\d\d)?(?![\d.,]|\s*kW)/i))) return [Number(m[1]), m[2] ? Number(m[2]) : null];
  if ((m = d.match(/\bMY\s*((?:19|20)\d\d)\b/i))) return [Number(m[1]), null];
  if ((m = d.match(/\bMY\s*(\d\d)\s*-\s*(\d\d)?(?![\d.,]|\s*kW)/i))) return [anno2(m[1]), m[2] ? anno2(m[2]) : null];
  if ((m = d.match(/\bMY\s*(\d\d)(?!\d)/i))) return [anno2(m[1]), null];
  if ((m = d.match(/\bab\s*(\d\d)(?!\d)/i))) return [anno2(m[1]), null];
  if ((m = d.match(/(?:^|\s)(\d\d)\s*-\s*(\d\d)?(?![\d.,]|\s*kW)/i))) return [anno2(m[1]), m[2] ? anno2(m[2]) : null];
  return [null, null];
}
const euroDi = d => { const m = d.match(/\bEuo?ro\s*(\d\+?(?:\s*\/\s*\d\+?)*)/i); return m ? `Euro ${m[1].replace(/\s+/g, '')}` : ''; };
const kwDi = d => { const m = d.match(/(\d+(?:[.,]\d+)?)\s*kW\b/i); return m ? Math.round(Number(m[1].replace(',', '.'))) : null; };
function codiciTipo(d) {
  const r = d.replace(/\(?\bEuo?ro\s*\d\+?(?:\s*\/\s*\d\+?)*\)?/gi, ' ').replace(/\d+(?:[.,]\d+)?\s*kW\b/gi, ' ')
    .replace(/\bMY\s*\d+/gi, ' ').replace(/\b(?:\d{1,2}\/)?(?:19|20)\d\d\b/g, ' ')
    .replace(/\b\d-cy\w*|\b\d-stroke|\btwin[- ]cylinder|\bv-twin|\bboxer|\bengine\b|\bab\b|\bMono\b/gi, ' ').replace(/\bLC 4\b/, 'LC4');
  const c = [...r.matchAll(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{2,6}[a-z]?\b|\b(?:MD|MH|WDMO)\b/g)].map(m => m[0]);
  return [...new Set(c)].join(' ');
}
function altraMoto(resto) {
  const i = resto.search(INIZIO_DATI);
  let model = (i < 0 ? resto : resto.slice(0, i)).replace(/[\s,]+$/, '');
  const dati = i < 0 ? '' : resto.slice(i);
  for (const [re, to] of MODELLI_MOTO) model = model.replace(re, to);
  return { model: model.trim(), engine: euroDi(dati), type_code: codiciTipo(dati), kw: kwDi(dati), anni: anniMoto(dati) };
}
/** Harley-Davidson: "Touring (Euro 3) FLHR Road King 09-13", "Softail, ST1 (Euro 4), Milwaukee - Eight 18- Breakout 107 (FXBR)" */
const COD_HD = /\b(XL ?\d{3,4}[A-Z]{0,2}(?: AN[VX])?|F[LX][A-Z]{1,7})\b/;
function harley(resto) {
  const s = resto.replace(/\s+/g, ' ').trim();
  const fam = maiuscola(((s.match(/^(Dyna|Softail|Sportster|Touring)\b/i) || [])[1] || '').toLowerCase());
  const motore = /Milwaukee[\s-]*Eight/i.test(s) ? 'Milwaukee-Eight' : '';
  const euro = euroDi(s);
  let nome = '', cod = '', anni;
  const due = s.match(/\s(\d+) \(([A-Z][A-Z0-9 ]+)\)\/(\d+) \(([A-Z][A-Z0-9 ]+)\)$/);
  const una = s.match(/\s\(([A-Z][A-Z0-9 ]+)\)$/);
  if (due || una) {
    const fine = due ? due.index : una.index;
    const testa = s.slice(0, fine);
    const mAnni = [...testa.matchAll(/\s(\d\d)\s*-\s*(\d\d)?(?=\s|$)/g)].pop();
    nome = mAnni ? testa.slice(mAnni.index + mAnni[0].length) : testa;
    if (due) { nome = `${nome} ${due[1]}/${due[3]}`; cod = `${due[2]}/${due[4]}`; } else cod = una[1];
    anni = anniMoto(s);
  } else {
    const mc = s.match(COD_HD);
    if (!mc) return null;
    cod = mc[1];
    nome = s.slice(mc.index + mc[0].length);
    const fin = nome.match(/\s(\d\d)$/);   // "Cross Bones 11": un solo anno
    if (fin) { anni = [anno2(fin[1]), anno2(fin[1])]; nome = nome.slice(0, fin.index); }
    else anni = anniMoto(nome.replace(/\bMY\b.*$/, '')) ;
    nome = nome.replace(/\s\d\d\s*-\s*(\d\d)?\s*$/, '');
  }
  nome = nome.replace(/\s+/g, ' ').trim();
  if (!nome) return null;
  return { model: `${nome} (${cod.replace(/\s+/g, ' ')})`, engine: [fam, motore, euro].filter(Boolean).join(', '), type_code: '', kw: kwDi(s), anni };
}
/** stringa della colonna Fahrzeug → veicolo (null se non è una moto riconosciuta) */
export function veicoloMoto(raw) {
  const orig = pulito(raw).replace(/\s+/g, ' ');
  if (!orig) return null;
  const s = orig.replace(/®/g, '');
  const mm = MARCHE_MOTO.find(([re]) => re.test(s));
  if (!mm) return null;
  const make = mm[1];
  const resto = s.replace(mm[0], '').trim();
  const v = make === 'Harley-Davidson' ? harley(resto) : altraMoto(resto);
  if (!v || !v.model) return null;
  const [yf, yt, mese] = v.anni;
  const years = yf ? `${mese ? `${String(mese).padStart(2, '0')}/${String(yf).slice(2)}` : yf} -${yt ? ' ' + yt : ''}` : '';
  const body = /^(?:Vespa|Lambretta|Piaggio)$/.test(make) || SCOOTER.test(v.model) ? 'scooter' : 'motorcycle';
  return { make, model: v.model.slice(0, 120), engine: v.engine, type_code: v.type_code || '', years, year_from: yf, year_to: yt, power_kw: v.kw, fuel: 'petrol', body, raw: orig };
}
/** "KTM 1290 Super Adventure R, 1290 Super Adventure S …" */
export function riassuntoMoto(vs, max = 2) {
  const perMarca = new Map();
  for (const v of vs) { if (!perMarca.has(v.make)) perMarca.set(v.make, new Set()); perMarca.get(v.make).add(v.model.replace(/\s\([A-Z0-9 /]+\)$/, '')); }
  const parti = [];
  let n = 0, tot = 0;
  for (const [mk, ms] of perMarca) {
    tot += ms.size;
    const lst = [...ms].slice(0, Math.max(0, max - n));
    if (lst.length) { parti.push(`${mk.replace(/ (?:Motorrad|Moto)$/, '')} ${lst.join(', ')}`); n += lst.length; }
  }
  return parti.join(', ') + (tot > n ? ' …' : '');
}

/* ============================================================
   NOME DEL FORNITORE → CARATTERISTICHE
   ============================================================ */
export const TIPI_MOTO = {
  completo: { nome: T('Impianto di scarico completo', 'Komplettanlage', "Ligne d'échappement complète", 'Full exhaust system'), attr: 'completo' },
  slipon: { nome: T('Terminale slip-on', 'Slip-On', 'Silencieux slip-on', 'Slip-on silencer'), attr: 'slipon' },
  silenziatore: { nome: T('Silenziatore', 'Schalldämpfer', 'Silencieux', 'Silencer'), attr: 'silenziatore' },
  sportivo: { nome: T('Scarico sportivo', 'Sportauspuff', 'Échappement sport', 'Sports exhaust'), attr: 'sport' },
  collettore: { nome: T('Collettore', 'Krümmer', 'Collecteur', 'Header'), attr: 'collettore' },
  raccordo: { nome: T('Tubo di raccordo', 'Verbindungsrohr', 'Tube de raccordement', 'Connection tube'), attr: 'tubi' },
  presilenziatore: { nome: T('Pre-silenziatore', 'Vorschalldämpfer', 'Pré-silencieux', 'Pre-silencer'), attr: 'silenziatore' },
  catalizzatore: { nome: T('Catalizzatore a innesto', 'Einsteckkatalysator', 'Catalyseur à insérer', 'Plug-in catalytic converter'), attr: 'catalizzatore' },
  fondello: { nome: T('Fondello', 'Endkappe', 'Embout', 'End cap'), attr: 'fondello' },
  powerring: { nome: T('Power ring', 'Powerring', 'Power ring', 'Power ring'), attr: 'accessori' },
  inserto: { nome: T('Inserto dB killer', 'Soundeinsatz', 'Chicane dB killer', 'dB killer insert'), attr: 'accessori' },
  ersatzrohr: { nome: T('Tubo sostitutivo della valvola', 'Klappenersatzrohr', 'Tube de remplacement de la valve', 'Valve replacement pipe'), attr: 'tubi' },
  paracalore: { nome: T('Paracalore', 'Hitzeschutz', 'Protection thermique', 'Heat shield'), attr: 'accessori' },
  supporto: { nome: T('Supporto', 'Halter', 'Support', 'Bracket'), attr: 'accessori' },
  supportoSil: { nome: T('Supporto del silenziatore', 'Schalldämpferhalter', 'Support de silencieux', 'Silencer bracket'), attr: 'accessori' },
  supportoSet: { nome: T('Set di supporti aggiuntivi', 'Zusatzhalterset', 'Kit de supports supplémentaires', 'Additional bracket set'), attr: 'accessori' },
  supportoPedana: { nome: T('Supporto pedana sostitutivo', 'Fußrasten-Ersatzhalter', 'Support de repose-pied de remplacement', 'Replacement footrest bracket'), attr: 'accessori' },
  montaggio: { nome: T('Kit di montaggio', 'Montageset', 'Kit de montage', 'Mounting kit'), attr: 'accessori' },
  prolunga: { nome: T('Prolunga', 'Verlängerung', 'Rallonge', 'Extension'), attr: 'accessori' }
};
const LINEE = [
  [/\bDouble MESH\b/i, 'Double MESH'], [/\bMESH\b/, 'MESH'], [/\bNXT\b/, 'NXT'], [/\bBLACK HAWK\b/i, 'Black Hawk'], [/\bBoostR\b/i, 'BoostR'],
  [/\bHEXACONE\b/i, 'Hexacone'], [/\bHYPERCONE\b/i, 'Hypercone'], [/\bPOWERCONE\b/i, 'Powercone'], [/\bCUSTOMCONE\b/i, 'Customcone'],
  [/\bOKAMI\b/i, 'Okami'], [/\bREVOLUTION GP\b/i, 'Revolution GP'], [/\bREVOLUTION\b/i, 'Revolution'], [/\bROXX\b/i, 'Roxx'],
  [/\bGRAND PRIX\b/i, 'Grand Prix'], [/\bFREERIDE\b/i, 'Freeride'], [/\bINNOVATION\b/i, 'Innovation'], [/\bRS 2\.0\b/, 'RS 2.0'],
  [/\b(?:REMUS|Endkappe) RS\b/, 'RS'], [/\b8 2\.0\b/, '8 2.0'], [/\bREMUS 8\.2\b/, '8.2'], [/\bREMUS 8\b/i, '8'], [/\bNOTTE\b/, 'Notte'],
  [/\bRSC Dual Flow\b/, 'RSC Dual Flow'], [/\bRSC\b/, 'RSC'], [/\bVertical\b/, 'Vertical'], [/\bCLASSIC SPORT\b/, 'Classic Sport'],
  [/\bSPORT FLOW\b/i, 'Sport Flow'], [/\bOFFROAD\b/i, 'Offroad'], [/\bGP Look\b/, 'GP Look'], [/\bRETRO\b/, 'Retro'], [/\bCUSTOM\b/i, 'Custom']
];
const FORME = [
  [/„?\bStraight-thru Slash Cut\b“?/i, 'Straight-thru Slash Cut'], [/„?\bSlash[- ]Cut\b“?/i, 'Slash Cut'], [/„?\bStraight End\b“?/i, 'Straight End'],
  [/„?\bShort Cut\b“?/i, 'Short Cut'], [/„?\bTapered\b“?/i, 'Tapered'], [/„?\bPerforated\b“?/i, 'Perforated'], [/„?\bRolled Up\b“?/i, 'Rolled Up'],
  [/\bKrümmer RS\b/, 'RS'], [/\bV([12])\b/, 'V$1']
];
export const MATERIALI = {
  inox: T('acciaio inox', 'Edelstahl', 'acier inoxydable', 'stainless steel'), titanio: T('titanio', 'Titan', 'titane', 'titanium'),
  carbonio: T('carbonio', 'Carbon', 'carbone', 'carbon'), alluminio: T('alluminio', 'Aluminium', 'aluminium', 'aluminium')
};
const FINITURE = {
  schwarz: T('nero', 'schwarz', 'noir', 'black'), matt: T('opaco', 'matt', 'mat', 'matt'), chrom: T('cromato', 'verchromt', 'chromé', 'chrome-plated'),
  poliert: T('lucidato', 'poliert', 'poli', 'polished'), gebuerstet: T('spazzolato', 'gebürstet', 'brossé', 'brushed'),
  schwarzgruen: T('nero/verde', 'schwarz/grün', 'noir/vert', 'black/green'), silber: T('argento', 'silber beschichtet', 'argent', 'silver')
};
const FIN_RE = '(schwarz\\s*\\/\\s*grün|schwarz und grün|schwarz beschichtet|schwarz|black|matt|chrom|gebürstet|brushed|poliert|silber beschichtet)';
const chiaveFin = w => {
  const s = w.toLowerCase();
  if (/grün/.test(s)) return 'schwarzgruen';
  if (/^(?:schwarz|black)/.test(s)) return 'schwarz';
  if (s === 'matt') return 'matt';
  if (s === 'chrom') return 'chrom';
  if (/gebürstet|brushed/.test(s)) return 'gebuerstet';
  if (s === 'poliert') return 'poliert';
  if (/silber/.test(s)) return 'silber';
  return null;
};
/** "acciaio inox nero", "Edelstahl schwarz", "acier inoxydable noir", "black stainless steel" */
export function frMat(mats, fin, l) {
  const m = mats.map(k => MATERIALI[k][l]);
  const f = fin ? FINITURE[fin][l] : '';
  if (!m.length) return f;
  const ms = m.join('/');
  if (!f) return ms;
  return l === 'en' ? `${f} ${ms}` : `${ms} ${f}`;
}

/* caratteristiche riconosciute nel nome: [regex, chiave, testo | (m, f) => testo] (in ordine: frasi lunghe prima) */
const F = {
  custom22: T('collettori anteriore e posteriore con paracalore, catalizzatori Euro 4, 2 silenziatori Custom e adattatori per le pedane posteriori',
    'vorderer und hinterer Krümmer inkl. Hitzeschutzblechen, Euro-4-Katalysatoren, 2 CUSTOM Schalldämpfer und Adapter für die hinteren Fußrasten',
    'collecteurs avant et arrière avec protections thermiques, catalyseurs Euro 4, 2 silencieux Custom et adaptateurs pour les repose-pieds arrière',
    'front and rear headers with heat shields, Euro 4 catalytic converters, 2 Custom silencers and adaptors for the rear footrests'),
  dueSil: T('con 2 silenziatori Custom', 'mit 2 CUSTOM Schalldämpfern', 'avec 2 silencieux Custom', 'with 2 Custom silencers'),
  compRacing: T('collettore, tubo di raccordo racing e silenziatore', 'Krümmer, Racing-Verbindungsrohr und Schalldämpfer', 'collecteur, tube de raccordement racing et silencieux', 'header, racing connection tube and silencer'),
  compPresil: T('collettore, pre-silenziatore e silenziatore', 'Krümmer, Vorschalldämpfer und Schalldämpfer', 'collecteur, pré-silencieux et silencieux', 'header, pre-silencer and silencer'),
  insertoRim: T('con dB killer removibile', 'mit herausnehmbarem Soundeinsatz', 'avec chicane dB killer amovible', 'with removable dB killer'),
  inserto: T('con dB killer', 'mit Soundeinsatz', 'avec chicane dB killer', 'with dB killer'),
  inserti: T('con dB killer', 'inkl. Soundeinsätze', 'avec chicanes dB killer', 'with dB killers'),
  fondelliScelta: T('con fondelli a scelta', 'mit wählbaren Endkappen', 'avec embouts au choix', 'with selectable end caps'),
  senzaFondello: T('senza fondello', 'ohne Endkappe', 'sans embout', 'without end cap'),
  fondelloLuce: T('con fondello illuminato', 'mit beleuchteter Endkappe', 'avec embout lumineux', 'with illuminated end cap'),
  asc: T('con valvola ASC comandata via CAN-Bus', 'mit ASC (CAN-Bus-gesteuertes Klappensystem)', 'avec valve ASC pilotée par CAN-Bus', 'with CAN bus controlled ASC valve'),
  ecs: T('con valvola di scarico elettronica ECS e radiocomando', 'mit ECS (elektronisch gesteuerte Abgasklappe mit Funkfernbedienung)', "avec valve d'échappement électronique ECS et télécommande", 'with ECS electronic exhaust valve and remote control'),
  noEcs: T('non combinabile con ECS', 'nicht mit ECS kombinierbar', "non combinable avec l'ECS", 'not compatible with ECS'),
  mcs: T('con sistema MCS', 'mit MCS-System', 'avec système MCS', 'with MCS system'),
  sc15: T('con sistema SC15', 'mit SC15-System', 'avec système SC15', 'with SC15 system'),
  senzaValvola: T('senza valvola di controllo', 'ohne Steuerklappe', 'sans valve de contrôle', 'without control valve'),
  paracaloreCarbon: T('con paracalore in carbonio', 'mit Carbon-Hitzeschutz', 'avec protection thermique en carbone', 'with carbon heat shield'),
  paracalore: T('con paracalore', 'mit Hitzeschutz', 'avec protection thermique', 'with heat shield'),
  senzaParacalore: T('senza paracalore', 'ohne Hitzeschutzblech', 'sans protection thermique', 'without heat shield'),
  raccordo: T('con tubo di raccordo', 'mit Verbindungsrohr', 'avec tube de raccordement', 'with connection tube'),
  raccordoRacing: T('con tubo di raccordo racing', 'mit Racing-Verbindungsrohr', 'avec tube de raccordement racing', 'with racing connection tube'),
  raccordoAlto: T('con tubo di raccordo alto', 'mit hochgezogenem Verbindungsrohr', 'avec tube de raccordement relevé', 'with high-mounted connection tube'),
  raccordoBasso: T('con tubo di raccordo basso', 'mit tiefem Verbindungsrohr', 'avec tube de raccordement bas', 'with low-mounted connection tube'),
  alto: T('in posizione alta', 'hochgezogen', 'relevé', 'high-mounted'),
  piuRaccordo: T('con tubo di raccordo in acciaio inox', 'mit Edelstahl-Verbindungsrohr', 'avec tube de raccordement en acier inoxydable', 'with stainless steel connection tube'),
  conPresil: T('con pre-silenziatore', 'mit Vorschalldämpfer', 'avec pré-silencieux', 'with pre-silencer'),
  alPostoPresil: T('al posto del pre-silenziatore originale', 'anstelle des originalen Vorschalldämpfers', 'à la place du pré-silencieux d\'origine', 'replaces the original pre-silencer'),
  alPostoColl: T('al posto del collettore di serie', 'anstelle des Serienkrümmers', 'à la place du collecteur d\'origine', 'replaces the stock header'),
  alPostoCat: T('al posto del catalizzatore di serie', 'anstelle des Serienkatalysators', 'à la place du catalyseur d\'origine', 'replaces the stock catalytic converter'),
  passendRaccordo: T('abbinabile al tubo di raccordo Remus', 'passend zu Remus Verbindungsrohr', 'compatible avec le tube de raccordement Remus', 'matches the Remus connection tube'),
  conici: T('con tubi conici', 'mit konifizierten Rohren', 'avec tubes coniques', 'with tapered pipes'),
  pedane: T('montaggio sulle pedane passeggero', 'Montage mit Soziusfußrasten', 'montage sur les repose-pieds passager', 'mounts on the passenger footrests'),
  noBorse: T('non compatibile con le borse laterali', 'nicht mit Seitenkoffern kombinierbar', 'incompatible avec les valises latérales', 'not compatible with side cases'),
  blende: T('la cover originale dello scarico resta montata', 'Original-Auspuffblende bleibt bestehen', "le cache d'origine de l'échappement est conservé", 'the original exhaust cover is retained'),
  senzaPedana: T('senza pedana passeggero', 'Soziusfußraste entfällt', 'sans repose-pied passager', 'passenger footrest removed'),
  fondelloAnod: T('con fondello in alluminio anodizzato', 'mit eloxierter Alu-Endkappe', 'avec embout en aluminium anodisé', 'with anodised aluminium end cap'),
  fondelloNC: T('fondello nero/cromato', 'Endkappe schwarz-chrom', 'embout noir/chromé', 'black/chrome end cap'),
  fascettaArancio: T('fascetta arancione', 'Schelle orange', 'collier orange', 'orange clamp'),
  fascettaOpaca: T('fascetta opaca', 'Schelle matt', 'collier mat', 'matt clamp'),
  lucidoSpecchio: T('lucidato a specchio', 'hochglanzpoliert', 'poli miroir', 'mirror-polished'),
  lucidoOpaco: T('satinato', 'mattpoliert', 'satiné', 'satin-polished'),
  fresato: T('con fondello in alluminio fresato dal pieno', 'mit gefräster Aluminium-Endkappe', 'avec embout en aluminium usiné dans la masse', 'with machined aluminium end cap'),
  fresatoBreve: T('fresato dal pieno', 'gefräst', 'usiné dans la masse', 'machined'),
  viti: T('viti incluse', 'inkl. Schrauben', 'vis incluses', 'screws included'),
  kugel: T('con attacco a sfera per il silenziatore sportivo, materiale di montaggio incluso', 'mit Kugelanschluss zur Montage des Sportschalldämpfers, inkl. Montagematerial', 'avec raccord à rotule pour le silencieux sport, matériel de montage inclus', 'with ball joint for the sport silencer, mounting hardware included'),
  conColl: T('con collettore', 'inkl. Krümmer', 'avec collecteur', 'with header'),
  altePrest: T('ad alte prestazioni', 'Hochleistungsanlage', 'haute performance', 'high-performance')
};
const REGOLE_FEAT = [
  [/bestehend aus vorderem und hinterem Krümmer inkl\. Hitzeschutzblechen, Euro 4 Kats\., 2 CUSTOM Schalldämpfer und Adapter für die hinteren Fußrasten/, 'custom22'],
  [/mit 2 x CUSTOM Schalldämpfer/, 'dueSil'],
  [/\(Krümmer, Racing Verbindungsrohr und Schalldämpfer\)/, 'compRacing'], [/\(Krümmer, Vorschalldämpfer und Schalldämpfer\)/, 'compPresil'],
  [/\b(?:Edelstahl|Titan) Krümmer \((?:4-2-1)\) (?:mit konifizierten Rohren )?& Voll-?[Tt]itan (?:Race |Racing )?(?:OKAMI |HEXACONE )?Schalldämpfer(?: mit Soundeinsatz)?/, 'comp421'],
  [/\bHochleistungs-?(?:komplettanlage|Racing-Anlage)\b|\bHOCHLEISTUNGS-RACING-ANLAGE\b/i, 'altePrest'],
  [/(?:\bmit |\binkl\. |\b)(?:entnehmbarem|herausnehmbarem|herausnehmbaren)\s+Soundeinsatz\b/, 'insertoRim'],
  [/\binkl\. Soundeinsätze\b/, 'inserti'],
  [/(?:\bmit |\bund )?\b(?:wählbaren?|wechselbaren?)\s+End(?:kappen?|rohre)\b|\bEndkappen? wählbar\b/, 'fondelliScelta'],
  [/\bohne Endkappe\b/, 'senzaFondello'],
  [/\bmit beleuchteter Endkappe\b/, 'fondelloLuce'],
  [/(?:\bmit |\bund )?\bASC(?:\s*[–-]\s*\(CAN-Bus gesteuertes Klappensystem\))?(?: Steuerung)?/, 'asc'],
  [/,?\s*elektronisch gesteuerter Abgasklappe und Funkfernbedienung \(ECS\)|\bmit ECS-System\b/, 'ecs'],
  [/\(nicht mit ECS kombinierbar\)/, 'noEcs'],
  [/\bmit MCS-System\b/, 'mcs'], [/\bmit SC15-System\b/, 'sc15'], [/\bohne Steuerklappe\b/, 'senzaValvola'],
  [/(?:\binkl\.|\bmit)\s*CARBON\s+Hitze(?:schutz)?abdeckung\b/i, 'paracaloreCarbon'],
  [/\bohne Hitzeschutzblech\b/, 'senzaParacalore'],
  [/(?:\binkl\.|\bmit)\s*Hitzeschutz(?:blech(?:en)?|abdeckung)?\b|\((?:inkl\.|mit) Hitzeschutz\)/, 'paracalore'],
  [/\bmit (?:Racing )?(?:Verbindungsrohr|VBR) (?:hochgezogen)\b/, 'raccordoAlto'], [/\bmit (?:Verbindungsrohr|VBR) tief\b/, 'raccordoBasso'],
  [/(?:\bmit|\binkl\.)\s+Racing\s+Verbindungsrohr\b/, 'raccordoRacing'],
  [/\+ Edelstahl Verbindungsrohr\b/, 'piuRaccordo'],
  [/(?:\bmit|\binkl\.)\s+(?:Verbindungsrohr|VBR)\b|\(mit Verbindungsrohr\)/, 'raccordo'],
  [/\bhochgezogen\b/, 'alto'],
  [/\bmit Vorschalldämpfer\b/, 'conPresil'],
  [/\banstelle (?:des |dem )?(?:originale[nm]? )?Vorschalldämpfers?\b|\bVorschalldämpfer entfällt\b/, 'alPostoPresil'],
  [/\banstelle Serienkrümmer\b/i, 'alPostoColl'], [/\banstelle SerienKat\./i, 'alPostoCat'],
  [/\bpassend zu Remus Verbindungsrohr\b/, 'passendRaccordo'],
  [/\bmit konifizierten Rohren\b/, 'conici'], [/\bMontage mit Soziusfußrasten\b/, 'pedane'],
  [/\(nicht mit Seitenkoffer kombinierbar\)/, 'noBorse'], [/\boriginal Auspuffblende bleibt bestehen\b/, 'blende'],
  [/\(Soziusfußraste entfällt\)/, 'senzaPedana'], [/\bmit eloxierter Aluendkappe\b/, 'fondelloAnod'], [/\bEndkappe schwarz-chrom\b/, 'fondelloNC'],
  [/\bSchelle orange\b/, 'fascettaArancio'], [/\bSchelle matt\b/, 'fascettaOpaca'],
  [/\bhochglanz poliert\b/, 'lucidoSpecchio'], [/\bmatt poliert\b/, 'lucidoOpaco'],
  [/\bgefräste Endkappe aus Aluminium\b/, 'fresato'], [/\bgefräst aus\b/, 'fresatoBreve'],
  [/\(Set inkl\. Schrauben\)/, 'viti'], [/\bmit Kugelanschluss zur Montage des Sportschalldämpfers inkl\. Montagematerial\b/, 'kugel'],
  [/\binkl\. Header\b/, 'conColl']
];
function testoComp421(m) {
  const tit = /^Titan/.test(m);
  return T(`collettore 4-2-1 in ${tit ? 'titanio' : 'acciaio inox'} e silenziatore interamente in titanio`,
    `${tit ? 'Titan' : 'Edelstahl'}-Krümmer (4-2-1) und Voll-Titan-Schalldämpfer`,
    `collecteur 4-2-1 en ${tit ? 'titane' : 'acier inoxydable'} et silencieux tout titane`,
    `${tit ? 'titanium' : 'stainless steel'} 4-2-1 header and full-titanium silencer`);
}

/* pezzi interi riconosciuti per nome (accessori dal nome particolare) */
const COLORI_RING = { gold: T('oro', 'gold', 'or', 'gold'), orange: T('arancione', 'orange', 'orange', 'orange'), rot: T('rosso', 'rot', 'rouge', 'red'), schwarz: T('nero', 'schwarz', 'noir', 'black') };
const SPECIALI = [
  [/^Montageset für Fat Bob Komplettanlage$/, 'montaggio', () => T('per impianto completo Fat Bob', 'für Fat-Bob-Komplettanlage', 'pour ligne complète Fat Bob', 'for Fat Bob full system')],
  [/^Montagezubehör für RC - Modelle$/, 'montaggio', () => T('per modelli RC', 'für RC-Modelle', 'pour modèles RC', 'for RC models')],
  [/^Optionaler Halter schwarz für Komplettanlage/, 'supporto', () => T('opzionale nero per impianto completo', 'optional, schwarz, für Komplettanlage', 'optionnel noir pour ligne complète', 'optional black, for full system')],
  [/^Optionaler Halter schwarz für Slip on Varianten/, 'supporto', () => T('opzionale nero per versioni slip-on', 'optional, schwarz, für Slip-On-Varianten', 'optionnel noir pour versions slip-on', 'optional black, for slip-on versions')],
  [/^Optionaler Schalldämpferhalter schwarz/, 'supportoSil', () => T('opzionale, nero', 'optional, schwarz', 'optionnel, noir', 'optional, black')],
  [/^Zusatzhalterset zur Montage ohne Soziusfußrasten$/, 'supportoSet', () => T('per montaggio senza pedane passeggero', 'zur Montage ohne Soziusfußrasten', 'pour montage sans repose-pieds passager', 'for fitting without passenger footrests')],
  [/^Fußrasten Ersatzhalter$/, 'supportoPedana', () => null],
  [/^Edelstahl[- ]Hitzeschutzabdeckung für hochgezogene Auspuffanlage$/, 'paracalore', () => T('in acciaio inox per scarico alto', 'aus Edelstahl für hochgezogene Auspuffanlage', 'en acier inoxydable pour échappement relevé', 'stainless steel, for high-mounted exhaust')],
  [/^Hitzeschutzblech$/, 'paracalore', () => null],
  [/^Klappenersatzrohr$/, 'ersatzrohr', () => null],
  [/^Verbindungsrohr zur Montage der RACING Ersatzrohr (\S+ \S+) bzw\. (\S+ \S+),/, 'raccordo', m => T(`per il tubo sostitutivo racing ${m[1]} o ${m[2]}`, `zur Montage des RACING-Ersatzrohrs ${m[1]} bzw. ${m[2]}`, `pour le tube de remplacement racing ${m[1]} ou ${m[2]}`, `for racing replacement pipe ${m[1]} or ${m[2]}`)],
  [/^Verbindungsrohr REMUS 8 \/ BLACK HAWK$/, 'raccordo', () => T('per Remus 8 / Black Hawk', 'für REMUS 8 / Black Hawk', 'pour Remus 8 / Black Hawk', 'for Remus 8 / Black Hawk')],
  [/^Optionaler Soundeinsatz\b/, 'inserto', () => T('opzionale', 'optional', 'optionnelle', 'optional')],
  [/^RACING Soundeinsatz für Scooter RSC\b/, 'inserto', () => T('racing per scooter RSC', 'Racing, für Scooter RSC', 'racing pour scooter RSC', 'racing, for RSC scooter')],
  [/^Sound Einsatz "Racing"/, 'inserto', () => T('racing', 'Racing', 'racing', 'racing')],
  [/^Verlängerung chrom SET, (\d+) mm \(Set inkl\. Schrauben\), Alu chrom$/, 'prolunga', m => T(`${m[1]} mm in alluminio cromato, viti incluse`, `${m[1]} mm, Alu verchromt, inkl. Schrauben`, `${m[1]} mm en aluminium chromé, vis incluses`, `${m[1]} mm, chrome-plated aluminium, screws included`)],
  [/^Powerring (gold|orange|rot|schwarz)$/, 'powerring', m => COLORI_RING[m[1]]]
];
const AUTO = /^Sportauspuff ((?:Opel|Skoda|Volkswagen) .+?) mit (\d) Endrohren Ø ?(\d+) ?mm$/;

const PRE = [
  [/\b(?:Verindungsrohr|Verbingungsrohr|Verbindunsrohr|Verbindugsrohr)\b/g, 'Verbindungsrohr'], [/\bSchalldämfper\b/g, 'Schalldämpfer'], [/\bEdestahl\b/g, 'Edelstahl'],
  [/\bEdelstahl\s*-\s*(?=[A-ZÄÖÜ])/g, 'Edelstahl '], [/\bEdelstahl,\s*(verchromt|schwarz lackiert|schwarz)\b/g, 'Edelstahl $1'], [/\bverchromt\b|\bchrome\b|\bChrome\b/g, 'chrom'],
  [/\bschwarz lackiert\b/g, 'schwarz'], [/\bink\.(?=\s)/g, 'inkl.'], [/\bincl\.(?=\s)/gi, 'inkl.'], [/\bfuer\b/g, 'für'], [/\bBWM\b/g, 'BMW'],
  [/\bRace\(/g, 'Race ('], [/\bVoll-Titan\b/g, 'Volltitan'], [/\bLinks\/Rechts|LINKS\/RECHTS|links-rechts/g, 'links/rechts'], [/\s+/g, ' ']
];
const OMOL_NEG = /\b(?:keine|ohne|no|nicht)\s+\(?\s*(?:EG|EC|ECE)\b|\bRAC(?:E|ING)\b|\bSPORT\s*\(ohne/i;
const OMOL_POS = /\b(?:EG|EC|ECE|ABE)\b|Genehmigung|genehmigt|Zulassung/i;
const OMOL_VIA = [
  /\b(?:RACE|RACING|Race|Racing|SPORT)\s*\(\s*(?:ohne|keine|no)\b[^)]*\)/g,
  /\b(?:keine|ohne|no|nicht)\s+\(?\s*(?:EG|EC|ECE)\b[^,]*/gi,
  /(?:\binkl\.\s*|\bmit\s+)?\(?\s*\b(?:EG|EC|ECE)\b[-\s)]*(?:\/\s*(?:ABE|EEC))*\*?\s*[-)]?\s*(?:-?\s*(?:Typ)?(?:Genehmigung|Zulassung|genehmigt|type approval|Homologation))?/gi,
  /\bmit Genehmigung\b/g, /\(?\b(?:RACING|RACE)\b\)?/gi, /\bGenehmigung\b/gi
];
/** linea Remus citata in un testo (per i nomi che non la dicono: "2x Slip On Sportauspuff BMW R 18…" → descrizione "CUSTOM Slip On für…") */
export function lineaMoto(testo) {
  const s = pulito(String(testo || '').replace(/<[^>]+>/g, ' ')).slice(0, 160);
  const r = LINEE.find(([re]) => re.test(s));
  return r ? r[1] : '';
}
const VEIC_NOME = /(?:\bfür (?:die )?|\bfor (?:the )?)?\b(?:BMW|KTM|HUSQVARNA|Harley[- ]Davidson|Honda|Kawasaki|Yamaha|Triumph|Ducati|Vespa|Suzuki|Indian|Lambretta|Royal Enfield|CFMOTO)\b®?[^,]*?(?=,|\s(?:Edelstahl|Titan|Carbon|inkl\.|mit\b|Euro\b|Racing\b|links\b|ohne\b|in chrom|Ø|Endkappe|chrom\b|black\b|stahl\b|schwarz\b|matt\b|Stainless\b|Sport Exhaust\b|Sportauspuff\b|\()|$)/gi;
const FUR_ALTRO = /\bfür (?:die )?(?!hochgezogene|Komplettanlage|Slip on|Scooter|RC\b|Fat Bob)[^,]+/g;
const RUMORE = /\b(?:REMUS|Slip[- ]?On|Sport[- ]?Schalldämpfer|Sportschalldämpfer|Schalldämpfer|Sportauspuff(?:anlage)?|Auspuff|sport ?exhaust|Exhaust|Hochleistungs-?komplettanlage|Komplettanlage|Krümmer|Verbindungsrohr|Connection Tube|connecting tube|VBR|Einsteckkatalysator(?:en)?|Endkappe|Vorschalldämpfer|Soundeinsatz|Sound Einsatz|Powerring|Hitzeschutzblech|Klappenersatzrohr|in|und|mit|inkl\.|für|Set|Sport|Stk\.|Euro\s*\d\+?|FL 3 Milwaukee|nineT|G\/S|Bonneville|GW Goldwing|CMX500 Rebel|X-ADV|CB500 Hornet|NX500|CBR500R|SCOOTER|Stainless steel|Edelstahl|Volltitan|Titan|Carbon|Alu(?:minium)?)\b|[,;:()"„“+&–\-\/*.]|\b\d+(?:[.,]\d+)?\b|\bx\b/gi;

/** nome del fornitore → caratteristiche: { tipo, linea, forma, extra, qta, lato, mats, fin, omol, cat, euroCat, dia, pollici, layout, feat[], auto, resto } */
export function analizzaNomeMoto(nome0) {
  let n = pulito(nome0);
  for (const [re, to] of PRE) n = n.replace(re, to);
  n = n.trim();
  const f = { tipo: '', linea: '', forma: '', extra: null, qta: null, lato: '', mats: [], fin: '', omol: null, cat: null, euroCat: '', dia: null, pollici: '', layout: '', feat: [], auto: null, resto: '', norm: n };
  const omol = OMOL_NEG.test(n) ? false : OMOL_POS.test(n) ? true : null;
  f.omol = omol;
  // auto nel listino moto
  const ma = n.match(AUTO);
  if (ma) { f.auto = { perChi: ma[1], n: ma[2], dia: ma[3] }; f.tipo = 'sportivo'; return f; }
  // accessori dal nome particolare
  for (const [re, tipo, ex] of SPECIALI) {
    const m = n.match(re);
    if (m) { f.tipo = tipo; f.extra = ex(m); f.speciale = true; return f; }
  }
  let s = ` ${n} `;
  const via = (re, fn) => { s = s.replace(re, (...m) => { if (fn) fn(...m); return ' '; }); };
  // tipo (sul nome intero)
  const linea = LINEE.find(([re]) => re.test(n));
  f.linea = linea ? linea[1] : '';
  if (/^Endkappe/.test(n)) f.tipo = 'fondello';
  else if (/Komplettanlage|Hochleistungs-?(?:komplett|racing-)anlage/i.test(n)) f.tipo = 'completo';
  else if (/^Einsteckkatalysator/.test(n)) f.tipo = 'catalizzatore';
  else if (/slip[- ]?on/i.test(n)) f.tipo = 'slipon';
  else if (/^(?:Edelstahl )?Vorschalldämpfer|, Vorschalldämpfer passend/.test(n)) f.tipo = 'presilenziatore';
  else if (/Krümmer/.test(n)) f.tipo = 'collettore';
  else if (/Verbindungsrohr|Connection tube|connecting tube/i.test(n)) f.tipo = 'raccordo';
  else if (/Schalldämpfer/.test(n)) f.tipo = 'silenziatore';
  else if (/^(?:RS|RS 2\.0)$/.test(f.linea)) f.tipo = 'slipon';
  else f.tipo = 'sportivo';
  // diametro
  via(/Ø\s*(\d+)\s*mm(?:\s*\((\d)''\))?/, (m, d, p) => { f.dia = Number(d); if (p) f.pollici = p; });
  via(/,\s*(\d{2,3})\s*mm\b/, (m, d) => { if (f.dia == null) f.dia = Number(d); });
  via(/\b(\d{2,3})mm\b/, (m, d) => { if (f.dia == null) f.dia = Number(d); });
  // quantità
  via(/^\s*(\d)\s*x\s+/, (m, q) => { f.qta = Number(q); });
  via(/\((\d) Stk\.\)/, (m, q) => { f.qta = Number(q); });
  // caratteristiche
  for (const [re, k] of REGOLE_FEAT) via(re, m => { if (!f.feat.some(x => x.k === k)) f.feat.push({ k, t: k === 'comp421' ? testoComp421(m) : F[k] }); });
  // catalizzatore
  via(/(?:\bmit|\binkl\.)\s*(?:Euro\s*(\d\+?)\s*)?Kat(?:alysator)?s?\.?(?=\W|$)/, (m, e) => { f.cat = true; if (e) f.euroCat = e; });
  via(/\bEuro (\d\+?) Kat(?:alysator|s)?\.?/, (m, e) => { f.cat = true; f.euroCat = e; });
  via(/\bohne\s*Kat(?:alysator)?\.?(?=\W|$)/, () => { f.cat = false; });
  via(/\bmit Katalysator\b/, () => { f.cat = true; });
  // omologazione (già letta sul nome intero: qui solo tolta dal resto)
  for (const re of OMOL_VIA) via(re);
  // lato, schema
  via(/\b(?:links\/rechts|L\/R|Left\/Right)\b|\(links\/rechts System\)/, () => { f.lato = 'lr'; });
  via(/\boben\/unten\b/, () => { f.lato = 'ou'; });
  via(/\blinks\b/i, () => { f.lato = f.lato || 'l'; });
  via(/\brechts\b/i, () => { f.lato = f.lato || 'r'; });
  via(/\(\s*(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?\s*\)|\b(\d) in (\d)\b/, (m, a, b, c, d, e) => { f.layout = a ? [a, b, c].filter(Boolean).join('-') : `${d}-${e}`; });
  via(/\bab ((?:19|20)\d\d) - ((?:19|20)\d\d)\b/, (m, a, b) => { f.feat.push({ k: 'anni', t: T(`modelli ${a}-${b}`, `Baujahre ${a}–${b}`, `modèles ${a}-${b}`, `${a}-${b} models`) }); });
  // forma, linea
  const forme = [];
  for (const [re, nome] of FORME) via(re, (...m) => { forme.push(nome.replace('$1', m[1])); });
  f.forma = forme.join(' ');
  for (const [re] of LINEE) via(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'));
  // veicolo citato nel nome (i veicoli veri vengono dalla colonna Fahrzeug)
  via(VEIC_NOME); via(FUR_ALTRO);
  // materiale e finitura
  const addMat = k => { if (!f.mats.includes(k)) f.mats.push(k); };
  const addFin = w => { const k = chiaveFin(w); if (k && !f.fin) f.fin = k; };
  via(new RegExp(`\\b(?:Edelstahl|Stainless steel|stahl)(?:\\s+(?:in\\s+)?${FIN_RE})?\\b`, 'gi'), (m, w) => { addMat('inox'); if (w) addFin(w); });
  via(/\bVolltitan\b|\bTitan\b/g, () => addMat('titanio'));
  via(/\bCarbon\b/gi, () => addMat('carbonio'));
  via(new RegExp(`\\bAlu(?:minium)?\\b(?:,?\\s+${FIN_RE})?`, 'gi'), (m, w) => { addMat('alluminio'); if (w) addFin(w); });
  via(new RegExp(`(?:^|[\\s,])(?:in\\s+)?${FIN_RE}(?=[\\s,]|$)`, 'gi'), (m, w) => addFin(w));
  if (!f.mats.length && f.fin && f.fin !== 'chrom') f.mats.push('inox');   // "black", "matt": per Remus è sempre acciaio inox
  // resto non riconosciuto (per il controllo)
  f.resto = s.replace(RUMORE, ' ').replace(/\s+/g, ' ').trim();
  return f;
}

/* ============================================================
   TESTI
   ============================================================ */
export const OMOL_ATTR = {
  si: T('Omologato CE', 'Mit EG-Genehmigung', 'Homologué CE', 'EC approved'),
  no: T('Solo uso in pista (racing)', 'Racing (ohne Zulassung)', 'Usage circuit uniquement (racing)', 'Racing / track use only')
};
const OMOL_NOME = { si: T('omologato CE', 'EG-Genehmigung', 'homologué CE', 'EC approved'), no: T('racing, non omologato', 'Racing, ohne Zulassung', 'racing, non homologué', 'racing, not road legal') };
const OMOL_FRASE = {
  si: T('Versione con omologazione CE.', 'Ausführung mit EG-Genehmigung.', 'Version avec homologation CE.', 'Version with EC type approval.'),
  cond: T(' Le condizioni di validità sono indicate nelle avvertenze.', ' Die Bedingungen dafür stehen in den Hinweisen.', ' Les conditions de validité figurent dans les remarques.', ' The conditions are listed in the notes.'),
  no: T('Versione racing senza omologazione: non ammessa sulle strade pubbliche.', 'Racing-Ausführung ohne EG-Genehmigung: nicht für den öffentlichen Straßenverkehr zugelassen.', 'Version racing sans homologation : non autorisée sur la voie publique.', 'Racing version without EC approval: not permitted on public roads.')
};
const LATI = {
  lr: T('sx/dx', 'links/rechts', 'G/D', 'L/R'), l: T('lato sinistro', 'links', 'côté gauche', 'left side'), r: T('lato destro', 'rechts', 'côté droit', 'right side'),
  ou: T('superiore/inferiore', 'oben/unten', 'haut/bas', 'upper/lower')
};
const PER = { it: 'per', de: 'für', fr: 'pour', en: 'for' };
const catT = f => (f.cat == null ? null : f.cat
  ? (f.euroCat ? T(`con catalizzatore Euro ${f.euroCat}`, `mit Euro-${f.euroCat}-Katalysator`, `avec catalyseur Euro ${f.euroCat}`, `with Euro ${f.euroCat} catalytic converter`) : T('con catalizzatore', 'mit Katalysator', 'avec catalyseur', 'with catalytic converter'))
  : T('senza catalizzatore', 'ohne Katalysator', 'sans catalyseur', 'without catalytic converter'));
const diaT = f => (f.dia ? stesso(`Ø ${f.dia} mm${f.pollici ? ` (${f.pollici}″)` : ''}`) : null);
const layoutT = f => (f.layout ? T(`schema ${f.layout}`, `Bauart ${f.layout}`, `configuration ${f.layout}`, `${f.layout} layout`) : null);
const setT = f => (f.qta > 1 ? T(`set da ${f.qta}`, `${f.qta}er-Set`, `lot de ${f.qta}`, `set of ${f.qta}`) : null);
const matT = f => ((f.mats.length || f.fin) ? per4(l => frMat(f.mats, f.fin, l)) : null);

/** elementi che distinguono prodotti con lo stesso nome (in ordine di importanza) */
export function distintiviMoto(f) {
  const out = [];
  const add = (k, t) => { if (t) out.push({ k: `${k}:${t.de}`, t }); };
  add('cat', catT(f));
  for (const x of f.feat) add(x.k, x.t);
  add('dia', diaT(f)); add('layout', layoutT(f)); add('lato', f.lato ? LATI[f.lato] : null); add('set', setT(f));
  return out;
}
/** nome e descrizione breve nelle quattro lingue */
export function testiMoto(f, veicoli) {
  const tp = TIPI_MOTO[f.tipo].nome;
  const sigla = [f.linea, f.forma].filter(Boolean).join(' ');
  const ex = f.extra;
  const rs = veicoli.length ? riassuntoMoto(veicoli, 2) : '';
  const rsL = veicoli.length ? riassuntoMoto(veicoli, 4) : '';
  const lato = f.lato ? LATI[f.lato] : null, set = setT(f);
  const testa = l => {
    const qual = [lato?.[l], set?.[l]].filter(Boolean).join(', ');
    const base = l === 'de' || l === 'en'
      ? `Remus${sigla ? ' ' + sigla : ''} ${l === 'en' ? minuscola(tp[l]) : tp[l]}${ex ? `, ${ex[l]}` : ''}`
      : `${tp[l]} Remus${sigla ? ' ' + sigla : ''}${ex ? ` ${ex[l]}` : ''}`;
    return `${base}${qual ? ` (${qual})` : ''}`;
  };
  const om = f.omol == null ? null : f.omol ? OMOL_NOME.si : OMOL_NOME.no;
  const mat = f.speciale ? null : matT(f);
  const nome = per4(l => {
    const coda = [mat?.[l], om?.[l]].filter(Boolean).join(', ');
    return `${testa(l)}${rs ? ` ${PER[l]} ${rs}` : ''}${coda ? ` – ${coda}` : ''}`;
  });
  const dett = [mat, ...f.feat.map(x => x.t), catT(f), diaT(f), layoutT(f)].filter(Boolean);
  const breve = per4(l => {
    const d = dett.map(t => t[l]).join(', ');
    const t = l === 'it' ? `${tp.it} originale Remus${sigla ? ' ' + sigla : ''}${ex ? ` ${ex.it}` : ''}`
      : l === 'de' ? `Original Remus${sigla ? ' ' + sigla : ''} ${tp.de}${ex ? `, ${ex.de}` : ''}`
        : l === 'fr' ? `${tp.fr} Remus${sigla ? ' ' + sigla : ''} d'origine${ex ? ` ${ex.fr}` : ''}`
          : `Genuine Remus${sigla ? ' ' + sigla : ''} ${minuscola(tp.en)}${ex ? `, ${ex.en}` : ''}`;
    const q = [lato?.[l], set?.[l]].filter(Boolean).join(', ');
    const om2 = f.omol == null ? '' : ` ${f.omol ? OMOL_FRASE.si[l] + (f.condizioni ? OMOL_FRASE.cond[l] : '') : OMOL_FRASE.no[l]}`;
    return `${t}${q ? ` (${q})` : ''}${rsL ? ` ${PER[l]} ${rsL}` : ''}${d ? `${l === 'fr' ? ' :' : ':'} ${d}` : ''}.${om2}`;
  });
  return { nome, breve };
}

const LATI_SPEC = {
  lr: T('Sinistro e destro', 'Links und rechts', 'Gauche et droite', 'Left and right'), l: T('Sinistro', 'Links', 'Gauche', 'Left'),
  r: T('Destro', 'Rechts', 'Droite', 'Right'), ou: T('Superiore e inferiore', 'Oben und unten', 'Haut et bas', 'Upper and lower')
};
/** schede tecniche: [{ key, val }] (chiavi delle etichette ET di import-listini) */
export function specificheMoto(f) {
  const mat = f.speciale ? null : matT(f), cat = catT(f);
  return [
    { key: 'linea', val: f.linea || null }, { key: 'versione', val: f.forma || null },
    { key: 'materiale', val: mat ? per4(l => maiuscola(mat[l])) : null },
    { key: 'omologazione', val: f.omol == null ? null : f.omol ? OMOL_ATTR.si : OMOL_ATTR.no },
    { key: 'catalizzatore', val: cat ? per4(l => maiuscola(cat[l])) : null },
    { key: 'diametro', val: diaT(f) }, { key: 'lato', val: f.lato ? LATI_SPEC[f.lato] : null }, { key: 'schema', val: f.layout || null }
  ];
}
/** attributi per i filtri della categoria (tipo, materiale, omologazione) nelle quattro lingue */
export function attributiMoto(f) {
  const tp = TIPI_SCARICO[f.auto ? 'sport' : TIPI_MOTO[f.tipo].attr];
  const mats = f.speciale ? [] : f.mats;
  return per4(l => {
    const a = { tipo: tp[l] };
    if (mats.length) a.materiale = maiuscola(mats.map(k => MATERIALI[k][l]).join(' / '));
    if (f.omol != null) a.omologazione = (f.omol ? OMOL_ATTR.si : OMOL_ATTR.no)[l];
    return a;
  });
}

/* ============================================================
   DESCRIZIONE DEL FORNITORE (HTML tedesco) → righe classificate
   ============================================================ */
/** HTML → [{ t, li, sez }] */
export function righeHtml(html) {
  const h = String(html || '').replace(/\r/g, '');
  if (!h.trim() || h.trim() === 'NULL') return [];
  const out = [];
  let sez = null;
  const testo = (x, li) => (li ? [x.replace(/<br\s*\/?>/gi, ' ')] : x.split(/<br\s*\/?>|<\/p>|<p[^>]*>|<\/?ul>|<\/?div[^>]*>|\n/i))
    .map(y => pulito(y.replace(/<[^>]+>/g, '')).replace(/\s+:/g, ':')).filter(Boolean);
  const re = /<h3[^>]*>([\s\S]*?)<\/h3>|<li[^>]*>([\s\S]*?)<\/li>|<span class="desc-headline"[^>]*>([\s\S]*?)<\/span>/gi;
  let last = 0, m;
  const push = (t, li) => {
    if (!li && /^[:=]/.test(t) && out.length) { out[out.length - 1].t += ` ${t}`.replace(/\s+:/, ':'); return; }
    if (!li && /^(?:-|✓)\s*\S/.test(t)) { out.push({ t: t.replace(/^(?:-|✓)\s*/, ''), li: true, sez }); return; }
    out.push({ t, li, sez });
  };
  while ((m = re.exec(h))) {
    for (const t of testo(h.slice(last, m.index), false)) push(t, false);
    if (m[2] != null) for (const t of testo(m[2], true)) push(t, true);
    else sez = pulito(String(m[1] ?? m[3]).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/:$/, '') || sez;
    last = re.lastIndex;
  }
  for (const t of testo(h.slice(last), false)) push(t, false);
  return out;
}

const MAT_PAROLE = [
  [/^(?:Edelstahl schwarz(?: beschichtet)?|Edelstahl in schwarz|schwarze[rm]? Edelstahl)$/i, T('acciaio inox nero', 'Edelstahl schwarz', 'acier inoxydable noir', 'black stainless steel')],
  [/^Edelstahl matt$/i, T('acciaio inox opaco', 'Edelstahl matt', 'acier inoxydable mat', 'matt stainless steel')],
  [/^Edelstahl chrom$/i, T('acciaio inox cromato', 'Edelstahl verchromt', 'acier inoxydable chromé', 'chrome-plated stainless steel')],
  [/^Edelstahl gebürstet$/i, T('acciaio inox spazzolato', 'Edelstahl gebürstet', 'acier inoxydable brossé', 'brushed stainless steel')],
  [/^(?:aus )?(?:rostfreie[mr] )?Edelstahl$|^stainless steel$/i, MATERIALI.inox], [/^Titan$/i, MATERIALI.titanio], [/^Carbon$/i, MATERIALI.carbonio],
  [/^Alu(?:minium)?$/i, MATERIALI.alluminio], [/^Kunststoff$/i, T('plastica', 'Kunststoff', 'plastique', 'plastic')]
];
function materiali(s) {
  const parti = s.split(/\s*(?:\/|,|\boder\b|\bund\b)\s*/).filter(Boolean);
  const tr = parti.map(p => (MAT_PAROLE.find(([re]) => re.test(p.trim())) || [])[1]);
  if (!tr.length || tr.some(x => !x)) return null;
  const sep = s.includes('/') ? '/' : s.includes(' oder ') ? null : ', ';
  return per4(l => (sep ? tr.map(x => x[l]).join(sep) : tr.map(x => x[l]).join({ it: ' o ', de: ' oder ', fr: ' ou ', en: ' or ' }[l])));
}
const PIU = (ps, nm, kg) => {
  if (!numOk(ps) || !numOk(nm) || (kg && !numOk(kg))) return null;
  return per4(l => {
    const pre = { it: 'Aumento di potenza e coppia', de: 'Leistungs- und Drehmomentsteigerung', fr: 'Gain de puissance et de couple', en: 'Power and torque increase' }[l];
    const cv = { it: 'CV', de: 'PS', fr: 'ch', en: 'hp' }[l];
    return `${pre} (+${num(ps, l)} ${cv}, +${num(nm, l)} Nm${kg ? `, −${num(kg, l)} kg` : ''})`;
  });
};
const PESO = (v, u) => {
  if (!numOk(v)) return null;
  return per4(l => `${{ it: 'Peso ottimizzato', de: 'Gewichtsoptimiert', fr: 'Poids optimisé', en: 'Weight-optimised' }[l]} (−${num(v, l)}${u === '%' ? ' %' : ' kg'})`);
};
const SOUND_REMUS = T('Inconfondibile sound Remus', 'Satter REMUS Sound', 'Sonorité Remus caractéristique', 'Signature Remus sound');
/** elenchi puntati del fornitore: [regex, testo | (m) => testo | 'via'] — 'via' = da togliere (omologazione: vale il nome) */
const PUNTI = [
  [/^(?:inkl\.|incl\.|mit|nicht|keine|ohne|racing[^a-z]*|racing anlage,?|racing system,?|racing[- ]auspuff[^a-z]*)?\s*\(?(?:EG|EC|ECE)[-\s)]*(?:\/ABE)?(?:\/EEC)?\s*-?\s*(?:Typ)?(?:Genehmigung|Zulassung|genehmigt|homologation|approved system|type approval|Homologation)?(?: Genehmigung)?[!.]?$/i, 'via'],
  [/^(?:EG genehmigte Anlage|NO EC approved system|EC approved system|Racing Version|RACING ANLAGE|Racing Anlage, KEINE EG Genehmigung|RACING Anlage, Keine EG[- ](?:Genehmigung|Zulassung)|Nicht EG genehmigt|Klappe mit EG-Genehmigung|RACING, KEINE EG(?:[- ](?:Genehmigung|Zulassung)))$/i, 'via'],
  [/^(?:RACING|Racing)[,\s–-]+(?:KEINE|keine|ohne|OHNE)\s.*$/, 'via'],
  [/^(?:OHNE|KEINE|ohne|keine)\s*\((?:ECE|EG)-?\)\s*Zulassung$/i, 'via'],
  [/^(?:54 mm|Durchmesser)$/, 'via'],
  [/^Sportlich(?:er)?,? (?:bassiger, )?sonorer Klang$|^Sporty, sonorous sound$/i, T('Sound sportivo e corposo', 'Sportlicher, sonorer Klang', 'Sonorité sportive et pleine', 'Sporty, full sound')],
  [/^Einzigartiger, sportlicher, sonorer Klang$/i, T('Sound sportivo e corposo, inconfondibile', 'Einzigartiger, sportlicher, sonorer Klang', 'Sonorité sportive et pleine, unique', 'Unique, sporty, full sound')],
  [/^(?:Leistungs- und Drehmomentsteigerung|Performance and torque increase|Performancesteigerung|Leistungssteigerung)$/i, T('Aumento di potenza e coppia', 'Leistungs- und Drehmomentsteigerung', 'Gain de puissance et de couple', 'Power and torque increase')],
  [/^(?:Leistungs- und Drehmomentsteigerung|Performance and torque increase|Leistungssteigerung)\s*\(\s*\+?\s*([\d.,]+)\s*PS\s*(?:,|und|&|sowie)?\s*\+?\s*([\d.,]+)\s*Nm(?: torque)?\s*(?:-\s*([\d.,]+)\s*kg)?\s*\)$/i, m => PIU(m[1], m[2], m[3])],
  [/^\+?\s*([\d.,]+)\s*PS (?:Leistungssteigerung|Performance)(?: und| and)? \+?\s*([\d.,]+)\s*NM Drehmoment$/i, m => PIU(m[1], m[2])],
  [/^\+?\s*([\d.,]+)\s*PS Leistungs- und \+?\s*([\d.,]+)\s*NM Drehmomentsteigerung$/i, m => PIU(m[1], m[2])],
  [/^([\d.,]+)\s*PS Leistungssteigerung und ([\d.,]+)\s*NM Drehmoment$/i, m => PIU(m[1], m[2])],
  [/^\+\s*([\d.,]+)\s*PS und \+\s*([\d.,]+)\s*Nm Drehmoment$/i, m => PIU(m[1], m[2])],
  [/^(?:Gewichtsoptimierung|Gewichtsoptimiert|Weight-optimized|Gewichtsoptimierte Bauweise|Leichtbauweise|Light weight construction|Gewichtsreduktion)$/i, T('Peso ottimizzato', 'Gewichtsoptimiert', 'Poids optimisé', 'Weight-optimised')],
  [/^(?:Gewichtsoptimierung|Gewichtsoptimiert|Weight-optimized|Leichtbauweise)\s*\(\s*-\s*([\d.,]+)\s*(kg|%)\s*\)$/i, m => PESO(m[1], m[2])],
  [/^(?:Gewichtsoptimierung|Gewichtsoptimiert)\s*\(\s*([\d.,]+)\s*(kg)\s*\)$/i, m => PESO(m[1], m[2])],
  [/^(?:Erstklassiges, )?(?:Hochwertiges Material|High grade material|hochwertiges Material)\s*\(([^)]+)\)$/i, m => { const x = materiali(m[1]); return x && per4(l => `${{ it: 'Materiali di alta qualità', de: 'Hochwertiges Material', fr: 'Matériaux haut de gamme', en: 'High-grade material' }[l]} (${x[l]})`); }],
  [/^Hochwertiges Material (?:aus )?(.+)$/i, m => { const x = materiali(m[1]); return x && per4(l => `${{ it: 'Materiali di alta qualità', de: 'Hochwertiges Material', fr: 'Matériaux haut de gamme', en: 'High-grade material' }[l]} (${x[l]})`); }],
  [/^(?:Hochwertiges Material|High grade material|Höchste Qualität|Hochwertiges Material und Verarbeitung)$/i, T('Materiali e lavorazione di alta qualità', 'Hochwertiges Material', 'Matériaux et finition haut de gamme', 'High-grade materials and workmanship')],
  [/^(?:Hochwertiger|Hochwertiges|Rostfreier)\s+(.+)$/i, m => { const x = materiali(m[1]); return x && per4(l => (l === 'it' ? `${maiuscola(x.it)} di alta qualità` : l === 'de' ? m[0] : l === 'fr' ? `${maiuscola(x.fr)} haut de gamme` : `High-grade ${x.en}`)); }],
  [/^Schwarzer Edelstahl$/i, T('Acciaio inox nero', 'Schwarzer Edelstahl', 'Acier inoxydable noir', 'Black stainless steel')],
  [/^Innenaufbau Edelstahl$/i, T('Struttura interna in acciaio inox', 'Innenaufbau Edelstahl', 'Structure interne en acier inoxydable', 'Stainless steel internals')],
  [/^Verbindungsrohr aus Edelstahl$/i, T('Tubo di raccordo in acciaio inox', 'Verbindungsrohr aus Edelstahl', 'Tube de raccordement en acier inoxydable', 'Stainless steel connection tube')],
  [/^(Hexagonale|Konische|Ovale|Zylindrische) Form$/i, m => ({ hexagonale: T('Forma esagonale', 'Hexagonale Form', 'Forme hexagonale', 'Hexagonal shape'), konische: T('Forma conica', 'Konische Form', 'Forme conique', 'Conical shape'), ovale: T('Forma ovale', 'Ovale Form', 'Forme ovale', 'Oval shape'), zylindrische: T('Forma cilindrica', 'Zylindrische Form', 'Forme cylindrique', 'Cylindrical shape') })[m[1].toLowerCase()]],
  [/^Breite x Höhe\s*:?\s*~?\s*(\d+)\s*x\s*(\d+)\s*mm$/i, m => T(`Larghezza × altezza: ~${m[1]} × ${m[2]} mm`, `Breite × Höhe: ~${m[1]} × ${m[2]} mm`, `Largeur × hauteur : ~${m[1]} × ${m[2]} mm`, `Width × height: ~${m[1]} × ${m[2]} mm`)],
  [/^Mantelmaterial(?:ien)?:\s*(.+)$/i, m => { const x = materiali(m[1]); return x && T(`Materiali del corpo: ${x.it}`, `Mantelmaterialien: ${x.de}`, `Matériaux de l'enveloppe : ${x.fr}`, `Sleeve materials: ${x.en}`); }],
  [/^Mantel aus Edelstahl matt oder Edelstahl schwarz$/i, T('Corpo in acciaio inox opaco o nero', 'Mantel aus Edelstahl matt oder Edelstahl schwarz', 'Enveloppe en acier inoxydable mat ou noir', 'Sleeve in matt or black stainless steel')],
  [/^Gewicht\s*:?\s*(ab\s*)?([\d.,]+)\s*kg$/i, m => numOk(m[2]) && per4(l => `${{ it: 'Peso', de: 'Gewicht', fr: 'Poids', en: 'Weight' }[l]}: ${m[1] ? { it: 'da ', de: 'ab ', fr: 'à partir de ', en: 'from ' }[l] : ''}${num(m[2], l)} kg`)],
  [/^Mantellänge (?:von )?(\d+) bis (\d+) mm(, Motorradabhängig)?$/i, m => T(`Lunghezza del corpo da ${m[1]} a ${m[2]} mm${m[3] ? ' (a seconda della moto)' : ''}`, `Mantellänge ${m[1]} bis ${m[2]} mm${m[3] ? ' (motorradabhängig)' : ''}`, `Longueur de l'enveloppe de ${m[1]} à ${m[2]} mm${m[3] ? ' (selon la moto)' : ''}`, `Sleeve length ${m[1]} to ${m[2]} mm${m[3] ? ' (depending on the motorcycle)' : ''}`)],
  [/^Mantellänge ~ (\d+) mm$/i, m => T(`Lunghezza del corpo ~${m[1]} mm`, `Mantellänge ~${m[1]} mm`, `Longueur de l'enveloppe ~${m[1]} mm`, `Sleeve length ~${m[1]} mm`)],
  [/^Durchmesser ~ ø (\d+) mm bis ~ ø (\d+) mm$/i, m => T(`Diametro da ~Ø ${m[1]} a ~Ø ${m[2]} mm`, `Durchmesser ~Ø ${m[1]} bis ~Ø ${m[2]} mm`, `Diamètre de ~Ø ${m[1]} à ~Ø ${m[2]} mm`, `Diameter ~Ø ${m[1]} to ~Ø ${m[2]} mm`)],
  [/^Einlasskappe:\s*(.+)$/i, m => { const x = materiali(m[1]); return x && T(`Cappuccio di ingresso: ${x.it}`, `Einlasskappe: ${x.de}`, `Embout d'entrée : ${x.fr}`, `Inlet cap: ${x.en}`); }],
  [/^Endkappe:\s*(.+?)(\s*\(FIM genehmigt\))?$/i, m => { const x = materiali(m[1]); return x && T(`Fondello: ${x.it}${m[2] ? ' (approvato FIM)' : ''}`, `Endkappe: ${x.de}${m[2] ? ' (FIM-genehmigt)' : ''}`, `Embout : ${x.fr}${m[2] ? ' (homologué FIM)' : ''}`, `End cap: ${x.en}${m[2] ? ' (FIM approved)' : ''}`); }],
  [/^Oberflächenbehandlung: schwarz beschichtet oder verchromt$/i, T('Finitura: verniciatura nera o cromatura', 'Oberflächenbehandlung: schwarz beschichtet oder verchromt', 'Finition : revêtement noir ou chromage', 'Finish: black coated or chrome-plated')],
  [/^(?:Kerniger Sound|Kraftvoller Sound)$/i, T('Sound deciso', 'Kerniger Sound', 'Sonorité affirmée', 'Punchy sound')],
  [/^(?:Kräftiger|Satter|Top|Sportlicher) REMUS Sound$/i, SOUND_REMUS],
  [/^Sportlicher, klangvoller (?:Sound|Klang)$/i, T('Sound sportivo e pieno', 'Sportlicher, klangvoller Sound', 'Sonorité sportive et riche', 'Sporty, rich sound')],
  [/^(?:Aggressiver Racing Sound|Aggressive racing sound|Racing sound|Sportlicher,? Racing[- ]Sound)$/i, T('Sound racing aggressivo', 'Aggressiver Racing-Sound', 'Sonorité racing agressive', 'Aggressive racing sound')],
  [/^(?:Handmade in Austria|Made in Austria|Handgefertigt in Österreich|Handgefertigte Produkte aus Österreich)$/i, T('Prodotto a mano in Austria', 'Handgefertigt in Österreich', 'Fabriqué à la main en Autriche', 'Handmade in Austria')],
  [/^(?:Handgefertigt in der EU|Handmade in the EU)$/i, T("Prodotto a mano nell'UE", 'Handgefertigt in der EU', "Fabriqué à la main dans l'UE", 'Handmade in the EU')],
  [/^Hergestellt in der EU$/i, T("Prodotto nell'UE", 'Hergestellt in der EU', "Fabriqué dans l'UE", 'Made in the EU')],
  [/^(?:Perfekte Form- und Passgenauigkeit|Perfect shape and fitment|Perfekte Passform)$/i, T('Forma e accoppiamento perfetti', 'Perfekte Form- und Passgenauigkeit', 'Forme et ajustement parfaits', 'Perfect shape and fit')],
  [/^(?:Kugelgestrahlte Oberfläche, 100 ?% Edelstahl|Shot blasted surface, 100% stainless steel)$/i, T('Superficie pallinata, 100% acciaio inox', 'Kugelgestrahlte Oberfläche, 100 % Edelstahl', 'Surface grenaillée, 100 % acier inoxydable', 'Shot-blasted surface, 100% stainless steel')],
  [/^Sandgestrahlte Oberfläche, 100 ?% Edelstahl$/i, T('Superficie sabbiata, 100% acciaio inox', 'Sandgestrahlte Oberfläche, 100 % Edelstahl', 'Surface sablée, 100 % acier inoxydable', 'Sand-blasted surface, 100% stainless steel')],
  [/^Schwarze Oberfläche, 100 ?% Edelstahl$/i, T('Superficie nera, 100% acciaio inox', 'Schwarze Oberfläche, 100 % Edelstahl', 'Surface noire, 100 % acier inoxydable', 'Black surface, 100% stainless steel')],
  [/^(?:Leistungssteigerung, geringer Abgasgegendruck|Performance increase, low back pressure)$/i, T('Più potenza, bassa contropressione', 'Leistungssteigerung, geringer Abgasgegendruck', 'Plus de puissance, faible contre-pression', 'More power, low back pressure')],
  [/^(?:Perfektes Design|Top Design)$/i, T('Design curato', 'Perfektes Design', 'Design soigné', 'Refined design')],
  [/^Maßgefertigtes Design$/i, T('Design su misura', 'Maßgefertigtes Design', 'Design sur mesure', 'Tailor-made design')],
  [/^24[- ]Monate? Garantie$|^24 months warranty$/i, T('Garanzia 24 mesi', '24 Monate Garantie', 'Garantie 24 mois', '24-month warranty')],
  [/^(?:Endkappen wählbar und wechselbar|wählbarer Endkappe)$/i, T('Fondelli a scelta e intercambiabili', 'Endkappen wählbar und wechselbar', 'Embouts au choix et interchangeables', 'Selectable, interchangeable end caps')],
  [/^Kraftvoller Durchzug$/i, T('Ripresa vigorosa', 'Kraftvoller Durchzug', 'Reprises vigoureuses', 'Strong pulling power')],
  [/^4 Klappenpositionen, per Taster einstellbar\s*\(CAN-Bus gesteuertes Klappensystem\)$/i, T('4 posizioni della valvola, regolabili con un pulsante (valvola comandata via CAN-Bus)', '4 Klappenpositionen, per Taster einstellbar (CAN-Bus-gesteuertes Klappensystem)', '4 positions de valve réglables par bouton (valve pilotée par CAN-Bus)', '4 valve positions, selectable by button (CAN bus controlled valve)')],
  [/^Klappe aus gefräßtem Gussteil$/i, T('Valvola ricavata da una fusione fresata', 'Klappe aus gefrästem Gussteil', 'Valve issue d\'une pièce de fonderie usinée', 'Valve machined from a casting')],
  [/^Neu entwickelter Aktuator$/i, T('Attuatore di nuova concezione', 'Neu entwickelter Aktuator', 'Actionneur de nouvelle conception', 'Newly developed actuator')],
  [/^Hitzeentkoppelt durch Inconel-Feder$/i, T('Isolamento termico tramite molla in Inconel', 'Hitzeentkoppelt durch Inconel-Feder', 'Découplage thermique par ressort en Inconel', 'Heat-decoupled by Inconel spring')],
  [/^Mit CAN-BUS gesteuertem Klappensystem - ASC$/i, T('Valvola comandata via CAN-Bus (ASC)', 'Mit CAN-Bus-gesteuertem Klappensystem (ASC)', 'Valve pilotée par CAN-Bus (ASC)', 'CAN bus controlled valve (ASC)')],
  [/^Soundmodulation per Taster$/i, T('Modulazione del sound tramite pulsante', 'Soundmodulation per Taster', 'Modulation du son par bouton', 'Sound modulation by button')],
  [/^Edelstahl Sportschalldämpfer$/i, T('Silenziatore sportivo in acciaio inox', 'Edelstahl-Sportschalldämpfer', 'Silencieux sport en acier inoxydable', 'Stainless steel sport silencer')],
  [/^Für Sportster, Dyna, Softail und V-Rod$/i, T('Per Sportster, Dyna, Softail e V-Rod', 'Für Sportster, Dyna, Softail und V-Rod', 'Pour Sportster, Dyna, Softail et V-Rod', 'For Sportster, Dyna, Softail and V-Rod')],
  [/^Für Touring Modelle ab (\d{4})$/i, m => T(`Per i modelli Touring dal ${m[1]}`, `Für Touring-Modelle ab ${m[1]}`, `Pour les modèles Touring à partir de ${m[1]}`, `For Touring models from ${m[1]}`)],
  [/^Serienkoffersysteme problemlos montierbar$/i, T('Compatibile con le borse laterali di serie', 'Serienkoffersysteme problemlos montierbar', "Compatible avec les valises d'origine", 'Compatible with standard luggage systems')],
  [/^Elektronisch gesteuerter Sound$/i, T('Sound a controllo elettronico', 'Elektronisch gesteuerter Sound', 'Son à commande électronique', 'Electronically controlled sound')],
  [/^Auf das Fahrzeug abgestimmtes Endrohrdesign$/i, T('Design dei terminali studiato per il veicolo', 'Auf das Fahrzeug abgestimmtes Endrohrdesign', 'Design des sorties adapté au véhicule', 'Tailpipe design matched to the vehicle')],
  [/^Einfache Installation( ohne Modifikation)?$/i, m => T(`Installazione semplice${m[1] ? ', senza modifiche' : ''}`, m[0], `Installation simple${m[1] ? ', sans modification' : ''}`, `Easy installation${m[1] ? ', no modifications needed' : ''}`)],
  [/^Titan Krümmer \(4-2-1\) mit konifizierten Rohren$/i, T('Collettore 4-2-1 in titanio con tubi conici', 'Titan-Krümmer (4-2-1) mit konifizierten Rohren', 'Collecteur 4-2-1 en titane avec tubes coniques', 'Titanium 4-2-1 header with tapered pipes')],
  [/^Voll-Titan Racing (\w+) Schalldämpfer$/i, m => T(`Silenziatore racing ${m[1]} interamente in titanio`, m[0], `Silencieux racing ${m[1]} tout titane`, `Full-titanium racing ${m[1]} silencer`)],
  // paragrafi descrittivi del fornitore: ridotti ai dati concreti, in 4 lingue
  [/^Das besondere Highlight stellt der .Powerring. zwischen dem Schalld\S+ und der Endkappe dar\..*Powerring in rot, schwarz oder gold veredelst!?$/i, T('Powerring tra corpo del silenziatore e fondello, in diversi colori', 'Powerring zwischen Schalldämpferkörper und Endkappe, in verschiedenen Farben', "Powerring entre le corps du silencieux et l'embout, en plusieurs couleurs", 'Powerring between silencer body and end cap, in several colours')],
  [/^Der REMUS RS 2\.0 birgt das eindrucksvolle Zusammenspiel mit der eigens angepassten Endkappe\..*schwarz eloxiert & Aluminium gefräst erhältlich!?$/i, T('Fondello in alluminio specifico per questo modello, nero anodizzato o alluminio fresato', 'Eigens angepasste Endkappe aus Aluminium, schwarz eloxiert oder Aluminium gefräst', "Embout en aluminium spécifique à ce modèle, anodisé noir ou aluminium fraisé", 'Model-specific aluminium end cap, black anodised or milled aluminium')],
  [/^REMUS Slip-Ons – der Eyecatcher an deinem Motorrad\b.*Die Schalldämpferhülle besteht aus Edelstahl\..*$/i, T('Mantello del silenziatore in acciaio inox, sound profondo e sportivo', 'Schalldämpferhülle aus Edelstahl, tiefer, sportlicher Sound', "Enveloppe du silencieux en acier inoxydable, sonorité grave et sportive", 'Stainless steel silencer sleeve, deep and sporty sound')],
  [/^Mit einem innovativen Auspuffkonzept präsentiert sich REMUS bei der BMW K1600 Bagger\b.*$/i, T("Design Quad Exhaust a quattro terminali orizzontali, ispirato all'impianto Remus per BMW M3 F80/M4 F82", 'Quad-Exhaust-Design mit horizontaler Vierrohr-Optik, inspiriert von der REMUS Anlage für BMW M3 F80/M4 F82', 'Design Quad Exhaust à quatre sorties horizontales, inspiré de la ligne Remus pour BMW M3 F80/M4 F82', 'Quad Exhaust design with four horizontal tailpipes, inspired by the Remus system for BMW M3 F80/M4 F82')],
  [/^Die REMUS Custom Quad Exhaust Anlage wird aus hochwertigem Edelstahl gefertigt und zusätzlich mit einer schwarzen Hochtemperaturbeschichtung versehen\b.*$/i, T('Acciaio inox con rivestimento nero resistente alle alte temperature', 'Edelstahl mit schwarzer Hochtemperaturbeschichtung', 'Acier inoxydable avec revêtement noir haute température', 'Stainless steel with black high-temperature coating')],
  [/^Connection tube incl\. heatshield$/i, T('Tubo di raccordo con paracalore incluso', 'Verbindungsrohr inkl. Hitzeschutzblech', 'Tube de raccordement avec protection thermique incluse', 'Connection tube with heat shield included')],
  [/^Unser neu entwickelter BoostR für Ihre .+? setzt neue Maßstäbe\b.*Auspuffmantel in Mattschwarz mit REMUS-Logo\b.*$/i, T('Mantello del silenziatore nero opaco con logo Remus', 'Auspuffmantel in Mattschwarz mit REMUS-Logo', 'Enveloppe du silencieux noir mat avec logo Remus', 'Matt black silencer sleeve with Remus logo')],
  [/^Our newly designed BLACK HAWK sets a new standard\b.*exhaust body in matte black with its REMUS logo\b.*$/i, T('Corpo del silenziatore nero opaco con logo Remus', 'Schalldämpferkörper in Mattschwarz mit REMUS-Logo', 'Corps du silencieux noir mat avec logo Remus', 'Matt black silencer body with Remus logo')],
  [/^Bereit für mehr Abenteuer\? Der brandneue REMUS Offroad Auspuff wurde exklusiv für die Yamaha Ténéré entwickelt\..*$/i, T('Sviluppato appositamente per la Yamaha Ténéré, con sound più corposo', 'Speziell für die Yamaha Ténéré entwickelt, mit satterem Sound', 'Développé spécialement pour la Yamaha Ténéré, avec une sonorité plus pleine', 'Developed specifically for the Yamaha Ténéré, with a fuller sound')],
  [/^Verbindungsrohr anstelle originalem Vorschalldämpfer$/i, T('Tubo di raccordo che sostituisce il pre-silenziatore originale', 'Verbindungsrohr anstelle des originalen Vorschalldämpfers', "Tube de raccordement remplaçant le pré-silencieux d'origine", 'Connection tube replacing the original pre-silencer')],
  [/^Leistungssteigerung: Der Black Hawk sorgt für eine spürbare Leistungssteigerung und mehr Drehmoment\.?$/i, T('Più potenza e più coppia', 'Mehr Leistung und mehr Drehmoment', 'Plus de puissance et de couple', 'More power and torque')],
  [/^Gewichtsoptimierung: Der Auspuff ist deutlich leichter als der Serienauspuff\b.*$/i, T('Più leggero dello scarico di serie, per una guida più agile', 'Deutlich leichter als der Serienauspuff, für bessere Fahrdynamik', "Plus léger que l'échappement d'origine, pour une conduite plus agile", 'Lighter than the stock exhaust, for better handling')],
  [/^Sound: Der Black Hawk erzeugt einen kernigen, sonoren Sound\b.*$/i, T('Sound pieno e grintoso', 'Kerniger, sonorer Sound', 'Sonorité pleine et rauque', 'Punchy, full sound')],
  [/^Optik: Der Auspuff ist in verschiedenen Ausführungen erhältlich\b.*$/i, T('Disponibile in diverse finiture', 'In verschiedenen Ausführungen erhältlich', 'Disponible en plusieurs finitions', 'Available in several finishes')],
  [/^Discover our newest exhaust system in our bike segment\. With its unique (red|white) REMUS Logo\b.*$/i, m => (m[1].toLowerCase() === 'red'
    ? T('Logo Remus rosso', 'Rotes REMUS-Logo', 'Logo Remus rouge', 'Red Remus logo')
    : T('Logo Remus bianco', 'Weisses REMUS-Logo', 'Logo Remus blanc', 'White Remus logo'))],
  [/^Offroadline with removable sound insert$/i, T('Inserto dB killer removibile', 'Herausnehmbarer Soundeinsatz', 'Chicane dB killer amovible', 'Removable dB killer insert')],
  [/^Hochwertiger BMW GS Sportauspuff in schwarzem Edelstahl inkl\. Carbon Hitzeschutzabdeckung\.?$/i, T('Acciaio inox nero con copertura paracalore in carbonio', 'Schwarzer Edelstahl inkl. Carbon-Hitzeschutzabdeckung', 'Acier inoxydable noir avec protection thermique en carbone', 'Black stainless steel with carbon heat shield cover')],
  [/^Unser brandneuer REMUS 8 2\.0 bietet\b.*einfache Montage\b.*$/i, T('Montaggio semplice', 'Einfache Montage', 'Montage simple', 'Easy installation')],
  // solo pubblicità, titoli che ripetono il prodotto o dati illeggibili nel listino ("+5,3,9PS", "1,Nm"): via
  [/^(?:Während des gesamten R&D-Prozesses\b|Der neue REMUS Offroad ist da\b|KTM Adventure Motorräder sind aufgrund\b|REMUS OFFROAD FOR THE CFMOTO\b|REMUS Double MESH (?:RACING in Edelstahl matt )?für (?:die )?DUCATI MONSTER\b|Connection tube africa twin\b)/i, 'via'],
  [/^Leistungs- und Drehmomentsteigerung \(\+\d+,\d+,\d+PS\b|^\d+(?:[.,]\d+)?PS Leistungssteigerung und \d+,Nm Drehmoment$/i, 'via']
];
/** righe libere (avvertenze): [regex, testo | (m) => testo | 'via'] */
const OPPURE = { it: ' oppure ', de: ' oder ', fr: ' ou ', en: ' or ' };
const codici = (c, l) => c.replace(/\s+oder\s+/g, OPPURE[l]).replace(/[!.]+$/, '');
const NOTE = [
  [/^(?:ACHTUNG|Achtung)?[:!]?\s*(?:Die\s+)?EG[- ]?Typengenehmigung (?:ist )?nur gültig mit (.+?)!?\s*(\(nicht mit Seitenkoffern kombinierbar\))?$/, m => [
    per4(l => ({ it: `Omologazione CE valida solo in abbinamento a: ${codici(m[1], l)}.`, de: `EG-Typgenehmigung nur gültig mit ${codici(m[1], l)}.`, fr: `Homologation CE valable uniquement avec : ${codici(m[1], l)}.`, en: `EC type approval valid only in combination with: ${codici(m[1], l)}.` })[l]),
    m[2] ? F.noBorse : null], 'cond'],
  [/^ACHTUNG: EG Genehmigung nur gültig in Verbindung mit Artikel: (.+?)!?$/, m => T(`Omologazione CE valida solo in abbinamento all'articolo ${m[1]}.`, `EG-Genehmigung nur gültig in Verbindung mit Artikel ${m[1]}.`, `Homologation CE valable uniquement avec l'article ${m[1]}.`, `EC approval valid only together with item ${m[1]}.`), 'cond'],
  [/^ACHTUNG! Die EG-Typengenehmigung ist nur in Verbindungsrohr mit eingebautem Katalysator (.+?) gültig\.?$/, m => T(`Omologazione CE valida solo con il tubo di raccordo con catalizzatore integrato ${m[1]}.`, `EG-Typgenehmigung nur gültig mit dem Verbindungsrohr mit eingebautem Katalysator ${m[1]}.`, `Homologation CE valable uniquement avec le tube de raccordement à catalyseur intégré ${m[1]}.`, `EC type approval valid only with the connection tube with built-in catalytic converter ${m[1]}.`), 'cond'],
  [/^Nur mit Verbindungsrohr inkl\. EURO 4 KAT \(Art\.Nr\. (.+?)\) EG-genehmigt!?$/, m => T(`Omologazione CE valida solo con il tubo di raccordo con catalizzatore Euro 4 (cod. ${m[1]}).`, `EG-Genehmigung nur mit Verbindungsrohr inkl. Euro-4-Katalysator (Art.-Nr. ${m[1]}).`, `Homologation CE valable uniquement avec le tube de raccordement à catalyseur Euro 4 (réf. ${m[1]}).`, `EC approval valid only with the connection tube with Euro 4 catalytic converter (part no. ${m[1]}).`), 'cond'],
  [/^Die Schalldämpferanlage hat eine EG-Genehmigung, ist jedoch nur in Verbindung mit dem Einsteckkatalysator ?(\w*) für den öffentlichen Stra(?:ss|ß)enverkehr zugelassen\.?$/, m => T(`L'impianto ha l'omologazione CE, ma è ammesso su strada solo con il catalizzatore a innesto${m[1] ? ' ' + m[1] : ''}.`, `Die Anlage hat eine EG-Genehmigung, ist aber nur mit dem Einsteckkatalysator${m[1] ? ' ' + m[1] : ''} für den öffentlichen Straßenverkehr zugelassen.`, `Le système est homologué CE, mais n'est autorisé sur la voie publique qu'avec le catalyseur à insérer${m[1] ? ' ' + m[1] : ''}.`, `The system is EC approved, but road legal only with the plug-in catalytic converter${m[1] ? ' ' + m[1] : ''}.`), 'cond'],
  [/^(?:Die Schalldämpferanlage hat nur (?:eine EG Genehmigung )?in Verbindung mit einem Einsteckkatalysator(?: eine EG Genehmigung)?|Die Schalldämpferanlage ist nur mit dem Einsteckkatalysator für die Straße zugelassen|Nur mit Einsteckkat f[uü]r die Straße genehmigt)!?$/i, T('Omologazione CE valida solo con il catalizzatore a innesto.', 'EG-Genehmigung nur in Verbindung mit dem Einsteckkatalysator.', 'Homologation CE valable uniquement avec le catalyseur à insérer.', 'EC approval valid only with the plug-in catalytic converter.'), 'cond'],
  [/^Dazu benötigter Artikel (\w+),? muss separat bestellt werden\.?$/, m => T(`Articolo necessario: ${m[1]}, da ordinare separatamente.`, `Benötigter Artikel ${m[1]} muss separat bestellt werden.`, `Article nécessaire : ${m[1]}, à commander séparément.`, `Required item ${m[1]} must be ordered separately.`)],
  [/^(?:ACHTUNG|Wichtige Info)?\s*:?\s*Das Verbindungsrohr ((?:\S+ \S+)|\S+)? ?ist im Set inkludiert[.!]?$/, m => T(`Tubo di raccordo${m[1] ? ' ' + m[1] : ''} incluso nel set.`, `Verbindungsrohr${m[1] ? ' ' + m[1] : ''} im Set enthalten.`, `Tube de raccordement${m[1] ? ' ' + m[1] : ''} inclus dans le kit.`, `Connection tube${m[1] ? ' ' + m[1] : ''} included in the set.`)],
  [/^(?:ACHTUNG|Wichtige Info)?\s*:?\s*Das Verbindungsrohr ist bereits in der Abgasanlage integriert\. KEIN zusätzliches Zubehör erforderlich!?$/, T("Il tubo di raccordo è già integrato nell'impianto: non servono altri accessori.", 'Das Verbindungsrohr ist bereits in der Abgasanlage integriert: kein zusätzliches Zubehör erforderlich.', "Le tube de raccordement est déjà intégré à la ligne : aucun accessoire supplémentaire n'est nécessaire.", 'The connection tube is already integrated into the system: no additional parts needed.')],
  [/^(?:ACHTUNG:?\s*)?\(?nicht mit Seitenkoffern (?:kombinierbar|montierbar)\)?!?$/i, F.noBorse],
  [/^Nicht für Modelle mit Hauptständer geeignet!?$/, T('Non adatto ai modelli con cavalletto centrale.', 'Nicht für Modelle mit Hauptständer geeignet.', 'Ne convient pas aux modèles avec béquille centrale.', 'Not suitable for models with a centre stand.')],
  [/^Für Modelle mit Hauptständer geeignet!?$/, T('Adatto ai modelli con cavalletto centrale.', 'Für Modelle mit Hauptständer geeignet.', 'Convient aux modèles avec béquille centrale.', 'Suitable for models with a centre stand.')],
  [/^Montage mit und ohne Soziusfußrasten\.?$/, T('Montaggio possibile con o senza pedane passeggero.', 'Montage mit und ohne Soziusfußrasten.', 'Montage possible avec ou sans repose-pieds passager.', 'Can be fitted with or without passenger footrests.')],
  [/^ACHTUNG: Montage ohne Soziusfußrasten!/, T('Montaggio senza pedane passeggero.', 'Montage ohne Soziusfußrasten.', 'Montage sans repose-pieds passager.', 'Fitted without passenger footrests.')],
  [/^Zusätzlich erhältlich: Edelstahl-Verbindungsrohr anstelle Vorschalldämpfer (\w+) \(ohne EG-Genehmigung\)!?$/, m => T(`Disponibile a parte: tubo di raccordo in acciaio inox al posto del pre-silenziatore, cod. ${m[1]} (senza omologazione).`, `Zusätzlich erhältlich: Edelstahl-Verbindungsrohr anstelle Vorschalldämpfer ${m[1]} (ohne EG-Genehmigung).`, `Disponible séparément : tube de raccordement en acier inoxydable à la place du pré-silencieux, réf. ${m[1]} (sans homologation).`, `Also available: stainless steel connection tube replacing the pre-silencer, part no. ${m[1]} (not EC approved).`)],
  [/^Optionaler Edelstahl Krümmer verfügbar: (.+)$/, m => T(`Collettore in acciaio inox opzionale: ${m[1]}.`, `Optionaler Edelstahl-Krümmer verfügbar: ${m[1]}.`, `Collecteur en acier inoxydable en option : ${m[1]}.`, `Optional stainless steel header: ${m[1]}.`)],
  [/^Zusätzlich besteht die Möglichkeit einen Edelstahl Krümmer \(ohne Kat, ohne Genehmigung\) zu bestellen: (.+)$/, m => T(`Su richiesta: collettore in acciaio inox (senza catalizzatore, senza omologazione), cod. ${m[1]}.`, `Optional bestellbar: Edelstahl-Krümmer (ohne Kat, ohne Genehmigung), ${m[1]}.`, `Sur demande : collecteur en acier inoxydable (sans catalyseur, sans homologation), réf. ${m[1]}.`, `Available on request: stainless steel header (no catalytic converter, not approved), part no. ${m[1]}.`)],
  [/^Bei Einbau des optionalen Krümmers empfehlen wir das Steuergerät neu zu programmieren/, T("Con il collettore opzionale consigliamo di riprogrammare la centralina: altrimenti si accende la spia motore; si ottengono anche più potenza e una migliore risposta all'acceleratore.", 'Bei Einbau des optionalen Krümmers empfehlen wir, das Steuergerät neu zu programmieren, da sonst die Motorkontrollleuchte aufleuchtet; dadurch werden auch eine bessere Leistung und Gasannahme erreicht.', "Avec le collecteur en option, nous recommandons de reprogrammer le calculateur : sinon le témoin moteur s'allume ; on obtient aussi plus de puissance et une meilleure réponse à l'accélérateur.", 'When fitting the optional header we recommend reprogramming the ECU, otherwise the engine warning light will come on; this also improves power and throttle response.')],
  [/^Das Aktivieren der (mechanischen|elektrisch gesteuerten) Klappe \((MCS|ECS)\) des EG-genehmigten Schalldämpfers ist laut EG Genehmigung nicht zulässig\.?$/, m => { const mec = m[1] === 'mechanischen'; return T(`In base all'omologazione CE non è consentito attivare la valvola ${mec ? 'meccanica' : 'elettrica'} (${m[2]}) del silenziatore omologato.`, `Das Aktivieren der ${m[1]} Klappe (${m[2]}) des EG-genehmigten Schalldämpfers ist laut EG-Genehmigung nicht zulässig.`, `Selon l'homologation CE, l'activation de la valve ${mec ? 'mécanique' : 'électrique'} (${m[2]}) du silencieux homologué n'est pas autorisée.`, `Under the EC approval, activating the ${mec ? 'mechanical' : 'electrically controlled'} valve (${m[2]}) of the approved silencer is not permitted.`); }, 'cond'],
  [/^Nicht mit ECS-System kombinierbar!?$/, F.noEcs],
  [/^Achtung: Nur für DTC Modelle!?$/i, T('Solo per i modelli DTC.', 'Nur für DTC-Modelle.', 'Uniquement pour les modèles DTC.', 'DTC models only.')],
  [/^Nicht für (.+?)!$/, m => T(`Non adatto a ${m[1]}.`, `Nicht für ${m[1]}.`, `Ne convient pas pour ${m[1]}.`, `Not for ${m[1]}.`)],
  [/^ACHTUNG: Einsteckkatalysator nur für REMUS Krümmer!?$/, T('Catalizzatore a innesto solo per collettori Remus.', 'Einsteckkatalysator nur für REMUS-Krümmer.', 'Catalyseur à insérer uniquement pour collecteurs Remus.', 'Plug-in catalytic converter for Remus headers only.')],
  [/^ACHTUNG: CUSTOM Schalldämpfer und Design der Endkappe wählbar, beides nur gemeinsam montierbar!?$/, T('Silenziatore Custom e design del fondello a scelta: si montano solo insieme.', 'CUSTOM Schalldämpfer und Design der Endkappe wählbar, beides nur gemeinsam montierbar.', 'Silencieux Custom et design de l\'embout au choix : ils se montent uniquement ensemble.', 'Custom silencer and end cap design to choose: they can only be fitted together.')],
  [/(?:Bitte w|W)ählen Sie (?:ihr|das) Verbindungsrohr passend zum Baujahr|Kaufen Sie (?:ihr|das) Verbindungsrohr passend zum Baujahr/i, T("Scegli il tubo di raccordo in base all'anno di costruzione della moto.", 'Bitte das Verbindungsrohr passend zum Baujahr der Maschine wählen.', "Choisissez le tube de raccordement selon l'année de la moto.", "Choose the connection tube to match the motorcycle's model year.")],
  [/^ACHTUNG: (RACING )?AUSPUFF SET bestehend aus Links\/Rechts Schalldämpfer (.+?) \+ (.+?) = (.+)$/, m => T(`Set di scarico${m[1] ? ' racing' : ''}: silenziatori sinistro e destro, ${m[2]} + ${m[3]} = ${m[4]}.`, `${m[1] ? 'RACING-' : ''}Auspuffset aus linkem und rechtem Schalldämpfer: ${m[2]} + ${m[3]} = ${m[4]}.`, `Kit d'échappement${m[1] ? ' racing' : ''} : silencieux gauche et droit, ${m[2]} + ${m[3]} = ${m[4]}.`, `${m[1] ? 'Racing e' : 'E'}xhaust set of left and right silencers: ${m[2]} + ${m[3]} = ${m[4]}.`)],
  [/^Set bestehend aus (.+?) & (.+)$/, m => T(`Set composto da ${m[1]} e ${m[2]}.`, `Set bestehend aus ${m[1]} und ${m[2]}.`, `Kit composé de ${m[1]} et ${m[2]}.`, `Set made up of ${m[1]} and ${m[2]}.`)],
  [/^ACHTUNG: Durchmesser:? = Ø (\d+) mm$/, m => T(`Diametro: Ø ${m[1]} mm.`, `Durchmesser: Ø ${m[1]} mm.`, `Diamètre : Ø ${m[1]} mm.`, `Diameter: Ø ${m[1]} mm.`)],
  // omologazione (vale quella del nome), commerciali, audio, titoli: via
  [/Genehmigung!|Zulassung!|^(?:ACHTUNG: )?(?:KEINE )?EG-Version|^Mit EG\/ABE Genehmigung|^EG genehmigt$|^ATTENTION: (?:NO )?EC version|^RACING - No ECE|^:?\s*RACING - Ohne|^(?:ACHTUNG: )?(?:RACING-Version|Keine EG)|^Ohne Genehmigung!?$/i, 'via'],
  [/Vorbestellung|Lieferbar ab|Verfügbar ab|Order today|Your browser|Soundfiles|Nehmen Sie sich|^REMUS (?:Double )?MESH(?: (?:mit|ohne) Soundeinsatz)?$|^Serienschalldämpfer$|^Standard Auspuff$|^REMUS Quad Exhaust Design$/i, 'via'],
  [/^(?:ACHTUNG:?|ATTENTION:|Wichtige Info|Features|Funktionen|Leistung|Gewicht|Drehmoment|Klang|Material|Produktlinie|Ja|Nein|✓|\/\/-->|[.,]|REMUS RS 2\.0|HOCHLEISTUNGS-RACING-ANLAGE|REMUS BoostR Sportauspuff|Was uns auszeichnet:?)$/i, 'via']
];
/** composizione "bestehend aus …" → quattro lingue (null se resta del tedesco) */
const COMP_SOST = [
  [/\(Sport ?[Ss]challdämpfer mit (?:entnehmbarem|herausnehmbarem) Soundeinsatz\)/g, T3('(silenziatore sportivo con dB killer removibile)', '(silencieux sport avec chicane amovible)', '(sport silencer with removable dB killer)')],
  [/\(Sport ?[Ss]challdämpfer\)/g, T3('(silenziatore sportivo)', '(silencieux sport)', '(sport silencer)')],
  [/\bmit (?:entnehmbarem|herausnehmbarem) Soundeinsatz\b/g, T3('con dB killer removibile', 'avec chicane amovible', 'with removable dB killer')],
  [/\bherausnehmbarer Soundeinsatz\b/g, T3('dB killer removibile', 'chicane amovible', 'removable dB killer')],
  [/\bVerbindungsrohr anstelle des Vorschalldämpfers\b/g, T3('tubo di raccordo al posto del pre-silenziatore', 'tube de raccordement à la place du pré-silencieux', 'connection tube replacing the pre-silencer')],
  [/\bVerbindungsrohr ohne Katalysator\b/g, T3('tubo di raccordo senza catalizzatore', 'tube de raccordement sans catalyseur', 'connection tube without catalytic converter')],
  [/\bVerbindungsrohr mit Katalysator\b/g, T3('tubo di raccordo con catalizzatore', 'tube de raccordement avec catalyseur', 'connection tube with catalytic converter')],
  [/\bVerbindungsrohr\b/g, T3('tubo di raccordo', 'tube de raccordement', 'connection tube')],
  [/\bEdelstahl Vorschalldämpfer inkl\. Kat\./g, T3('pre-silenziatore in acciaio inox con catalizzatore', 'pré-silencieux en acier inoxydable avec catalyseur', 'stainless steel pre-silencer with catalytic converter')],
  [/\bEdelstahl Vorschalldämpfer Ersatzrohr\b/g, T3('tubo sostitutivo del pre-silenziatore in acciaio inox', 'tube de remplacement du pré-silencieux en acier inoxydable', 'stainless steel pre-silencer replacement pipe')],
  [/\b(?:einem |dem )?Edelstahl Krümmer\b/g, T3('collettore in acciaio inox', 'collecteur en acier inoxydable', 'stainless steel header')],
  [/\beinem Krümmer \(ohne Katalysator\)/g, T3('collettore (senza catalizzatore)', 'collecteur (sans catalyseur)', 'header (without catalytic converter)')],
  [/\bKrümmer\b/g, T3('collettore', 'collecteur', 'header')],
  [/\bFußrasten Ersatzhalter\b/g, T3('supporto pedana sostitutivo', 'support de repose-pied de remplacement', 'replacement footrest bracket')],
  [/\beiner wählbaren Endkappe\b/g, T3('un fondello a scelta', 'un embout au choix', 'a selectable end cap')],
  [/\bin Edelstahl matt\b/g, T3('in acciaio inox opaco', 'en acier inoxydable mat', 'in matt stainless steel')],
  [/\bin Edelstahl schwarz\b/g, T3('in acciaio inox nero', 'en acier inoxydable noir', 'in black stainless steel')],
  [/\bin Edelstahl\b/g, T3('in acciaio inox', 'en acier inoxydable', 'in stainless steel')],
  [/\bRACING Komplettanlage\b/g, T3('impianto completo racing', 'ligne complète racing', 'racing full system')],
  [/\bKomplettanlage\b/g, T3('impianto completo', 'ligne complète', 'full system')],
  [/\bSlip[- ]?On\b/gi, T3('slip-on', 'slip-on', 'slip-on')],
  [/\bREMUS CUSTOM RACING\b/g, T3('Remus Custom racing', 'Remus Custom racing', 'Remus Custom racing')],
  [/\bREMUS CUSTOM\b/g, T3('Remus Custom', 'Remus Custom', 'Remus Custom')],
  [/\bRACING\b/g, T3('racing', 'racing', 'racing')],
  [/\boptional:\s*/g, T3('a scelta ', 'au choix ', 'optionally ')],
  [/\bLinks\/Rechts-System\b/g, T3('sistema sinistro/destro', 'système gauche/droite', 'left/right system')],
  [/\bmit ASC Steuerung\b/g, T3('con controllo ASC', 'avec commande ASC', 'with ASC control')],
  [/\(Original Auspuff Blende bleibt bestehen\)/g, T3('(la cover originale resta montata)', "(le cache d'origine est conservé)", '(the original cover is retained)')],
  [/\boder\/und\b/g, T3('e/o', 'et/ou', 'and/or')], [/\bODER\b|\boder\b/g, T3('oppure', 'ou', 'or')], [/\bsowie\b/g, T3('e', 'et', 'and')],
  [/\bund\b/g, T3('e', 'et', 'and')], [/ & /g, T3(' e ', ' et ', ' and ')], [/\bmit\b/g, T3('con', 'avec', 'with')], [/\bohne\b/g, T3('senza', 'sans', 'without')],
  [/\b(?:einem|einer)\s+/g, T3('', '', '')], [/\bREMUS\b/g, T3('Remus', 'Remus', 'Remus')]
];
const TEDESCO = /\b(?:und|mit|ohne|einem|einer|aus|der|die|das|Schalldämpfer|Sportschalldämpfer|Krümmer|Verbindungsrohr|Endkappe|Edelstahl|bestehend|Soundeinsatz|wählbar\w*|herausnehmbar\w*|entnehmbar\w*)\b|[äöüß]/i;
function composizione(resto) {
  const r = resto.replace(/[.!]+$/, '').trim();
  const out = { de: `Bestehend aus ${r}.` };
  for (const l of ['it', 'fr', 'en']) {
    let x = r;
    for (const [re, t] of COMP_SOST) x = x.replace(re, t[l]);
    x = x.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
    if (TEDESCO.test(x)) return null;
    out[l] = `${{ it: 'Composizione', fr: 'Composition', en: 'Consists of' }[l]}: ${x}.`;
  }
  return out;
}
const RIGA_TITOLO = /\b(?:für|for the|for)\b.*|^(?:REMUS |Slip[- ]?On |RACING |CUSTOM |OKAMI |HYPERCONE |BLACK HAWK |BoostR )/i;
const PRODOTTO_IN_RIGA = /Slip[- ]?On|Schalldämpfer|Auspuff|exhaust|Komplettanlage|Sportabgasanlage|Verbindungsrohr|Connection tube|Offroadline/i;

const PREFISSO_NOTA = /^(?:ACHTUNG|Achtung|ATTENTION|Wichtige Info)\s*[:!]?\s*/;
// righe che parlano di omologazione: vale quella del nome (le frasi del fornitore spesso la contraddicono)
const PARLA_DI_OMOL = /\b(?:EG|EC|ECE|ABE)\b|Genehmigung|Zulassung|type approval|homologation|genehmigt/i;
const prova = (lista, s, k) => {
  for (const [re, v, cond] of lista) {
    const m = s.match(re);
    if (!m) continue;
    if (v === 'via') return { k: 'via' };
    const tt = typeof v === 'function' ? v(m) : v;
    if (tt) return { k, t: tt, cond: cond === 'cond' };
  }
  return null;
};
/** una riga della descrizione → { k: 'punto'|'nota'|'comp'|'via'|'ignota', t, cond, omol } */
export function rigaMoto(t, li) {
  const s = t.replace(/\s+/g, ' ').trim();
  const senza = s.replace(PREFISSO_NOTA, '');
  if (/^[+-]?\s*[\d.,]+\s*(?:PS|Nm|kg)$/i.test(s)) return { k: 'via' };   // frammenti di tabella ("+2.3 PS")
  if (/Gewicht\w*-?optimiert\s*\(\+/i.test(s)) return { k: 'via' };         // "(+0,35kg)": dato incoerente
  const av = s.match(/^Auspuff (.+?) \+ VBR (.+?)\.?$/);                    // set: codici dei due pezzi → composizione
  if (av) return { k: 'comp', t: T(`Composizione: silenziatore ${av[1]} + tubo di raccordo ${av[2]}.`, `Bestehend aus Auspuff ${av[1]} + Verbindungsrohr ${av[2]}.`, `Composition : silencieux ${av[1]} + tube de raccordement ${av[2]}.`, `Consists of: silencer ${av[1]} + connection tube ${av[2]}.`) };
  const r = (li ? prova(PUNTI, s, 'punto') : null) || prova(NOTE, s, 'nota') || (senza !== s ? prova(NOTE, senza, 'nota') : null) || (!li ? prova(PUNTI, s, 'punto') : null);
  if (r) return r;
  if (PARLA_DI_OMOL.test(s)) return { k: 'via', omol: true };
  const mc = s.match(/^(?:.*?\s)?[Bb]este(?:hend|ht) aus:?\s*(.*)$/);
  if (mc) { if (!mc[1]) return { k: 'via' }; const c = composizione(mc[1]); return c ? { k: 'comp', t: c } : { k: 'ignota', comp: true }; }
  if (!li) {
    // righe-titolo che ripetono prodotto e veicolo ("Slip-On REMUS NXT Edelstahl für KTM 390 Duke MY 21- (Euro 5).")
    if (s.length < 200 && PRODOTTO_IN_RIGA.test(s) && RIGA_TITOLO.test(s)) return { k: 'via' };
  }
  return { k: 'ignota' };
}

/* ============================================================
   OPZIONI ("Wählen Sie eine Endkappe: EK111, EK41, …")
   ============================================================ */
const OPZ = [
  [/Verbindungsrohr|connection tube/i, T('Tubo di raccordo', 'Verbindungsrohr', 'Tube de raccordement', 'Connection tube')],
  [/Endkappe/i, T('Fondello', 'Endkappe', 'Embout', 'End cap')],
  [/header \(racing\)/i, T('Collettore (racing)', 'Krümmer (Racing)', 'Collecteur (racing)', 'Header (racing)')],
  [/header/i, T('Collettore', 'Krümmer', 'Collecteur', 'Header')],
  [/Katalysator/i, T('Catalizzatore', 'Katalysator', 'Catalyseur', 'Catalytic converter')],
  [/power ring/i, T('Power ring', 'Powerring', 'Power ring', 'Power ring')],
  [/Zubehör/i, T('Accessorio', 'Zubehör', 'Accessoire', 'Accessory')],
  [/Vorschalldämpfer/i, T('Pre-silenziatore', 'Vorschalldämpfer', 'Pré-silencieux', 'Pre-silencer')],
  [/Hitzeschutzblech/i, T('Paracalore', 'Hitzeschutzblech', 'Protection thermique', 'Heat shield')],
  [/sound Insert/i, T('Inserto dB killer', 'Soundeinsatz', 'Chicane dB killer', 'dB killer insert')]
];
const SCELTA = T('a scelta tra', 'wahlweise', 'au choix parmi', 'choose from');
/** "Choose connection tube MY20-: 0105-1, 0105-2" → { lab: {it,de,fr,en}, codici: [...] } | null */
export function opzioneMoto(o) {
  const s = pulito(o);
  const i = s.indexOf(':');
  if (i < 0) return null;
  const testo = s.slice(0, i), cods = s.slice(i + 1).split(',').map(x => x.trim()).filter(Boolean);
  const r = OPZ.find(([re]) => re.test(testo));
  if (!r || !cods.length) return null;
  const my = testo.match(/MY\s*(\d\d)\s*(?:-|=>)/i);
  const lab = my ? per4(l => `${r[1][l]} (${{ it: 'dal MY', de: 'ab MY', fr: 'à partir du MY', en: 'from MY' }[l]} 20${my[1]})`) : r[1];
  return { lab, codici: cods };
}
export const SEZIONI = {
  comp: T('Composizione', 'Lieferumfang', 'Composition', 'Contents'),
  caratt: T('Caratteristiche', 'Merkmale', 'Caractéristiques', 'Features'),
  asc: stesso('Remus Active Sound Control (ASC)'),
  opz: T('Opzioni e componenti abbinabili', 'Optionen und passende Komponenten', 'Options et composants associés', 'Options and matching components'),
  note: T('Avvertenze', 'Hinweise', 'Remarques', 'Notes'),
  scelta: SCELTA
};
