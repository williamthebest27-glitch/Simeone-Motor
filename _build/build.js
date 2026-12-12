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
   Taglio verificato: sostituisce tutto ciò che sta tra due marcatori
   (inizio incluso, fine esclusa; fine null = fino in fondo).
   ------------------------------------------------------------------ */
function cut(s, start, end, to, label){
  const a = s.indexOf(start);
  const b = end === null ? s.length : s.indexOf(end, a + start.length);
  if(a < 0 || b < 0){ console.error('✗ NON TROVATO [' + label + ']'); process.exit(1); }
  if(loquace){ console.log('  ok  ' + label); n++; }
  return s.slice(0, a) + to + s.slice(b);
}

/* ------------------------------------------------------------------
   Catalogo collegato al pannello /admin — SOLO sito Vercel.
   I prodotti dimostrativi lasciano il posto a quelli pubblicati nel
   database (/api/catalogo); via carrello, preferiti, confronto,
   recensioni e promesse di spedizione: ogni prodotto si aggiunge a
   una richiesta d'acquisto (pubblico/assets/richiesta.js).
   Le sezioni per Elementor/WordPress restano quelle di sempre.
   ------------------------------------------------------------------ */
function catalogoLive(sez){
  // hero del sito Vercel (mockup Porsche GT3): sostituisce la hero video
  // delle sezioni Elementor, che restano invariate per WordPress
  if(loquace) console.log('\n— HERO (solo Vercel)');
  const heroVercel = fs.readFileSync(path.join(__dirname, 'hero-vercel.html'), 'utf8');
  if(!heroVercel.includes('id="af-hero"')){ console.error('✗ NON TROVATO [hero Vercel: id af-hero]'); process.exit(1); }
  sez = { ...sez, hero: heroVercel };
  if(loquace){ console.log('  ok  hero: sfondo Porsche e BMW, nav a pillola, CTA e punti di forza'); n++; }

  if(loquace) console.log('\n— CERCHI LIVE (solo Vercel)');
  let cerchi = sez.cerchi;
  cerchi = sub(cerchi,
    '        Otto linee esclusive, dal monoblocco forgiato al flow-formed.\n' +
    '        Progettate al decimo di grammo, finite a mano.',
    '        Una selezione dei cerchi a catalogo: apri la scheda per\n' +
    '        misure, forature e prezzi, poi chiedi il preventivo.',
    'cerchi: sottotitolo senza "otto linee esclusive"');
  cerchi = sub(cerchi,
    '<b><i id="afw-count">00</i>/08</b>\n      <span>Modelli in gamma</span>',
    '<b><i id="afw-count">00</i>/<span id="afw-total">–</span></b>\n      <span>Modelli in vetrina</span>',
    'cerchi: contatore sui modelli reali');
  cerchi = sub(cerchi,
    '<p class="afw__ctanote">Oltre <b>2.400</b> combinazioni · consegna in <b>48h</b> · montaggio incluso</p>',
    '<p class="afw__ctanote">Misure, forature e prezzi nel catalogo · <b>richiedi il preventivo</b> · montaggio incluso</p>',
    'cerchi: niente "2.400 combinazioni" e "48h"');
  cerchi = sub(cerchi,
    "    'Cerchi forgiati 20\" nero opaco…',\n" +
    "    'Monza R 19\" — 5×112…',\n" +
    "    'Pneumatici 245/40 R19…',\n" +
    "    'Zonda SE 21\" bronzo…',\n" +
    "    'Kit ruote complete inverno…'",
    "    'Cerchi 20\" nero lucido…',\n" +
    "    'Cerchi 5×112 — 19\"…',\n" +
    "    'Cerchi bronzo 21\"…'",
    'cerchi: ricerche suggerite senza modelli inventati');
  // via nomi, misure, badge e prezzi dei cerchi dimostrativi anche dal sorgente
  // (nascosti a schermo, ma li leggerebbero i motori di ricerca)
  for(const [re, to, label] of [
    [/<h3 class="afw-card__name">[\s\S]*?<\/h3>/g, '<h3 class="afw-card__name"></h3>', 'nomi'],
    [/<p class="afw-card__meta">[\s\S]*?<\/p>/g, '<p class="afw-card__meta"></p>', 'misure'],
    [/<span class="afw-card__price">[\s\S]*?<\/span>/g, '<span class="afw-card__price"></span>', 'prezzi'],
    [/<span class="afw-card__badge">[\s\S]*?<\/span>/g, '<span class="afw-card__badge"></span>', 'badge']
  ]){
    const found = (cerchi.match(re) || []).length;
    if(found !== 8){ console.error('✗ NON TROVATO [cerchi: ' + label + ' demo — attesi 8, trovati ' + found + ']'); process.exit(1); }
    cerchi = cerchi.replace(re, to);
    if(loquace){ console.log('  ok  cerchi: ' + label + ' dimostrativi tolti dal sorgente'); n++; }
  }
  cerchi = cerchi + '\n' + fs.readFileSync(path.join(__dirname, 'cerchi-live.html'), 'utf8');
  if(loquace){ console.log('  ok  cerchi: card con i modelli reali da /api/catalogo'); n++; }

  if(loquace) console.log('\n— CATALOGO LIVE (solo Vercel)');
  let shop = sez.shop;

  shop = sub(shop,
    '        Prezzi trasparenti, montaggio incluso, consegna in 48 ore.',
    '        Prezzi trasparenti e montaggio incluso: scegli il prodotto e inviaci una richiesta.',
    'hero: niente promessa di consegna in 48 ore');

  // testi allineati ai reparti attivi (cerchi, assetti e scarichi): niente
  // chip, freni né marchi che il catalogo non tratta
  shop = sub(shop,
    '        Cerchi, scarichi, chip, freni e assetti selezionati dai migliori marchi al mondo.',
    '        Cerchi in lega, assetti sportivi e scarichi per auto e moto, selezionati dai migliori marchi.',
    'hero: solo i reparti attivi, per auto e moto');
  shop = sub(shop,
    'Dalla ruota al software motore: naviga per reparto e trova solo ciò che è compatibile con la tua auto.',
    'Dai cerchi agli scarichi, per auto e moto: naviga per reparto e trova solo ciò che è compatibile con il tuo veicolo.',
    'reparti: sottotitolo senza "software motore", per auto e moto');
  // marchi veri del catalogo (in ordine di prodotti); catalogo-live.html
  // li riallinea poi con quelli pubblicati
  shop = sub(shop,
    ['Brabus', 'Akrapovič', 'OZ Racing', 'Brembo', 'Bilstein', 'KW Suspension', 'Öhlins', 'BC Forged', 'Milltek', 'Michelin']
      .map(b => '      <span class="afs-brands__item">' + b + '</span>\n').join(''),
    ['MTS Technik', 'Keskin', 'MAM', 'Wheelforce', 'WP Wheels', 'Aversus', 'RC Design', 'Brock', 'Mille Miglia']
      .map(b => '      <span class="afs-brands__item">' + b + '</span>\n').join(''),
    'striscia marchi: i marchi del catalogo');

  shop = sub(shop,
    '        <div class="afs-stat"><b data-count="12400" data-suffix="+">0</b><span>Prodotti a stock</span></div>\n' +
    '        <div class="afs-stat"><b data-count="48" data-suffix="h">0</b><span>Consegna express</span></div>\n' +
    '        <div class="afs-stat"><b><i data-count="49" data-decimals="1">0</i>/5</b><span>2.400 recensioni</span></div>\n',
    '        <div class="afs-stat"><b data-live="prodotti">–</b><span>Prodotti a catalogo</span></div>\n' +
    '        <div class="afs-stat"><b data-live="misure">–</b><span>Misure e varianti</span></div>\n',
    'hero: numeri reali dal catalogo al posto di stock, 48h e recensioni');

  shop = sub(shop,
    'Forgiati, flow-formed e fusi. Otto linee esclusive dal 17" al 23", con montaggio e bilanciatura inclusi.',
    'Cerchi in lega dal 17" al 23" nelle forature più diffuse, con montaggio e bilanciatura inclusi.',
    'reparto cerchi: descrizione coerente col catalogo');

  // le marmitte sono l'unico reparto per auto e per moto (vehicle_type
  // "tutti"): la scheda lo dice, con gli scarichi moto del catalogo
  shop = sub(shop,
    '<p class="afs-cat__desc">Cat-back, downpipe e valvolari. Sound e prestazioni, con mappatura dedicata.</p>',
    '<p class="afs-cat__desc">Cat-back, downpipe e valvolari per auto, slip-on e impianti completi per moto. Sound e prestazioni, con mappatura dedicata.</p>',
    'reparto marmitte: auto e moto');

  shop = sub(shop,
    'Filtra per reparto, marca, materiale e prestazioni. Ogni prodotto mostra compatibilità e disponibilità in tempo reale.',
    'Auto o moto: filtra per reparto, marca e misura. Scegli il prodotto e invia una richiesta: ti rispondiamo con disponibilità e preventivo, senza pagamenti online.',
    'catalogo: sottotitolo');

  shop = cut(shop, '          <!-- La tua auto -->', '        </aside>',
    '          <div id="afs-dyn-filters"></div>\n', 'filtri generati dal database');

  shop = sub(shop, '<option value="rating">Più votati</option>', '<option value="name">Nome A–Z</option>',
    'ordinamento: niente "più votati"');

  shop = cut(shop, '        <div class="afs-modal__foot">', '  <!-- TOASTS -->',
    '        <div class="afs-modal__foot">\n' +
    '          <div class="afs-modal__price" id="afs-modal-price"></div>\n' +
    '          <div class="afs-modal__req">\n' +
    '            <label id="afs-modal-variant-wrap">Misura<select id="afs-modal-variant"></select></label>\n' +
    '            <label>Quantità<input id="afs-modal-qty" type="number" min="1" max="99" value="1" inputmode="numeric"></label>\n' +
    '          </div>\n' +
    '          <div class="afs-modal__actions">\n' +
    '            <button class="afs-btn" type="button" id="afs-modal-add">\n' +
    '              Aggiungi alla richiesta\n' +
    '              <svg width="17" height="14" viewBox="0 0 17 14" fill="none" aria-hidden="true"><path d="M1 7h14M10 1.5 15.5 7 10 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>\n' +
    '            </button>\n' +
    '            <a class="afs-modal__more" id="afs-modal-more" href="#">Scheda completa</a>\n' +
    '          </div>\n' +
    '          <p class="afs-modal__note">Nessun pagamento online: ricevi disponibilità e preventivo.</p>\n' +
    '        </div>\n' +
    '      </div>\n' +
    '    </div>\n' +
    '  </div>\n\n',
    'anteprima: scelta misura e "aggiungi alla richiesta" al posto del carrello');

  shop = cut(shop,
    '<script>\n(function(){\n  "use strict";\n  var root = document.getElementById("afs-shop");',
    null,
    fs.readFileSync(path.join(__dirname, 'catalogo-live.html'), 'utf8'),
    'script del catalogo: dati da /api/catalogo');

  // nuovo marchio: Imperial Performance (prima Simeone Motor)
  if(loquace) console.log('\n— MARCHIO (solo Vercel)');
  let contatti = sez.contatti;
  contatti = cut(contatti, '<a class="afc-foot__logo" href="#af-hero">', '\n      <!-- ⚠ SOSTITUIRE: ragione sociale',
    '<a class="afc-foot__logo" href="#af-hero" aria-label="Imperial Performance — inizio pagina">\n' +
    '        <img src="img/logo-imperial-200.webp" srcset="img/logo-imperial-200.webp 200w, img/logo-imperial-320.webp 320w" sizes="120px"' +
    ' width="200" height="155" alt="Imperial Performance" loading="lazy" decoding="async" style="height:84px;width:auto;display:block">\n' +
    '      </a>',
    'piè di pagina: logo ufficiale Imperial Performance');
  contatti = sub(contatti, '<span id="afc-anno">2026</span> Simeone Motor</span>', '<span id="afc-anno">2026</span> Imperial Performance</span>',
    'piè di pagina: ragione sociale');
  // "Di cosa hai bisogno": ogni voce sa a quale reparto corrisponde, così
  // catalogo-live.html toglie quelle dei reparti disattivati nel pannello
  for(const [label, cat] of [['Cerchi in lega', 'cerchi'], ['Marmitte sportive', 'marmitte'], ['Chip tuning', 'chip'],
    ['Pneumatici', 'pneumatici'], ['Impianto frenante', 'freni'], ['Assetto e sospensioni', 'assetti']]){
    contatti = sub(contatti, '<option value="' + label + '">', '<option value="' + label + '" data-cat="' + cat + '">',
      'modulo contatti: voce "' + label + '" → reparto ' + cat);
  }
  contatti = sub(contatti, '<option value="Altro">Altro &mdash; non lo so</option>', '<option value="Altro">Altro</option>',
    'modulo contatti: "Altro — non lo so" → "Altro"');

  // dati reali dall'Impressum di imperial-performance.com: sede, email,
  // P.IVA. Telefono, WhatsApp e orari erano segnaposto (numero svizzero
  // inventato): telefono e orari tolti finché non ci sono quelli veri;
  // WhatsApp ha il numero vero (+41 79 557 34 91, come whatsapp.js).
  if(loquace) console.log('\n— CONTATTI REALI (solo Vercel)');
  const MAPPA = 'Via+Cannata+53%2C+88069+Stalett%C3%AC+CZ%2C+Italia';
  contatti = sub(contatti,
    '     ⚠ SOSTITUIRE: cerca i commenti "⚠ SOSTITUIRE" per i dati reali\n     (indirizzo, telefono, email, orari, P.IVA).',
    '     Sito Vercel: sede, email e P.IVA dall\'Impressum; telefono e orari\n     tolti finché non ci sono quelli veri.',
    'contatti: intestazione senza segnaposto');
  contatti = sub(contatti,
    '        <!-- ⚠ SOSTITUIRE: indirizzo reale dell\'officina (anche nei due link Google Maps) -->',
    '        <!-- sede (anche nel link "Indicazioni") -->', 'contatti: commento sede');
  contatti = sub(contatti, '<span class="afc-card__lbl">Officina</span>', '<span class="afc-card__lbl">Sede</span>',
    'contatti: "Officina" → "Sede"');
  // auto e moto: il sottotitolo e l'esempio del campo "Veicolo" parlano di tutte e due
  contatti = sub(contatti, 'Scrivici modello e anno dell&rsquo;auto: ti diciamo cosa',
    'Scrivici modello e anno della tua auto o moto: ti diciamo cosa', 'contatti: sottotitolo per auto e moto');
  contatti = sub(contatti, 'placeholder="Es. Golf 7 GTI 2017">',
    'placeholder="Es. Golf 7 GTI 2017 o S 1000 RR">', 'contatti: esempio di veicolo anche moto');
  contatti = sub(contatti, 'href="https://www.google.com/maps/search/?api=1&amp;query=46.0037,8.9511"',
    'href="https://www.google.com/maps/search/?api=1&amp;query=' + MAPPA + '"', 'contatti: mappa sulla sede');
  contatti = sub(contatti,
    '              Via Esempio 12\n              <small>6900 Lugano (TI) &mdash; Svizzera</small>',
    '              Via Cannata 53\n              <small>88069 Stalett&igrave; (CZ) &mdash; Italia</small>',
    'contatti: indirizzo Via Cannata 53, Stalettì');
  contatti = cut(contatti, '        <!-- ⚠ SOSTITUIRE: numero reale, qui e nel link tel: -->', '        <!-- ⚠ SOSTITUIRE: email reale',
    '', 'contatti: via il numero di telefono inventato');
  contatti = sub(contatti,
    '        <!-- ⚠ SOSTITUIRE: email reale, qui e nella costante DESTINATARIO in fondo -->',
    '        <!-- email: la stessa della costante DESTINATARIO in fondo -->', 'contatti: commento email');
  contatti = sub(contatti,
    'href="mailto:info@simeonemotor.ch">\n              info@simeonemotor.ch',
    'href="mailto:info@imperial-performance.com">\n              info@imperial-performance.com',
    'contatti: email info@imperial-performance.com');
  contatti = cut(contatti, '        <!-- ⚠ SOSTITUIRE: orari reali -->', '        <div class="afc-quick" data-afc-rise>',
    '', 'contatti: via gli orari segnaposto');
  contatti = cut(contatti, '          <a class="afc-quick__btn" href="tel:+41910000000">', '          <a class="afc-quick__btn"\n             href="https://www.google.com/maps/dir/',
    '          <a class="afc-quick__btn" href="mailto:info@imperial-performance.com">\n' +
    '            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">\n' +
    '              <rect x="3" y="5" width="18" height="14" rx="2.5"/>\n' +
    '              <path d="m3.8 6.5 8.2 6 8.2-6" stroke-linejoin="round"/>\n' +
    '            </svg>\n' +
    '            Scrivici\n' +
    '          </a>\n' +
    // data-smw-link: whatsapp.js aggiunge il saluto nella lingua della pagina
    '          <a class="afc-quick__btn" href="https://wa.me/41795573491" target="_blank" rel="noopener" data-smw-link>\n' +
    '            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">\n' +
    '              <path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.4L3.5 20.5l1.6-4.6A8.4 8.4 0 1 1 20.5 11.6Z" stroke-linejoin="round"/>\n' +
    '              <path d="M9.2 8.4c.5 2.6 2.4 4.6 5 5.2l1-1.4 2 .9v1.6c-3.4.5-7.3-3-7.7-6.7l1.4-.3Z" stroke-linejoin="round"/>\n' +
    '            </svg>\n' +
    '            WhatsApp\n' +
    '          </a>\n',
    'contatti: "Chiama" (numero inventato) → "Scrivici"; WhatsApp con il numero vero');
  contatti = sub(contatti, 'destination=46.0037,8.9511', 'destination=' + MAPPA, 'contatti: indicazioni verso la sede');
  contatti = cut(contatti, '          <!-- ⚠ SOSTITUIRE: quando esiste la pagina privacy', '          <span>Ho letto',
    '', 'contatti: commento privacy');
  contatti = sub(contatti, '<b>informativa privacy</b>',
    '<a href="/it/privacy" target="_blank" rel="noopener"><b>informativa privacy</b></a>',
    'contatti: link all\'informativa privacy');
  contatti = sub(contatti,
    '      <!-- ⚠ SOSTITUIRE: ragione sociale e numero IVA reali -->',
    '      <!-- dati dell\'Impressum: ditta individuale di Sandro Simeone -->', 'piè di pagina: commento');
  contatti = sub(contatti,
    '        <span>IVA CHE-000.000.000</span>\n        <span>Lugano &middot; Svizzera</span>\n      </div>',
    '        <span>P.IVA IT03980450799</span>\n        <span>Stalett&igrave; (CZ) &middot; Italia</span>\n      </div>\n' +
    '      <nav class="afc-foot__legal" aria-label="Informazioni legali">\n' +
    '        <a href="/it/chi-siamo">Chi siamo</a>\n' +
    '        <a href="/it/termini">Termini</a>\n' +
    '        <a href="/it/privacy">Privacy</a>\n' +
    '        <a href="/it/cookie">Cookie</a>\n' +
    '        <a href="/it/impressum">Note legali</a>\n' +
    '      </nav>',
    'piè di pagina: P.IVA, sede e link alle pagine legali');
  contatti = sub(contatti, '\n  /* ==================== REVEAL ====================',
    '\n  .afc-foot__legal{ display:flex; gap:18px; flex-wrap:wrap; font-family:var(--afc-mono); font-size:10.5px; letter-spacing:.14em; text-transform:uppercase; }\n' +
    '  .afc-foot__legal a{ color:rgba(255,255,255,.55); transition:color .25s; }\n' +
    '  .afc-foot__legal a:hover{ color:#fff; }\n' +
    '\n  /* ==================== REVEAL ====================',
    'piè di pagina: stile dei link legali');
  // firma di chi ha realizzato il sito (solo Vercel)
  contatti = sub(contatti, '        <a href="/it/impressum">Note legali</a>\n      </nav>\n',
    '        <a href="/it/impressum">Note legali</a>\n      </nav>\n' +
    '      <p class="afc-foot__credit">Sito realizzato da <a href="https://lyamflow.com" target="_blank" rel="noopener">LyamFlow</a></p>\n',
    'piè di pagina: "Sito realizzato da LyamFlow"');
  contatti = sub(contatti, '\n  /* ==================== REVEAL ====================',
    '\n  .afc-foot__credit{ flex-basis:100%; margin:0; padding-top:18px; border-top:1px solid var(--afc-border-soft); font-size:12.5px; letter-spacing:.02em; color:rgba(255,255,255,.4); text-align:center; }\n' +
    '  .afc-foot__credit a{ color:rgba(255,255,255,.75); text-decoration:underline; text-underline-offset:3px; text-decoration-color:rgba(255,255,255,.25); transition:color .25s, text-decoration-color .25s; }\n' +
    '  .afc-foot__credit a:hover{ color:#fff; text-decoration-color:var(--afc-red); }\n' +
    '  @media (max-width:640px){ .afc-foot__credit{ text-align:left; } }\n' +
    '\n  /* ==================== REVEAL ====================',
    'piè di pagina: stile della firma LyamFlow');
  contatti = sub(contatti,
    '     ⚠ SOSTITUIRE: l\'indirizzo qui sotto con quello reale. */\n  var DESTINATARIO = "info@simeonemotor.ch";',
    '     Sito Vercel: indirizzo dell\'Impressum. */\n  var DESTINATARIO = "info@imperial-performance.com";',
    'modulo contatti: destinatario info@imperial-performance.com');

  // video della GT3 (8 s, 60 fps, in loop) in sottimpressione sotto i
  // contatti: video/contatti-gt3.mp4, 1600×800, 3,4 MB. Solo da 701 px
  // in su; sul telefono la sezione resta com'era e il video non si scarica.
  if(loquace) console.log('\n— VIDEO DI SFONDO DEI CONTATTI (solo Vercel)');
  contatti = sub(contatti, '  <i class="afc__glow afc__glow--top" aria-hidden="true"></i>',
    '  <!-- video della GT3 in sottimpressione (da 701 px in su, vedi script in fondo) -->\n' +
    '  <div class="afc__video" aria-hidden="true">\n' +
    '    <video width="1600" height="800" muted loop playsinline preload="none" disablepictureinpicture disableremoteplayback tabindex="-1">\n' +
    '      <source src="video/contatti-gt3.mp4" type="video/mp4">\n' +
    '    </video>\n' +
    '  </div>\n' +
    '  <i class="afc__glow afc__glow--top" aria-hidden="true"></i>',
    'contatti: video di sfondo della GT3');
  contatti = sub(contatti, '\n  /* ==================== REVEAL ====================',
    '\n  /* ==================== VIDEO DI SFONDO ====================\n' +
    '     La GT3 gira in loop sotto la sezione, attenuata e sfumata in alto\n' +
    '     (stacco morbido dalla sezione prima), in basso (il piè di pagina\n' +
    '     resta sul nero) e a sinistra dietro il titolo, così testi e modulo\n' +
    '     restano leggibili; il modulo lascia trasparire appena il video.\n' +
    '     .has-video lo accende (da 701 px in su, senza "riduci movimento"\n' +
    '     né risparmio dati), .is-video-on lo fa comparire quando parte. */\n' +
    '  .afc__video{\n' +
    '    position:absolute; inset:0; z-index:0; pointer-events:none;\n' +
    '    display:none; opacity:0; transition:opacity 1.4s ease;\n' +
    '  }\n' +
    '  .afc__video video{ display:block; width:100%; height:100%; object-fit:cover; opacity:.36; }\n' +
    '  .afc__video::after{\n' +
    '    content:""; position:absolute; inset:0;\n' +
    '    background:\n' +
    '      linear-gradient(to bottom, var(--afc-black) 0%, rgba(5,5,5,0) 20%, rgba(5,5,5,0) 58%, var(--afc-black) 88%),\n' +
    '      linear-gradient(to right, rgba(5,5,5,.7) 0%, rgba(5,5,5,.2) 45%, rgba(5,5,5,0) 70%);\n' +
    '  }\n' +
    '  .afc.has-video .afc__video{ display:block; }\n' +
    '  .afc.is-video-on .afc__video{ opacity:1; }\n' +
    '  .afc.has-video .afc-form{ background:linear-gradient(180deg, rgba(17,19,24,.88), rgba(12,13,16,.92)); }\n' +
    '  @media (max-width:700px){ .afc__video{ display:none !important; } }\n' +
    '\n  /* ==================== REVEAL ====================',
    'contatti: stile del video di sfondo');
  contatti = sub(contatti, '\n  /* ---------- invio ----------',
    '\n  /* ---------- video di sfondo (da 701 px in su) ----------\n' +
    '     Si scarica solo quando la sezione si avvicina, gira solo mentre è\n' +
    '     in vista e si ferma appena esce, così non pesa su processore e\n' +
    '     batteria. Niente video con "riduci movimento", risparmio dati o\n' +
    '     rete 2G; sotto i 701 px la sezione resta com\'era. */\n' +
    '  var bg = root.querySelector(".afc__video video");\n' +
    '  var rete = navigator.connection || {};\n' +
    '  var largo = window.matchMedia("(min-width:701px)");\n' +
    '  if(bg && window.IntersectionObserver && largo.matches &&\n' +
    '     !window.matchMedia("(prefers-reduced-motion:reduce)").matches &&\n' +
    '     !rete.saveData && !/(^|-)2g$/.test(rete.effectiveType || "")){\n' +
    '    root.classList.add("has-video");\n' +
    '    bg.muted = true;\n' +
    '    var inVista = false;\n' +
    '    var gira = function(){\n' +
    '      if(inVista && largo.matches){\n' +
    '        var p = bg.play();\n' +
    '        if(p && p.catch) p.catch(function(){});\n' +
    '      } else if(!bg.paused){ bg.pause(); }\n' +
    '    };\n' +
    '    bg.addEventListener("playing", function(){ root.classList.add("is-video-on"); });\n' +
    '    bg.addEventListener("error", function(){ root.classList.remove("has-video", "is-video-on"); }, true);\n' +
    '    new IntersectionObserver(function(entries){\n' +
    '      inVista = entries[entries.length - 1].isIntersecting;\n' +
    '      gira();\n' +
    '    }, { rootMargin:"200px 0px" }).observe(root);\n' +
    '    if(largo.addEventListener) largo.addEventListener("change", gira);\n' +
    '  }\n' +
    '\n  /* ---------- invio ----------',
    'contatti: script del video di sfondo');

  return { ...sez, cerchi, shop, contatti };
}

/* ------------------------------------------------------------------
   1. Sito statico
   ------------------------------------------------------------------ */
const statiche = catalogoLive(preparaSezioni({
  video:    'video/hero.mp4',
  endframe: 'img/hero-endframe.jpg'
}));

const perf = fs.readFileSync(path.join(__dirname, 'perf.html'), 'utf8');

const head = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Imperial Performance — Ricambi e performance per auto e moto</title>
<meta name="description" content="Cerchi in lega, assetti sportivi e scarichi per auto e moto: molle, kit assetto, assetti a ghiera e impianti Remus. Scegli il prodotto e richiedi disponibilità e preventivo.">
<meta name="theme-color" content="#050505">
<meta property="og:type" content="website">
<meta property="og:title" content="Imperial Performance — Ricambi e performance per auto e moto">
<meta property="og:site_name" content="Imperial Performance">
<meta property="og:description" content="Catalogo di cerchi in lega, assetti sportivi e scarichi per auto e moto: molle ribassate, kit assetto, assetti a ghiera, impianti di scarico e accessori.">
<meta property="og:image" content="https://imperial-performance.vercel.app/img/hero-auto-moto-og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<link rel="preload" as="image" href="/img/hero-auto-moto-1800.webp" imagesrcset="/img/hero-auto-moto-1000.webp 1000w, /img/hero-auto-moto-1800.webp 1800w, /img/hero-auto-moto-2560.webp 2560w" imagesizes="(max-width:1099px) 128vw, 86vw" media="(min-width:701px)" fetchpriority="high">
<link rel="preload" as="image" href="/img/hero-auto-moto-m-1086.webp" imagesrcset="/img/hero-auto-moto-m-720.webp 720w, /img/hero-auto-moto-m-1086.webp 1086w, /img/hero-auto-moto-m-1440.webp 1440w" imagesizes="104vw" media="(max-width:700px)" fetchpriority="high">
<link rel="icon" type="image/png" sizes="64x64" href="/img/favicon-64.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'">
<link rel="stylesheet" href="/assets/richiesta.css">
<script src="/assets/richiesta.js" defer></script>
<script src="/assets/cookie.js" defer></script>
<script src="/assets/whatsapp.js" defer></script>
<script>
  /* PERF — niente smooth scroll JS: lo snippet dello shop avviava Lenis
     con lerp 0.1, cioè la pagina insegue la rotella muovendosi del 10%
     per frame. Lo scroll nativo del browser è immediato e fluido.
     Interruttore previsto dallo snippet stesso. */
  window.__afLenisOff = true;
</script>
<script>
  /* Lingua e valuta del visitatore.
     • window.__smCurrency: Promise con "CHF" o "EUR". Prima la scelta
       esplicita (cookie sm_valuta), poi il paese da cui si collega
       (/api/geo, memorizzato per la sessione); senza risposta CHF.
     • click su [data-set-lang]: ricorda la lingua scelta (cookie sm_lang),
       il link porta poi alla pagina in quella lingua.
     • click su [data-sm-cur]: ricorda la valuta e avvisa il catalogo
       con l'evento "sm:valuta", senza ricaricare la pagina. */
  (function(){
    var YEAR = 31536000;
    function setCookie(k, v){ document.cookie = k + "=" + v + "; path=/; max-age=" + YEAR + "; samesite=lax"; }
    function norm(c){ return c === "EUR" ? "EUR" : "CHF"; }
    var m = document.cookie.match(/(?:^|; )sm_valuta=(CHF|EUR)(?:;|$)/), p;
    if (m) p = Promise.resolve(m[1]);
    else {
      var s = null;
      try { s = sessionStorage.getItem("sm_geo_cur"); } catch (e) {}
      p = (s === "CHF" || s === "EUR") ? Promise.resolve(s)
        : fetch("/api/geo", { credentials: "same-origin" })
            .then(function(r){ return r.ok ? r.json() : null; })
            .then(function(j){
              var c = norm(j && j.currency);
              try { sessionStorage.setItem("sm_geo_cur", c); } catch (e) {}
              return c;
            })
            .catch(function(){ return "CHF"; });
    }
    window.__smCurrency = p;
    function paint(c){
      var bs = document.querySelectorAll("[data-sm-cur]");
      for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", bs[i].getAttribute("data-sm-cur") === c ? "true" : "false");
    }
    p.then(function(c){
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function(){ paint(c); });
      else paint(c);
    });
    document.addEventListener("click", function(e){
      var t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      var a = t.closest("[data-set-lang]");
      if (a) { setCookie("sm_lang", a.getAttribute("data-set-lang")); return; }
      var b = t.closest("[data-sm-cur]");
      if (!b) return;
      var c = norm(b.getAttribute("data-sm-cur"));
      setCookie("sm_valuta", c);
      window.__smCurrency = Promise.resolve(c);
      paint(c);
      window.dispatchEvent(new CustomEvent("sm:valuta", { detail: c }));
    });
  })();
</script>
<style>
  html{ scroll-behavior:smooth; }
  body{ margin:0; background:#050505; -webkit-font-smoothing:antialiased; }
  @media (prefers-reduced-motion:reduce){ html{ scroll-behavior:auto; } }
</style>
</head>
<body>
`;

// preloader da 3 secondi con l'auto vettoriale (subito dopo <body>, così compare per primo)
const preloader = fs.readFileSync(path.join(__dirname, 'preloader.html'), 'utf8');

const out = path.join(OUT, 'index.html');
fs.writeFileSync(out,
  head + preloader + '\n' + statiche.hero + '\n' + statiche.cerchi + '\n' + statiche.shop + '\n' +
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

/* ------------------------------------------------------------------
   3. Pacchetto da incollare a mano in Elementor, su un WordPress
      qualunque. Stesse regole, ma gli asset puntano al sito pubblico
      così le sezioni funzionano già al primo incolla; l'intestazione
      di ogni file dice come rimpiazzarli con la Libreria Media.
   ------------------------------------------------------------------ */
const CONSEGNA = path.resolve(OUT, '..', 'sezioni-elementor');
const PUBBLICO = 'https://simeone-motor.vercel.app';

loquace = false;
const perElementor = preparaSezioni({
  video:    PUBBLICO + '/video/hero.mp4',
  endframe: PUBBLICO + '/img/hero-endframe.jpg'
});

function intestazione(numero, titolo, righe){
  const bordo = '     ' + '='.repeat(58);
  return [
    '<!-- ' + '='.repeat(60),
    '     SIMEONE MOTOR — ' + numero + ' · ' + titolo.toUpperCase(),
    bordo,
    '     Incolla TUTTO il contenuto di questo file in UN SOLO widget',
    '     HTML di Elementor. Non spezzarlo su più widget.',
    '',
    ...righe.map(r => '     ' + r),
    '',
    '     Ordine dei widget nella pagina: 01 → 02 → 03 → 04 → 05',
    '     ' + '='.repeat(58) + ' -->',
    ''
  ].join('\n');
}

const avvisoAsset = [
  '⚠ DUE URL PUNTANO AL SITO DI ANTEPRIMA (simeone-motor.vercel.app):',
  '  il video della hero e il suo fotogramma finale.',
  '  Funzionano subito, ma NON lasciarli così in produzione: carica',
  '  hero.mp4 e hero-endframe.jpg nella Libreria Media di WordPress e',
  '  sostituisci i due indirizzi. Cerca "simeone-motor.vercel.app".'
];

const consegna = {
  '01-hero.html': intestazione('01', 'Hero', avvisoAsset.concat([
    '',
    'La prima riga spegne lo smooth scroll JS che la sezione 03 carica',
    'di suo: senza, lo scroll di tutta la pagina diventa pesante.',
    'Deve restare in cima e deve stare PRIMA della sezione 03.'
  ])) +
    '<script>window.__afLenisOff = true;</script>\n\n' + perElementor.hero,

  '02-cerchi.html': intestazione('02', 'Cerchi in lega', [
    'Otto modelli disegnati in SVG: nessuna immagine da caricare.',
    'I pulsanti DETTAGLI e la lente puntano al catalogo della sezione 03.',
    'Quando avrai le schede prodotto WooCommerce, sostituisci quei link',
    'con gli URL veri: cerca href="#afs-catalog".'
  ]) + perElementor.cerchi,

  '03-shop.html': intestazione('03', 'Catalogo', [
    'Vetrina con ricerca, reparti, filtri e anteprima rapida.',
    'I prodotti qui dentro sono di esempio, scritti nel JavaScript in',
    'fondo al file: servono a far vedere il layout. Quando il catalogo',
    'sarà su WooCommerce, questa sezione va sostituita dalla griglia',
    'prodotti vera (widget Prodotti di Elementor o shortcode',
    '[products]), tenendo hero, ricerca e reparti.'
  ]) + perElementor.shop,

  '04-contatti.html': intestazione('04', 'Contatti e footer', [
    '⚠ DATI SEGNAPOSTO: indirizzo, telefono, email, orari e partita IVA',
    '  vanno sostituiti. Cerca "SOSTITUIRE" nel file.',
    '',
    'Il modulo apre il programma di posta dell\'utente. Su WordPress',
    'conviene sostituirlo con il widget Modulo di Elementor o WPForms:',
    'togli il <form> e lo <script> in fondo, e tieni il resto.'
  ]) + perElementor.contatti,

  '05-performance.html': intestazione('05', 'Correzioni di performance', [
    'Ultimo widget della pagina, dopo tutti gli altri.',
    '',
    'Non cambia l\'aspetto: toglie il peso inutile che le tre sezioni si',
    'portavano dietro (69 backdrop-filter su componenti ripetuti, blur',
    'su glow che sono già sfumati, ~50 layer GPU sempre attivi) e mette',
    'in pausa animazioni e video quando escono dallo schermo.',
    '',
    'Se dividi le sezioni su più pagine, incollalo in fondo a ognuna.'
  ]) + perf
};

fs.mkdirSync(CONSEGNA, { recursive: true });
for(const [file, contenuto] of Object.entries(consegna)){
  fs.writeFileSync(path.join(CONSEGNA, file), contenuto, 'utf8');
}
console.log('✓ pacchetto Elementor → ' + CONSEGNA + '  (' + Object.keys(consegna).length + ' file)');
console.log('');
