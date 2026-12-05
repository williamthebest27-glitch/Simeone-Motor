/* ============================================================
   Testi in quattro lingue per gli import dei listini.
   L'italiano è la lingua base (colonne del database); tedesco,
   francese e inglese vanno in "translations".
   ============================================================ */

export const LINGUE = ['it', 'de', 'fr', 'en'];
export const ALTRE = ['de', 'fr', 'en'];

/* ---------- colori base dei cerchi (attributo "colore") ---------- */
export const COLORI = {
  Nero:      { de: 'Schwarz',   fr: 'Noir',       en: 'Black' },
  Argento:   { de: 'Silber',    fr: 'Argent',     en: 'Silver' },
  Antracite: { de: 'Anthrazit', fr: 'Anthracite', en: 'Anthracite' },
  Bronzo:    { de: 'Bronze',    fr: 'Bronze',     en: 'Bronze' },
  Gunmetal:  { de: 'Gunmetal',  fr: 'Gunmetal',   en: 'Gunmetal' },
  Grigio:    { de: 'Grau',      fr: 'Gris',       en: 'Grey' },
  Bianco:    { de: 'Weiss',     fr: 'Blanc',      en: 'White' },
  Oro:       { de: 'Gold',      fr: 'Or',         en: 'Gold' },
  Cromato:   { de: 'Chrom',     fr: 'Chromé',     en: 'Chrome' },
  Titanio:   { de: 'Titan',     fr: 'Titane',     en: 'Titanium' },
  Palladio:  { de: 'Palladium', fr: 'Palladium',  en: 'Palladium' },
  Grezzo:    { de: 'Roh',       fr: 'Brut',       en: 'Raw' },
  Blu:       { de: 'Blau',      fr: 'Bleu',       en: 'Blue' },
  Rosso:     { de: 'Rot',       fr: 'Rouge',      en: 'Red' },
  Viola:     { de: 'Violett',   fr: 'Violet',     en: 'Purple' }
};

/* ---------- finiture italiane già usate nel catalogo ---------- */
export const FINITURE = {
  'Nero lucido':                            { de: 'Schwarz glänzend', fr: 'Noir brillant', en: 'Gloss black' },
  'Nero lucido, frontale lucidato nero':    { de: 'Schwarz glänzend, Front schwarz poliert', fr: 'Noir brillant, face polie noire', en: 'Gloss black, black polished face' },
  'Nero lucido, frontale lucidato':         { de: 'Schwarz glänzend, Front poliert', fr: 'Noir brillant, face polie', en: 'Gloss black, polished face' },
  'Nero lucido sparkling':                  { de: 'Schwarz glänzend Sparkling', fr: 'Noir brillant sparkling', en: 'Sparkling gloss black' },
  'Nero opaco':                             { de: 'Schwarz matt', fr: 'Noir mat', en: 'Matt black' },
  'Nero opaco satinato':                    { de: 'Schwarz matt satiniert', fr: 'Noir mat satiné', en: 'Satin matt black' },
  'Nero opaco, frontale lucidato':          { de: 'Schwarz matt, Front poliert', fr: 'Noir mat, face polie', en: 'Matt black, polished face' },
  'Argento lucido':                         { de: 'Silber glänzend', fr: 'Argent brillant', en: 'Gloss silver' },
  'Argento lucido spazzolato':              { de: 'Silber glänzend gebürstet', fr: 'Argent brillant brossé', en: 'Brushed gloss silver' },
  'Argento lucido, frontale lucidato':      { de: 'Silber glänzend, Front poliert', fr: 'Argent brillant, face polie', en: 'Gloss silver, polished face' },
  'Argento, frontale lucidato':             { de: 'Silber, Front poliert', fr: 'Argent, face polie', en: 'Silver, polished face' },
  'Argento':                                { de: 'Silber', fr: 'Argent', en: 'Silver' },
  'Argento opaco':                          { de: 'Silber matt', fr: 'Argent mat', en: 'Matt silver' },
  'Grigio opaco Stealth':                   { de: 'Stealth Grau matt', fr: 'Gris mat Stealth', en: 'Stealth matt grey' },
  'Grigio antracite spazzolato':            { de: 'Anthrazitgrau gebürstet', fr: 'Gris anthracite brossé', en: 'Brushed anthracite grey' },
  'Antracite lucido sparkling':             { de: 'Anthrazit glänzend Sparkling', fr: 'Anthracite brillant sparkling', en: 'Sparkling gloss anthracite' },
  'Antracite opaco':                        { de: 'Anthrazit matt', fr: 'Anthracite mat', en: 'Matt anthracite' },
  'Grafite carbon nero':                    { de: 'Carbon-Graphit schwarz', fr: 'Graphite carbone noir', en: 'Black carbon graphite' },
  'Bronzo lucido, spazzolato oro':          { de: 'Bronze glänzend, Gold gebürstet', fr: 'Bronze brillant, brossé or', en: 'Gloss bronze, gold brushed' },
  'Bronzo lucido, spazzolato bronzo':       { de: 'Bronze glänzend, Bronze gebürstet', fr: 'Bronze brillant, brossé bronze', en: 'Gloss bronze, bronze brushed' },
  'Bronzo opaco satinato':                  { de: 'Bronze matt satiniert', fr: 'Bronze mat satiné', en: 'Satin matt bronze' },
  'Bronzo opaco':                           { de: 'Bronze matt', fr: 'Bronze mat', en: 'Matt bronze' },
  'Bronzo spazzolato, Face 2':              { de: 'Bronze gebürstet, Face 2', fr: 'Bronze brossé, Face 2', en: 'Brushed bronze, Face 2' },
  'Bronzo spazzolato, canale inox, Face 2': { de: 'Bronze gebürstet, Inox-Lippe, Face 2', fr: 'Bronze brossé, lèvre inox, Face 2', en: 'Brushed bronze, stainless lip, Face 2' },
  'Signature Edition, titanio spazzolato':  { de: 'Signature Edition, Titan gebürstet', fr: 'Signature Edition, titane brossé', en: 'Signature Edition, brushed titanium' },
  'Gunmetal lucido':                        { de: 'Gunmetal glänzend', fr: 'Gunmetal brillant', en: 'Gloss gunmetal' },
  'Gunmetal opaco':                         { de: 'Gunmetal matt', fr: 'Gunmetal mat', en: 'Matt gunmetal' },
  'Gunmetal opaco satinato':                { de: 'Gunmetal matt satiniert', fr: 'Gunmetal mat satiné', en: 'Satin matt gunmetal' },
  'Gunmetal, frontale lucidato':            { de: 'Gunmetal, Front poliert', fr: 'Gunmetal, face polie', en: 'Gunmetal, polished face' },
  'Nero lucido, bordo lucidato':            { de: 'Schwarz glänzend, Rand poliert', fr: 'Noir brillant, rebord poli', en: 'Gloss black, polished lip' },
  'Nero opaco, bordo lucidato':             { de: 'Schwarz matt, Rand poliert', fr: 'Noir mat, rebord poli', en: 'Matt black, polished lip' },
  'Nero opaco satinato, bordo lucidato':    { de: 'Schwarz matt satiniert, Rand poliert', fr: 'Noir mat satiné, rebord poli', en: 'Satin matt black, polished lip' },
  'Nero opaco, bordo lucidato bronzo':      { de: 'Schwarz matt, Rand bronze poliert', fr: 'Noir mat, rebord poli bronze', en: 'Matt black, bronze polished lip' },
  'Antracite lucido':                       { de: 'Anthrazit glänzend', fr: 'Anthracite brillant', en: 'Gloss anthracite' },
  'Antracite, frontale lucidato':           { de: 'Anthrazit, Front poliert', fr: 'Anthracite, face polie', en: 'Anthracite, polished face' },
  'Antracite opaco, frontale lucidato':     { de: 'Anthrazit matt, Front poliert', fr: 'Anthracite mat, face polie', en: 'Matt anthracite, polished face' },
  // Brock / RC Design
  'Argento cristallo':                      { de: 'Kristallsilber', fr: 'Argent cristal', en: 'Crystal silver' },
  'Grigio Himalaya opaco':                  { de: 'Himalaya Grey matt', fr: 'Gris Himalaya mat', en: 'Himalaya grey matt' },
  'Nero satinato opaco':                    { de: 'Satin Black matt', fr: 'Noir satiné mat', en: 'Satin black matt' },
  'Nero lucido, frontale completamente lucidato': { de: 'Schwarz glänzend, voll poliert', fr: 'Noir brillant, face entièrement polie', en: 'Gloss black, fully polished face' },
  'Nero opaco trasparente':                 { de: 'Schwarz klar matt', fr: 'Noir mat vernis transparent', en: 'Clear matt black' },
  // MAM / Keskin
  'Nero':                                   { de: 'Schwarz', fr: 'Noir', en: 'Black' },
  'Nero, frontale lucidato':                { de: 'Schwarz, Front poliert', fr: 'Noir, face polie', en: 'Black, polished face' },
  'Nero, bordo lucidato':                   { de: 'Schwarz, Rand poliert', fr: 'Noir, rebord poli', en: 'Black, polished lip' },
  'Nero opaco, frontale lucidato':          { de: 'Schwarz matt, Front poliert', fr: 'Noir mat, face polie', en: 'Matt black, polished face' },
  'Argento, bordo lucidato':                { de: 'Silber, Rand poliert', fr: 'Argent, rebord poli', en: 'Silver, polished lip' },
  'Palladio':                               { de: 'Palladium', fr: 'Palladium', en: 'Palladium' },
  'Palladio, frontale lucidato':            { de: 'Palladium, Front poliert', fr: 'Palladium, face polie', en: 'Palladium, polished face' },
  'Palladio, bordo lucidato':               { de: 'Palladium, Rand poliert', fr: 'Palladium, rebord poli', en: 'Palladium, polished lip' },
  'Cromato':                                { de: 'Chrom', fr: 'Chromé', en: 'Chrome' },
  'Bianco, frontale lucidato':              { de: 'Weiss, Front poliert', fr: 'Blanc, face polie', en: 'White, polished face' },
  'Bianco, bordo lucidato':                 { de: 'Weiss, Rand poliert', fr: 'Blanc, rebord poli', en: 'White, polished lip' },
  'Non verniciato':                         { de: 'Unlackiert', fr: 'Non peint', en: 'Unpainted' }
};

/* traduzione parola per parola, solo come ripiego (con avviso) */
const PAROLE = [
  [/\bnero\b/gi, { de: 'schwarz', fr: 'noir', en: 'black' }],
  [/\bargento\b/gi, { de: 'silber', fr: 'argent', en: 'silver' }],
  [/\bbronzo\b/gi, { de: 'bronze', fr: 'bronze', en: 'bronze' }],
  [/\bantracite\b/gi, { de: 'anthrazit', fr: 'anthracite', en: 'anthracite' }],
  [/\bgrigio\b/gi, { de: 'grau', fr: 'gris', en: 'grey' }],
  [/\bbianco\b/gi, { de: 'weiss', fr: 'blanc', en: 'white' }],
  [/\boro\b/gi, { de: 'gold', fr: 'or', en: 'gold' }],
  [/\blucido\b/gi, { de: 'glänzend', fr: 'brillant', en: 'gloss' }],
  [/\bopaco\b/gi, { de: 'matt', fr: 'mat', en: 'matt' }],
  [/\bsatinato\b/gi, { de: 'satiniert', fr: 'satiné', en: 'satin' }],
  [/\bspazzolato\b/gi, { de: 'gebürstet', fr: 'brossé', en: 'brushed' }],
  [/\bfrontale lucidato\b/gi, { de: 'Front poliert', fr: 'face polie', en: 'polished face' }],
  [/\bbordo lucidato\b/gi, { de: 'Rand poliert', fr: 'rebord poli', en: 'polished lip' }],
  [/\blucidato\b/gi, { de: 'poliert', fr: 'poli', en: 'polished' }]
];
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

/** { de, fr, en } di una finitura italiana; avvisa se serve il ripiego. */
export function finituraIn(it, avvisa) {
  if (!it) return { de: '', fr: '', en: '' };
  if (FINITURE[it]) return FINITURE[it];
  const out = {};
  for (const l of ALTRE) {
    let t = it;
    for (const [re, tr] of PAROLE) t = t.replace(re, tr[l]);
    out[l] = cap(t);
  }
  avvisa?.(`finitura "${it}" senza traduzione in tabella: tradotta parola per parola (${out.de} / ${out.fr} / ${out.en})`);
  return out;
}

export function coloreIn(it) {
  return it && COLORI[it] ? COLORI[it] : { de: it || '', fr: it || '', en: it || '' };
}

/* ---------- testi dei cerchi ---------- */
const fmt = n => (n == null ? '' : String(Math.round(n * 100) / 100));

/** Descrizione breve di un cerchio nelle quattro lingue. */
export function descrizioneCerchio({ brand, model, fin, n, diametri, forature }) {
  const a = fmt(diametri[0]), b = fmt(diametri.at(-1));
  const multi = diametri.length > 1;
  const pcd = forature.join(', ');
  const one = forature.length === 1;
  // molte forature (cerchi da forare): numero e intervallo invece dell'elenco
  const tante = forature.length > 6;
  const srt = [...forature].sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
  const [p1, p2] = [srt[0], srt.at(-1)];
  // i nomi commerciali (stessa prima parola in italiano e in inglese, es. "Hyper Gray, bordo diamantato") restano con le maiuscole
  const prima = s => String(s || '').split(/[ ,]/)[0];
  const min = s => (fin.it && prima(fin.it) === prima(fin.en) ? s : s.toLowerCase());
  return {
    it: `Cerchio in lega ${brand} ${model}${fin.it ? `, finitura ${min(fin.it)}` : ''}. `
      + `${n} ${n === 1 ? 'misura disponibile' : 'misure disponibili'} ${multi ? `da ${a}" a ${b}"` : `in ${a}"`}`
      + (tante ? `, ${forature.length} forature da ${p1} a ${p2}.` : pcd ? `, ${one ? 'foratura' : 'forature'} ${pcd}.` : '.'),
    de: `Leichtmetallfelge ${brand} ${model}${fin.de ? `, Ausführung ${fin.de}` : ''}. `
      + `${n} ${n === 1 ? 'Grösse' : 'Grössen'} lieferbar ${multi ? `von ${a}" bis ${b}"` : `in ${a}"`}`
      + (tante ? `, ${forature.length} Lochkreise von ${p1} bis ${p2}.` : pcd ? `, ${one ? 'Lochkreis' : 'Lochkreise'} ${pcd}.` : '.'),
    fr: `Jante en alliage ${brand} ${model}${fin.fr ? `, finition ${min(fin.fr)}` : ''}. `
      + `${n} ${n === 1 ? 'taille disponible' : 'tailles disponibles'} ${multi ? `de ${a}" à ${b}"` : `en ${a}"`}`
      + (tante ? `, ${forature.length} entraxes de ${p1} à ${p2}.` : pcd ? `, ${one ? 'entraxe' : 'entraxes'} ${pcd}.` : '.'),
    en: `${brand} ${model} alloy wheel${fin.en ? `, ${min(fin.en)} finish` : ''}. `
      + `${n} ${n === 1 ? 'size' : 'sizes'} available ${multi ? `from ${a}" to ${b}"` : `in ${a}"`}`
      + (tante ? `, ${forature.length} bolt patterns from ${p1} to ${p2}.` : pcd ? `, ${one ? 'bolt pattern' : 'bolt patterns'} ${pcd}.` : '.')
  };
}

/* note delle varianti dei cerchi */
export const NOTE_VARIANTE = {
  'Flow Forged': { de: 'Flow Forged', fr: 'Flow Forged', en: 'Flow Forged' },
  'Occasione': { de: 'Occasion', fr: 'Occasion', en: 'Used' }
};

/* ---------- veicoli ---------- */
export const CARROZZERIE = {
  'Schrägheck': 'hatchback', 'Stufenheck': 'sedan', 'Kombi': 'wagon', 'Coupe': 'coupe', 'Cabriolet': 'convertible',
  'Großraumlimousine': 'mpv', 'SUV': 'suv', 'Bus': 'bus', 'Kastenwagen': 'van', 'Kasten / Großraumlimousine': 'van_mpv',
  'Pritsche / Fahrgestell': 'chassis', 'Geländewagen geschlossen': 'offroad', 'Geländewagen offen': 'offroad_open',
  'Kasten / Kombi': 'van_wagon', 'Targa': 'targa', 'Pick-up': 'pickup'
};
export const TRAZIONI = { 'FWD (Frontantrieb)': 'fwd', 'RWD (Heckantrieb)': 'rwd', 'AWD (Allrad)': 'awd' };
export const ALIMENTAZIONI = {
  'Benzin': 'petrol', 'Diesel': 'diesel', 'Benzin / Elektro': 'hybrid_petrol', 'Benzin/Elektro': 'hybrid_petrol',
  'Diesel / Elektro': 'hybrid_diesel', 'Elektro': 'electric', 'Benzin / Ethanol (C2H5OH)': 'petrol_ethanol',
  'Benzin / LPG (Autogas)': 'petrol_lpg', 'Benzin / CNG (Erdgas)': 'petrol_cng', 'CNG (Erdgas)': 'cng'
};
