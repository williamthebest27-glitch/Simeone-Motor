/* ============================================================
   Traduzioni della home (solo sito Vercel) — de, fr, en.
   L'italiano è il testo di index.html; questa tabella dice come
   diventa nelle altre lingue. Chiave = testo italiano così com'è
   nell'HTML (entità comprese), spazi compattati.

   • TESTI: nodi di testo e attributi alt/title/aria-label/
     placeholder/content/data-suffix. Una traduzione può iniziare o
     finire con uno spazio quando la frase prosegue in un tag vicino.
   • UGUALI: testi identici in tutte le lingue (marchi, sigle, orari).
   • SCRIPT: frasi dentro gli script della pagina (sostituzione esatta).

   Tedesco: forma di cortesia (Sie) e grafia svizzera (ss, non ß).
   Francese: vous. I valori dei campi (value=) restano italiani:
   arrivano al negozio.
   Se si cambia un testo italiano della home, il build elenca le
   traduzioni mancanti.
   ============================================================ */

/** @type {Record<string, {de: string, fr: string, en: string}>} */
export const TESTI = {
  // ---------- head ----------
  'Imperial Performance — Ricambi e performance per auto e moto': {
    de: 'Imperial Performance — Teile und Performance für Auto und Motorrad',
    fr: 'Imperial Performance — Pièces et performance auto et moto',
    en: 'Imperial Performance — Car and motorcycle parts and performance'
  },
  'Cerchi in lega, assetti sportivi e scarichi per auto e moto: molle, kit assetto, assetti a ghiera e impianti Remus. Scegli il prodotto e richiedi disponibilità e preventivo.': {
    de: 'Leichtmetallfelgen, Sportfahrwerke und Auspuffanlagen für Auto und Motorrad: Federn, Fahrwerkskits, Gewindefahrwerke und Remus-Anlagen. Produkt wählen und Verfügbarkeit und Angebot anfragen.',
    fr: 'Jantes en alliage, suspensions sport et échappements pour auto et moto : ressorts, kits suspension, combinés filetés et lignes Remus. Choisissez le produit et demandez disponibilité et devis.',
    en: 'Alloy wheels, sports suspension and exhausts for cars and motorcycles: springs, suspension kits, coilovers and Remus systems. Choose the product and request availability and a quote.'
  },
  'Catalogo di cerchi in lega, assetti sportivi e scarichi per auto e moto: molle ribassate, kit assetto, assetti a ghiera, impianti di scarico e accessori.': {
    de: 'Katalog mit Leichtmetallfelgen, Sportfahrwerken und Auspuffanlagen für Auto und Motorrad: Tieferlegungsfedern, Fahrwerkskits, Gewindefahrwerke, Auspuffanlagen und Zubehör.',
    fr: 'Catalogue de jantes en alliage, de suspensions sport et d’échappements pour auto et moto : ressorts courts, kits suspension, combinés filetés, lignes d’échappement et accessoires.',
    en: 'Alloy wheels, sports suspension and exhaust catalogue for cars and motorcycles: lowering springs, suspension kits, coilovers, exhaust systems and accessories.'
  },

  // ---------- testata e menu ----------
  'Imperial Performance — inizio pagina': { de: 'Imperial Performance — Seitenanfang', fr: 'Imperial Performance — haut de page', en: 'Imperial Performance — top of page' },
  'Navigazione principale': { de: 'Hauptnavigation', fr: 'Navigation principale', en: 'Main navigation' },
  'Home': { de: 'Start', fr: 'Accueil', en: 'Home' },
  'Cerca Veicoli': { de: 'Fahrzeugsuche', fr: 'Recherche véhicule', en: 'Vehicle search' },
  'Reparti': { de: 'Abteilungen', fr: 'Rayons', en: 'Departments' },
  'Catalogo': { de: 'Katalog', fr: 'Catalogue', en: 'Catalogue' },
  'Contatti': { de: 'Kontakt', fr: 'Contact', en: 'Contact' },
  'Lingua': { de: 'Sprache', fr: 'Langue', en: 'Language' },
  'Valuta dei prezzi': { de: 'Preiswährung', fr: 'Devise des prix', en: 'Price currency' },
  'Cerca nel catalogo': { de: 'Im Katalog suchen', fr: 'Rechercher dans le catalogue', en: 'Search the catalogue' },
  'Richiedi informazioni': { de: 'Informationen anfordern', fr: 'Demander des informations', en: 'Request information' },
  'Apri il menu': { de: 'Menü öffnen', fr: 'Ouvrir le menu', en: 'Open menu' },
  'Menu': { de: 'Menü', fr: 'Menu', en: 'Menu' },

  // ---------- hero ----------
  'Cerchi, Assetti &amp; Scarichi': { de: 'Felgen, Fahrwerke &amp; Auspuff', fr: 'Jantes, suspensions &amp; échappements', en: 'Wheels, Suspension &amp; Exhausts' },
  'I tuoi veicoli': { de: 'Ihre Fahrzeuge', fr: 'Vos véhicules', en: 'Your vehicles' },
  'meritano il': { de: 'verdienen das', fr: 'méritent le', en: 'deserve the' },
  'massimo.': { de: 'Beste.', fr: 'meilleur.', en: 'best.' },
  'Scopri il nostro catalogo per auto e moto: ricambi, cerchi in lega, assetti sportivi e scarichi selezionati. Qualità, affidabilità e assistenza su misura per ogni esigenza.': {
    de: 'Entdecken Sie unseren Katalog für Auto und Motorrad: ausgewählte Ersatzteile, Leichtmetallfelgen, Sportfahrwerke und Auspuffanlagen. Qualität, Zuverlässigkeit und massgeschneiderte Betreuung für jeden Bedarf.',
    fr: 'Découvrez notre catalogue auto et moto : pièces, jantes en alliage, suspensions sport et échappements sélectionnés. Qualité, fiabilité et assistance sur mesure pour chaque besoin.',
    en: 'Discover our catalogue for cars and motorcycles: selected parts, alloy wheels, sports suspension and exhausts. Quality, reliability and tailored support for every need.'
  },
  'Esplora il catalogo': { de: 'Katalog entdecken', fr: 'Explorer le catalogue', en: 'Explore the catalogue' },
  'Contattaci': { de: 'Kontaktieren Sie uns', fr: 'Contactez-nous', en: 'Contact us' },
  'Punti di forza': { de: 'Unsere Stärken', fr: 'Nos points forts', en: 'Our strengths' },
  // "Cerchi<br>&amp; Assetti" ("Cerchi" è già più sotto, nel catalogo), "Ricambi<br>Originali", "Assistenza<br>Dedicata"
  '&amp; Assetti': { de: '&amp; Fahrwerke', fr: '&amp; suspensions', en: '&amp; Suspension' },
  'Ricambi': { de: 'Original-', fr: 'Pièces', en: 'Genuine' },
  'Originali': { de: 'Ersatzteile', fr: 'd’origine', en: 'Parts' },
  'Assistenza': { de: 'Persönliche', fr: 'Assistance', en: 'Dedicated' },
  'Dedicata': { de: 'Betreuung', fr: 'dédiée', en: 'Support' },
  'Scorri': { de: 'Scrollen', fr: 'Défiler', en: 'Scroll' },
  'Scorri alla sezione successiva': { de: 'Zum nächsten Abschnitt scrollen', fr: 'Aller à la section suivante', en: 'Scroll to the next section' },

  // ---------- cerchi in vetrina ----------
  'CERCHI&nbsp;IN&nbsp;LEGA&nbsp;—&nbsp;': { de: 'LEICHTMETALLFELGEN&nbsp;—&nbsp;', fr: 'JANTES&nbsp;EN&nbsp;ALLIAGE&nbsp;—&nbsp;', en: 'ALLOY&nbsp;WHEELS&nbsp;—&nbsp;' },
  '&nbsp;—&nbsp;CERCHI&nbsp;IN&nbsp;LEGA&nbsp;—&nbsp;': { de: '&nbsp;—&nbsp;LEICHTMETALLFELGEN&nbsp;—&nbsp;', fr: '&nbsp;—&nbsp;JANTES&nbsp;EN&nbsp;ALLIAGE&nbsp;—&nbsp;', en: '&nbsp;—&nbsp;ALLOY&nbsp;WHEELS&nbsp;—&nbsp;' },
  'Catalogo — Cerchi in lega': { de: 'Katalog — Leichtmetallfelgen', fr: 'Catalogue — Jantes en alliage', en: 'Catalogue — Alloy wheels' },
  // "Ingegneria / che <grad>si vede.</grad>"
  'Ingegneria': { de: 'Technik,', fr: 'L’ingénierie', en: 'Engineering' },
  'che': { de: 'die man', fr: 'qui', en: 'you can' },
  'si vede.': { de: 'sieht.', fr: 'se voit.', en: 'see.' },
  'Una selezione dei cerchi a catalogo: apri la scheda per misure, forature e prezzi, poi chiedi il preventivo.': {
    de: 'Eine Auswahl der Felgen im Katalog: Öffnen Sie das Datenblatt für Grössen, Lochkreise und Preise und fordern Sie dann ein Angebot an.',
    fr: 'Une sélection des jantes du catalogue : ouvrez la fiche pour les tailles, entraxes et prix, puis demandez un devis.',
    en: 'A selection of the wheels in our catalogue: open the product page for sizes, bolt patterns and prices, then ask for a quote.'
  },
  'Modelli in vetrina': { de: 'Ausgewählte Modelle', fr: 'Modèles en vitrine', en: 'Featured models' },
  'Dettagli': { de: 'Details', fr: 'Détails', en: 'Details' },
  'Cerca il tuo prodotto': { de: 'Finden Sie Ihr Produkt', fr: 'Trouvez votre produit', en: 'Find your product' },
  'Cerca il tuo prodotto nel catalogo': { de: 'Finden Sie Ihr Produkt im Katalog', fr: 'Trouvez votre produit dans le catalogue', en: 'Find your product in the catalogue' },
  'Misure, forature e prezzi nel catalogo ·': { de: 'Grössen, Lochkreise und Preise im Katalog ·', fr: 'Tailles, entraxes et prix dans le catalogue ·', en: 'Sizes, bolt patterns and prices in the catalogue ·' },
  'richiedi il preventivo': { de: 'Angebot anfordern', fr: 'demandez un devis', en: 'request a quote' },
  '· montaggio incluso': { de: '· Montage inklusive', fr: '· montage inclus', en: '· fitting included' },

  // ---------- catalogo: intestazione ----------
  'Catalogo Performance — dal 2009': { de: 'Performance-Katalog — seit 2009', fr: 'Catalogue Performance — depuis 2009', en: 'Performance catalogue — since 2009' },
  // "Il tuo reparto / <grad>corse</grad>, online."
  'Il tuo reparto': { de: 'Ihre eigene', fr: 'Votre écurie', en: 'Your own' },
  'corse': { de: 'Rennabteilung', fr: 'de course', en: 'race shop' },
  ', online.': { de: ', online.', fr: ', en ligne.', en: ', online.' },
  'Cerchi in lega, assetti sportivi e scarichi per auto e moto, selezionati dai migliori marchi. Prezzi trasparenti e montaggio incluso: scegli il prodotto e inviaci una richiesta.': {
    de: 'Leichtmetallfelgen, Sportfahrwerke und Auspuffanlagen für Auto und Motorrad, von den besten Marken. Transparente Preise und Montage inklusive: Wählen Sie das Produkt und senden Sie uns eine Anfrage.',
    fr: 'Jantes en alliage, suspensions sport et échappements pour auto et moto, sélectionnés parmi les meilleures marques. Prix transparents et montage inclus : choisissez le produit et envoyez-nous une demande.',
    en: 'Alloy wheels, sports suspension and exhausts for cars and motorcycles, from the best brands. Transparent prices and fitting included: choose the product and send us a request.'
  },
  'Cerca': { de: 'Suchen', fr: 'Rechercher', en: 'Search' },
  'Cerca prodotti': { de: 'Produkte suchen', fr: 'Rechercher des produits', en: 'Search products' },
  'Suggerimenti': { de: 'Vorschläge', fr: 'Suggestions', en: 'Suggestions' },
  'Cerchi': { de: 'Felgen', fr: 'Jantes', en: 'Wheels' },
  'Marmitte': { de: 'Auspuff', fr: 'Échappements', en: 'Exhausts' },
  'Chip Tuning': { de: 'Chiptuning', fr: 'Reprogrammation', en: 'Chip Tuning' },
  'Pneumatici': { de: 'Reifen', fr: 'Pneus', en: 'Tyres' },
  'Freni': { de: 'Bremsen', fr: 'Freins', en: 'Brakes' },
  'Offerte': { de: 'Angebote', fr: 'Promos', en: 'Offers' },
  'Esplora il Catalogo': { de: 'Katalog entdecken', fr: 'Explorer le catalogue', en: 'Explore the catalogue' },
  'Scopri le Offerte': { de: 'Angebote entdecken', fr: 'Voir les promos', en: 'See the offers' },
  'Prodotti a catalogo': { de: 'Produkte im Katalog', fr: 'Produits au catalogue', en: 'Products in the catalogue' },
  'Misure e varianti': { de: 'Grössen und Varianten', fr: 'Tailles et variantes', en: 'Sizes and variants' },
  'Esperienza officina': { de: 'Werkstatterfahrung', fr: 'D’expérience en atelier', en: 'Workshop experience' },
  ' anni': { de: ' Jahre', fr: ' ans', en: ' years' },

  // ---------- reparti ----------
  'REPARTI&nbsp;—&nbsp;': { de: 'ABTEILUNGEN&nbsp;—&nbsp;', fr: 'RAYONS&nbsp;—&nbsp;', en: 'DEPARTMENTS&nbsp;—&nbsp;' },
  '&nbsp;—&nbsp;REPARTI&nbsp;—&nbsp;': { de: '&nbsp;—&nbsp;ABTEILUNGEN&nbsp;—&nbsp;', fr: '&nbsp;—&nbsp;RAYONS&nbsp;—&nbsp;', en: '&nbsp;—&nbsp;DEPARTMENTS&nbsp;—&nbsp;' },
  'Reparti — 11 categorie': { de: 'Abteilungen — 11 Kategorien', fr: 'Rayons — 11 catégories', en: 'Departments — 11 categories' },
  // "Ogni componente, / un <grad>reparto dedicato.</grad>"
  'Ogni componente,': { de: 'Jede Komponente,', fr: 'Chaque composant,', en: 'Every component,' },
  'un': { de: 'eine', fr: 'un', en: 'a' },
  'reparto dedicato.': { de: 'eigene Abteilung.', fr: 'rayon dédié.', en: 'dedicated department.' },
  'Dai cerchi agli scarichi, per auto e moto: naviga per reparto e trova solo ciò che è compatibile con il tuo veicolo.': {
    de: 'Von Felgen bis Auspuff, für Auto und Motorrad: Stöbern Sie nach Abteilung und finden Sie nur, was zu Ihrem Fahrzeug passt.',
    fr: 'Des jantes aux échappements, pour auto et moto : naviguez par rayon et trouvez uniquement ce qui est compatible avec votre véhicule.',
    en: 'From wheels to exhausts, for cars and motorcycles: browse by department and find only what fits your vehicle.'
  },
  ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return [`Reparto ${n}`, { de: `Abteilung ${n}`, fr: `Rayon ${n}`, en: `Department ${n}` }];
  })),
  'Esplora': { de: 'Entdecken', fr: 'Explorer', en: 'Explore' },
  'Cerchi in lega': { de: 'Leichtmetallfelgen', fr: 'Jantes en alliage', en: 'Alloy wheels' },
  'Cerchi in lega dal 17" al 23" nelle forature più diffuse, con montaggio e bilanciatura inclusi.': {
    de: 'Leichtmetallfelgen von 17" bis 23" in den gängigsten Lochkreisen, inklusive Montage und Auswuchten.',
    fr: 'Jantes en alliage de 17" à 23" dans les entraxes les plus courants, montage et équilibrage inclus.',
    en: 'Alloy wheels from 17" to 23" in the most common bolt patterns, with fitting and balancing included.'
  },
  'Marmitte Sportive': { de: 'Sportauspuffanlagen', fr: 'Échappements sport', en: 'Sports exhausts' },
  'Cat-back, downpipe e valvolari per auto, slip-on e impianti completi per moto. Sound e prestazioni, con mappatura dedicata.': {
    de: 'Cat-Back, Downpipes und Klappenauspuffanlagen fürs Auto, Slip-ons und Komplettanlagen fürs Motorrad. Sound und Leistung, mit passender Abstimmung.',
    fr: 'Cat-back, downpipes et échappements à valves pour l’auto, slip-on et lignes complètes pour la moto. Sonorité et performances, avec cartographie dédiée.',
    en: 'Cat-back, downpipes and valved systems for cars, slip-ons and full systems for motorcycles. Sound and performance, with a dedicated map.'
  },
  'Rimappature Stage 1 e 2 al banco, +30% di coppia in sicurezza.': {
    de: 'Softwareoptimierung Stage 1 und 2 auf dem Prüfstand, sicher bis +30 % Drehmoment.',
    fr: 'Reprogrammations Stage 1 et 2 au banc, +30 % de couple en toute sécurité.',
    en: 'Stage 1 and 2 remaps on the dyno, up to +30% torque, safely.'
  },
  'Estate, inverno e 4 stagioni dai top brand.': {
    de: 'Sommer-, Winter- und Ganzjahresreifen der Top-Marken.',
    fr: 'Été, hiver et 4 saisons des plus grandes marques.',
    en: 'Summer, winter and all-season tyres from the top brands.'
  },
  'Ricambi Auto': { de: 'Autoersatzteile', fr: 'Pièces auto', en: 'Car parts' },
  'Mega catalogo OEM e aftermarket: filtri, cinghie, sensori, frizioni e molto altro.': {
    de: 'Riesiger OEM- und Aftermarket-Katalog: Filter, Riemen, Sensoren, Kupplungen und vieles mehr.',
    fr: 'Méga catalogue OEM et aftermarket : filtres, courroies, capteurs, embrayages et bien plus.',
    en: 'Huge OEM and aftermarket catalogue: filters, belts, sensors, clutches and much more.'
  },
  'Assetti Sportivi': { de: 'Sportfahrwerke', fr: 'Suspensions sport', en: 'Sports suspension' },
  'Molle, ammortizzatori e coilover regolabili.': {
    de: 'Federn, Stossdämpfer und einstellbare Gewindefahrwerke.',
    fr: 'Ressorts, amortisseurs et combinés filetés réglables.',
    en: 'Springs, shock absorbers and adjustable coilovers.'
  },
  'Kit maggiorati, dischi forati e pastiglie racing.': {
    de: 'Big-Brake-Kits, gelochte Scheiben und Racing-Beläge.',
    fr: 'Kits gros freins, disques percés et plaquettes racing.',
    en: 'Big brake kits, drilled discs and racing pads.'
  },
  'Carrozzeria': { de: 'Karosserie', fr: 'Carrosserie', en: 'Bodywork' },
  'Body kit, splitter, spoiler e minigonne in carbonio.': {
    de: 'Bodykits, Splitter, Spoiler und Seitenschweller aus Carbon.',
    fr: 'Kits carrosserie, splitters, becquets et bas de caisse en carbone.',
    en: 'Body kits, splitters, spoilers and carbon side skirts.'
  },
  'Interni': { de: 'Innenraum', fr: 'Intérieur', en: 'Interior' },
  'Sedili racing, volanti, pedaliere e cover in Alcantara.': {
    de: 'Rennsitze, Lenkräder, Pedalerien und Alcantara-Bezüge.',
    fr: 'Sièges baquets, volants, pédaliers et habillages en Alcantara.',
    en: 'Racing seats, steering wheels, pedal sets and Alcantara covers.'
  },
  'Illuminazione': { de: 'Beleuchtung', fr: 'Éclairage', en: 'Lighting' },
  'Fari full-LED, kit matrix e DRL dinamici.': {
    de: 'Voll-LED-Scheinwerfer, Matrix-Kits und dynamisches Tagfahrlicht.',
    fr: 'Phares full LED, kits matrix et feux de jour dynamiques.',
    en: 'Full-LED headlights, matrix kits and dynamic DRLs.'
  },
  'Accessori Performance': { de: 'Performance-Zubehör', fr: 'Accessoires performance', en: 'Performance accessories' },
  'Prese aria, intercooler, catch tank e gadget racing.': {
    de: 'Lufteinlässe, Ladeluftkühler, Catch Tanks und Racing-Gadgets.',
    fr: 'Prises d’air, intercoolers, catch tanks et accessoires racing.',
    en: 'Air intakes, intercoolers, catch tanks and racing gadgets.'
  },

  // ---------- catalogo: vetrina ----------
  'Catalogo — in evidenza': { de: 'Katalog — Highlights', fr: 'Catalogue — à la une', en: 'Catalogue — featured' },
  // "Selezione / <grad>premium.</grad>"
  'Selezione': { de: 'Premium-', fr: 'Sélection', en: 'Premium' },
  'premium.': { de: 'Auswahl.', fr: 'premium.', en: 'selection.' },
  'Auto o moto: filtra per reparto, marca e misura. Scegli il prodotto e invia una richiesta: ti rispondiamo con disponibilità e preventivo, senza pagamenti online.': {
    de: 'Auto oder Motorrad: Filtern Sie nach Abteilung, Marke und Grösse. Wählen Sie das Produkt und senden Sie eine Anfrage: Wir antworten mit Verfügbarkeit und Angebot, ohne Online-Zahlung.',
    fr: 'Auto ou moto : filtrez par rayon, marque et taille. Choisissez le produit et envoyez une demande : nous vous répondons avec la disponibilité et un devis, sans paiement en ligne.',
    en: 'Car or motorcycle: filter by department, brand and size. Choose the product and send a request: we reply with availability and a quote, with no online payment.'
  },
  'Filtri': { de: 'Filter', fr: 'Filtres', en: 'Filters' },
  'Filtri catalogo': { de: 'Katalogfilter', fr: 'Filtres du catalogue', en: 'Catalogue filters' },
  'Azzera': { de: 'Zurücksetzen', fr: 'Réinitialiser', en: 'Reset' },
  'prodotti trovati': { de: 'Produkte gefunden', fr: 'produits trouvés', en: 'products found' },
  'Ordina': { de: 'Sortieren', fr: 'Trier', en: 'Sort' },
  'Rilevanza': { de: 'Relevanz', fr: 'Pertinence', en: 'Relevance' },
  'Prezzo crescente': { de: 'Preis aufsteigend', fr: 'Prix croissant', en: 'Price: low to high' },
  'Prezzo decrescente': { de: 'Preis absteigend', fr: 'Prix décroissant', en: 'Price: high to low' },
  'Nome A–Z': { de: 'Name A–Z', fr: 'Nom A–Z', en: 'Name A–Z' },
  'Nessun prodotto corrisponde ai filtri selezionati.': {
    de: 'Kein Produkt entspricht den gewählten Filtern.',
    fr: 'Aucun produit ne correspond aux filtres sélectionnés.',
    en: 'No product matches the selected filters.'
  },
  'Chiudi': { de: 'Schliessen', fr: 'Fermer', en: 'Close' },
  'Misura': { de: 'Grösse', fr: 'Taille', en: 'Size' },
  'Quantità': { de: 'Menge', fr: 'Quantité', en: 'Quantity' },
  'Aggiungi alla richiesta': { de: 'Zur Anfrage hinzufügen', fr: 'Ajouter à la demande', en: 'Add to request' },
  'Scheda completa': { de: 'Vollständiges Datenblatt', fr: 'Fiche complète', en: 'Full details' },
  'Nessun pagamento online: ricevi disponibilità e preventivo.': {
    de: 'Keine Online-Zahlung: Sie erhalten Verfügbarkeit und Angebot.',
    fr: 'Aucun paiement en ligne : vous recevez la disponibilité et un devis.',
    en: 'No online payment: you receive availability and a quote.'
  },

  // ---------- contatti ----------
  // "Dicci cosa cerchi,<br>ti rispondiamo <em>in giornata.</em>"
  'Dicci cosa cerchi,': { de: 'Sagen Sie uns, was Sie suchen,', fr: 'Dites-nous ce que vous cherchez,', en: 'Tell us what you need,' },
  'ti rispondiamo': { de: 'wir antworten', fr: 'nous répondons', en: 'we reply' },
  'in giornata.': { de: 'noch am selben Tag.', fr: 'dans la journée.', en: 'the same day.' },
  'Non trovi un codice, ti serve la misura giusta o vuoi un preventivo con montaggio incluso? Scrivici modello e anno della tua auto o moto: ti diciamo cosa monta, quanto costa e in quanto tempo arriva.': {
    de: 'Sie finden eine Artikelnummer nicht, brauchen die richtige Grösse oder möchten ein Angebot inklusive Montage? Schreiben Sie uns Modell und Baujahr Ihres Autos oder Motorrads: Wir sagen Ihnen, was passt, was es kostet und wie schnell es da ist.',
    fr: 'Vous ne trouvez pas une référence, il vous faut la bonne taille ou vous voulez un devis montage compris&nbsp;? Indiquez-nous le modèle et l&rsquo;année de votre voiture ou de votre moto&nbsp;: nous vous disons ce qui se monte, combien cela coûte et en combien de temps cela arrive.',
    en: 'Can&rsquo;t find a part number, need the right size or want a quote with fitting included? Tell us the model and year of your car or motorcycle: we&rsquo;ll tell you what fits, what it costs and how soon it arrives.'
  },
  'Sede': { de: 'Standort', fr: 'Adresse', en: 'Location' },
  '88069 Stalett&igrave; (CZ) &mdash; Italia': { de: '88069 Stalett&igrave; (CZ) &mdash; Italien', fr: '88069 Stalett&igrave; (CZ) &mdash; Italie', en: '88069 Stalett&igrave; (CZ) &mdash; Italy' },
  'Telefono': { de: 'Telefon', fr: 'Téléphone', en: 'Phone' },
  'Email': { de: 'E-Mail', fr: 'E-mail', en: 'Email' },
  'Preventivi e disponibilit&agrave; ricambi': { de: 'Angebote und Teileverfügbarkeit', fr: 'Devis et disponibilité des pièces', en: 'Quotes and parts availability' },
  'Scrivici': { de: 'Schreiben Sie uns', fr: 'Écrivez-nous', en: 'Email us' },
  'Indicazioni': { de: 'Route', fr: 'Itinéraire', en: 'Directions' },
  'Richiedi un preventivo': { de: 'Angebot anfordern', fr: 'Demander un devis', en: 'Request a quote' },
  'Risposta entro 24 h': { de: 'Antwort innerhalb von 24 h', fr: 'Réponse sous 24 h', en: 'Reply within 24 h' },
  'Nome e cognome': { de: 'Vor- und Nachname', fr: 'Nom et prénom', en: 'Full name' },
  'Mario Rossi': { de: 'Max Muster', fr: 'Jean Dupont', en: 'John Smith' },
  'mario@esempio.ch': { de: 'max@beispiel.ch', fr: 'jean@exemple.ch', en: 'john@example.com' },
  'Veicolo': { de: 'Fahrzeug', fr: 'Véhicule', en: 'Vehicle' },
  'Es. Golf 7 GTI 2017 o S 1000 RR': { de: 'z. B. Golf 7 GTI 2017 oder S 1000 RR', fr: 'Ex. Golf 7 GTI 2017 ou S 1000 RR', en: 'E.g. Golf 7 GTI 2017 or S 1000 RR' },
  'Di cosa hai bisogno': { de: 'Was benötigen Sie', fr: 'De quoi avez-vous besoin', en: 'What do you need' },
  'Marmitte sportive': { de: 'Sportauspuffanlagen', fr: 'Échappements sport', en: 'Sports exhausts' },
  'Chip tuning': { de: 'Chiptuning', fr: 'Reprogrammation moteur', en: 'Chip tuning' },
  'Impianto frenante': { de: 'Bremsanlage', fr: 'Système de freinage', en: 'Braking system' },
  'Assetto e sospensioni': { de: 'Fahrwerk und Federung', fr: 'Châssis et suspensions', en: 'Suspension and chassis' },
  'Altro': { de: 'Anderes', fr: 'Autre', en: 'Other' },
  'Messaggio': { de: 'Nachricht', fr: 'Message', en: 'Message' },
  'Modello, anno, misura se la conosci — e cosa ti serve.': {
    de: 'Modell, Baujahr, Grösse falls bekannt — und was Sie benötigen.',
    fr: 'Modèle, année, taille si vous la connaissez — et ce dont vous avez besoin.',
    en: 'Model, year, size if you know it — and what you need.'
  },
  'Non compilare questo campo': { de: 'Dieses Feld nicht ausfüllen', fr: 'Ne pas remplir ce champ', en: 'Do not fill in this field' },
  // "Ho letto l’<b>informativa privacy</b> e acconsento …"
  'Ho letto l&rsquo;': { de: 'Ich habe die ', fr: 'J’ai lu la ', en: 'I have read the ' },
  'informativa privacy': { de: 'Datenschutzerklärung', fr: 'politique de confidentialité', en: 'privacy policy' },
  'e acconsento al trattamento dei dati per essere ricontattato.': {
    de: 'gelesen und stimme der Verarbeitung meiner Daten zur Kontaktaufnahme zu.',
    fr: 'et j’accepte le traitement de mes données pour être recontacté(e).',
    en: 'and consent to the processing of my data so that I can be contacted.'
  },
  'Invia la richiesta': { de: 'Anfrage senden', fr: 'Envoyer la demande', en: 'Send request' },

  // ---------- piè di pagina ----------
  'P.IVA IT03980450799': { de: 'USt-IdNr. IT03980450799', fr: 'TVA IT03980450799', en: 'VAT IT03980450799' },
  'Stalett&igrave; (CZ) &middot; Italia': { de: 'Stalett&igrave; (CZ) &middot; Italien', fr: 'Stalett&igrave; (CZ) &middot; Italie', en: 'Stalett&igrave; (CZ) &middot; Italy' },
  'Informazioni legali': { de: 'Rechtliches', fr: 'Informations légales', en: 'Legal information' },
  'Chi siamo': { de: 'Über uns', fr: 'Qui sommes-nous', en: 'About us' },
  'Note legali': { de: 'Impressum', fr: 'Mentions légales', en: 'Legal notice' },
  'Sito realizzato da': { de: 'Website erstellt von', fr: 'Site réalisé par', en: 'Website by' },
  'Privacy': { de: 'Datenschutz', fr: 'Confidentialité', en: 'Privacy' },
  'Termini': { de: 'AGB', fr: 'Conditions', en: 'Terms' },
  'Cookie': { de: 'Cookies', fr: 'Cookies', en: 'Cookies' }
};

/** Testi identici in tutte le lingue: non sono traduzioni mancanti. */
export const UGUALI = new Set([
  'Imperial', 'Performance', 'PERFORMANCE', 'Imperial Performance', 'IP',
  'IT', 'DE', 'FR', 'EN', 'CHF', 'EUR', 'Italiano', 'Deutsch', 'Français', 'English',
  'MTS Technik', 'Keskin', 'MAM', 'Wheelforce', 'WP Wheels', 'Aversus', 'RC Design', 'Brock', 'Mille Miglia',
  'info@imperial-performance.com', 'Via Cannata 53', '&copy;', 'LyamFlow', 'WhatsApp',
  'website', 'width=device-width, initial-scale=1'
]);

/** Frasi dentro gli script (sostituzione esatta, ognuna deve esistere). */
export const SCRIPT = [
  { it: '"Chiudi il menu"', de: '"Menü schliessen"', fr: '"Fermer le menu"', en: '"Close menu"' },
  { it: '"Apri il menu"', de: '"Menü öffnen"', fr: '"Ouvrir le menu"', en: '"Open menu"' },
  // cerchi in vetrina: testo che si scrive da solo e descrizione del disegno
  { it: `'Cerchi 20" nero lucido…'`, de: `'Felgen 20" schwarz glänzend…'`, fr: `'Jantes 20" noir brillant…'`, en: `'20" gloss black wheels…'` },
  { it: `'Cerchi 5×112 — 19"…'`, de: `'Felgen 5×112 — 19"…'`, fr: `'Jantes 5×112 — 19"…'`, en: `'Wheels 5×112 — 19"…'` },
  { it: `'Cerchi bronzo 21"…'`, de: `'Felgen Bronze 21"…'`, fr: `'Jantes bronze 21"…'`, en: `'Bronze 21" wheels…'` },
  { it: 'aria-label="Cerchio in lega ', de: 'aria-label="Leichtmetallfelge ', fr: 'aria-label="Jante en alliage ', en: 'aria-label="Alloy wheel ' },
  // modulo contatti: messaggi a chi scrive (l'email al negozio resta in italiano)
  { it: '"Richiesta inviata."', de: '"Anfrage gesendet."', fr: '"Demande envoyée."', en: '"Request sent."' },
  {
    it: '"Controlla i campi obbligatori: nome, email, messaggio e consenso privacy."',
    de: '"Bitte prüfen Sie die Pflichtfelder: Name, E-Mail, Nachricht und Datenschutz-Einwilligung."',
    fr: '"Vérifiez les champs obligatoires : nom, e-mail, message et consentement à la confidentialité."',
    en: '"Please check the required fields: name, email, message and privacy consent."'
  },
  {
    it: '"Si sta aprendo il tuo programma di posta con la richiesta gi&agrave; compilata: "',
    de: '"Ihr E-Mail-Programm öffnet sich mit der bereits ausgefüllten Anfrage: "',
    fr: '"Votre messagerie s’ouvre avec la demande déjà remplie : "',
    en: '"Your email program is opening with the request already filled in: "'
  },
  {
    it: '"controlla e premi invia.<br>Non si apre nulla? Scrivi direttamente a <b>"',
    de: '"prüfen Sie sie und klicken Sie auf Senden.<br>Es öffnet sich nichts? Schreiben Sie direkt an <b>"',
    fr: '"vérifiez-la et cliquez sur envoyer.<br>Rien ne s’ouvre ? Écrivez directement à <b>"',
    en: '"check it and press send.<br>Nothing opens? Write directly to <b>"'
  }
];
