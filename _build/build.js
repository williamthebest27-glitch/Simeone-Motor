/* ============================================================
   BUILD — sito SIMEONE Motor

   Unica fonte delle correzioni applicate alle sezioni Elementor
   originali (in sezioni/, che restano incollabili in un widget
   HTML così come sono). Produce DUE uscite dalle stesse regole:

     1. index.html            → il sito statico su Vercel
     2. ../wordpress-simeone/sezioni/*.html
                              → le stesse sezioni con i percorsi
                                degli asset in wp-content/uploads,
                                pronte per la home in Elementor

   La seconda uscita viene scritta solo se la cartella del progetto
   WordPress esiste accanto a questa.

   Uso:  node _build/build.js
   ============================================================ */
const fs = require('fs');
const path = require('path');

const OUT  = path.resolve(__dirname, '..');            // sito-simeone/
const SRC  = path.join(OUT, 'sezioni');                // sezioni Elementor originali
const WP   = path.resolve(OUT, '..', 'wordpress-simeone', 'sezioni');

const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');

let loquace = true;
let n = 0;

function sub(s, from, to, label){
  if(!s.includes(from)){ console.error('✗ NON TROVATO [' + label + ']'); process.exit(1); }
  if(loquace){ console.log('  ok  ' + label); n++; }
  return s.split(from).join(to);
}

/* ------------------------------------------------------------------
   Le correzioni, in un solo posto. `asset` cambia solo i percorsi del
   video e del fotogramma finale, che sul sito statico sono relativi e
   su WordPress stanno negli upload.
   ------------------------------------------------------------------ */
function preparaSezioni(asset){

  if(loquace) console.log('\n— HERO');
  let hero = read('autofficina-hero.html');

  hero = sub(hero,
    'src="https://lyamweb.com/wp-content/uploads/2026/07/definitivo-3.mp4"',
    'src="' + asset.video + '"', 'video hero → definitivo 2');
  hero = sub(hero, 'src="definitivo.png"', 'src="' + asset.endframe + '"',
    'endframe → frame estratto dal video');

  // navbar e CTA: le ancore originali puntavano a sezioni inesistenti.
  // #contatti ora esiste davvero, quindi quella voce resta com'è.
  hero = sub(hero, '<li><a href="#servizi">Servizi</a></li>',
    '<li><a href="#servizi-cerchi">Cerchi</a></li>', 'nav Cerchi');
  hero = sub(hero, '<li><a href="#chi-siamo">Chi siamo</a></li>',
    '<li><a href="#afs-categorie">Reparti</a></li>', 'nav Reparti');
  hero = sub(hero, '<li><a href="#recensioni">Recensioni</a></li>',
    '<li><a href="#afs-catalog">Catalogo</a></li>', 'nav Catalogo');
  hero = sub(hero,
    '    <a href="#servizi">Servizi</a>\n    <a href="#chi-siamo">Chi siamo</a>\n    <a href="#recensioni">Recensioni</a>',
    '    <a href="#servizi-cerchi">Cerchi</a>\n    <a href="#afs-categorie">Reparti</a>\n    <a href="#afs-catalog">Catalogo</a>',
    'menu mobile');
  hero = sub(hero, '<a href="#contatti" class="af-btn af-btn--primary">\n        Contattaci',
    '<a href="#afs-catalog" class="af-btn af-btn--primary">\n        Vai al catalogo', 'CTA primaria → catalogo');
  hero = sub(hero, '<a href="#servizi" class="af-btn af-btn--ghost">\n        Scopri i servizi',
    '<a href="#contatti" class="af-btn af-btn--ghost">\n        Contattaci', 'CTA secondaria → contatti');

  // PERF — canvas particelle: shadowBlur costa un blur CPU per ogni
  // particella a ogni frame; 42 particelle × 60fps, sempre.
  hero = sub(hero,
    '        ctx.shadowColor = p.red ? "rgba(225,6,0,.9)" : "rgba(255,255,255,.6)";\n' +
    '        ctx.shadowBlur = p.red ? 8 : 4;\n' +
    '        ctx.fill();\n' +
    '        ctx.shadowBlur = 0;',
    '        ctx.fill();',
    'PERF particelle: shadowBlur rimosso');

  // PERF — il loop delle particelle girava anche con la hero fuori schermo
  hero = sub(hero,
    '    var running = true;\n' +
    '    document.addEventListener("visibilitychange", function(){\n' +
    '      running = !document.hidden;\n' +
    '      if(running) requestAnimationFrame(draw);\n' +
    '    });',
    '    var running = true, inTab = true, onScreen = true;\n' +
    '    function afSync(){\n' +
    '      var prima = running;\n' +
    '      running = inTab && onScreen;\n' +
    '      if(running && !prima) requestAnimationFrame(draw);\n' +
    '    }\n' +
    '    document.addEventListener("visibilitychange", function(){\n' +
    '      inTab = !document.hidden; afSync();\n' +
    '    });\n' +
    '    if(window.IntersectionObserver){\n' +
    '      new IntersectionObserver(function(es){\n' +
    '        onScreen = es[0].isIntersecting; afSync();\n' +
    '      }, { rootMargin:"100px" }).observe(canvas);\n' +
    '    }',
    'PERF particelle: loop fermo fuori schermo');

  if(loquace) console.log('\n— CERCHI');
  let cerchi = read('autofficina-cerchi.html');
  cerchi = sub(cerchi, 'href="#catalogo"', 'href="#afs-catalog"', 'lente di ricerca → catalogo');
  const morti = /href="#(vulcano-gt|monza-r|stelvio-x|imola-s|targa-rs|mugello-v|fiorano-t|zonda-se)"/g;
  if(loquace) console.log('  ok  card cerchi: ' + (cerchi.match(morti) || []).length + ' link morti → catalogo');
  cerchi = cerchi.replace(morti, 'href="#afs-catalog"');

  if(loquace) console.log('\n— SHOP e CONTATTI');
  const shop = read('autofficina-shop.html');
  const contatti = read('autofficina-contatti.html');
  if(loquace) console.log('  ok  nessuna modifica ai sorgenti');

  return { hero, cerchi, shop, contatti };
}

/* ------------------------------------------------------------------
   1. Sito statico
   ------------------------------------------------------------------ */
const statiche = preparaSezioni({
  video:    'video/hero.mp4',
  endframe: 'img/hero-endframe.jpg'
});

const perf = fs.readFileSync(path.join(__dirname, 'perf.html'), 'utf8');

const head = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SIMEONE Motor — Ricambi e performance auto</title>
<meta name="description" content="Cerchi in lega, scarichi sportivi, chip tuning, freni e assetti. Catalogo completo di ricambi e accessori auto: prezzi trasparenti, montaggio incluso, consegna in 48 ore.">
<meta name="theme-color" content="#050505">
<meta property="og:type" content="website">
<meta property="og:title" content="SIMEONE Motor — Ricambi e performance auto">
<meta property="og:description" content="Catalogo completo di ricambi auto: cerchi, terminali di scarico, impianti frenanti, sospensioni, componenti motore e accessori.">
<meta property="og:image" content="img/hero-endframe.jpg">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Ccircle cx='13' cy='13' r='11.5' fill='%23050505' stroke='%23ffffff' stroke-width='1.6'/%3E%3Ccircle cx='13' cy='13' r='4' fill='%23e10600'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net">
<script>
  /* PERF — niente smooth scroll JS: lo snippet dello shop avviava Lenis
     con lerp 0.1, cioè la pagina insegue la rotella muovendosi del 10%
     per frame. Lo scroll nativo del browser è immediato e fluido.
     Interruttore previsto dallo snippet stesso. */
  window.__afLenisOff = true;
</script>
<style>
  html{ scroll-behavior:smooth; }
  body{ margin:0; background:#050505; -webkit-font-smoothing:antialiased; }
  @media (prefers-reduced-motion:reduce){ html{ scroll-behavior:auto; } }
</style>
</head>
<body>
`;

const out = path.join(OUT, 'index.html');
fs.writeFileSync(out,
  head + statiche.hero + '\n' + statiche.cerchi + '\n' + statiche.shop + '\n' +
  statiche.contatti + '\n' + perf + '\n</body>\n</html>\n',
  'utf8');
console.log('\n✓ ' + n + ' sostituzioni applicate');
console.log('✓ sito statico → ' + out + '  (' + Math.round(fs.statSync(out).size / 1024) + ' KB)');

/* ------------------------------------------------------------------
   2. Sezioni per WordPress (stesse regole, percorsi degli upload)
   ------------------------------------------------------------------ */
if(fs.existsSync(WP)){
  loquace = false;
  const perWp = preparaSezioni({
    video:    '/wp-content/uploads/simeone/hero.mp4',
    endframe: '/wp-content/uploads/simeone/hero-endframe.jpg'
  });

  const mappa = {
    'autofficina-hero.html':     perWp.hero,
    'autofficina-cerchi.html':   perWp.cerchi,
    'autofficina-shop.html':     perWp.shop,
    'autofficina-contatti.html': perWp.contatti,
    'perf.html':                 perf
  };

  for(const [file, contenuto] of Object.entries(mappa)){
    fs.writeFileSync(path.join(WP, file), contenuto, 'utf8');
  }
  console.log('✓ sezioni WordPress → ' + WP + '  (' + Object.keys(mappa).length + ' file)');
  console.log('  poi:  cd ../wordpress-simeone && docker compose run --rm cli wp eval-file /setup/pagina-home.php');
} else {
  console.log('· progetto WordPress non presente accanto a questo: salto le sezioni per wp');
}
console.log('');
