// @ts-check
/* ============================================================
   Lingue del sito: italiano, tedesco, francese, inglese.
   I testi dei prodotti vivono nel database (colonne italiane +
   "translations"); qui ci sono solo i testi fissi delle pagine
   generate dal server e delle email ai clienti.
   ============================================================ */

/** @typedef {'it' | 'de' | 'fr' | 'en'} Lang */

/** @type {Lang[]} */
export const LANGS = ['it', 'de', 'fr', 'en'];

/** Segmento dell'indirizzo delle pagine prodotto, per lingua. */
export const PRODUCT_SEG = { it: 'prodotti', de: 'produkte', fr: 'produits', en: 'products' };

/** Formati numerici/data per lingua (mercato svizzero). */
export const LOCALE = { it: 'it-CH', de: 'de-CH', fr: 'fr-CH', en: 'en-GB' };

export const LANG_NAME = { it: 'Italiano', de: 'Deutsch', fr: 'Français', en: 'English' };

/** @param {unknown} x @returns {Lang} */
export function normLang(x) {
  const l = String(x || '').toLowerCase().slice(0, 2);
  return /** @type {Lang} */ (LANGS.includes(/** @type {Lang} */ (l)) ? l : 'it');
}

/** @param {string} lang @param {string} slug */
export const productPath = (lang, slug) => `/${normLang(lang)}/${PRODUCT_SEG[normLang(lang)]}/${slug}`;

/** @param {string} lang */
export const homePath = lang => `/${normLang(lang)}`;

/**
 * Lingua preferita dall'intestazione Accept-Language (rispettando i q=).
 * @param {string | null} header @returns {Lang | null}
 */
export function langFromAcceptLanguage(header) {
  if (!header) return null;
  const list = header.split(',').map((part, i) => {
    const [tag, ...params] = part.trim().split(';');
    const q = params.map(p => p.trim()).find(p => p.startsWith('q='));
    return { l: tag.trim().toLowerCase().slice(0, 2), q: q ? Number(q.slice(2)) || 0 : 1, i };
  }).filter(x => x.l && x.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  const hit = list.find(x => LANGS.includes(/** @type {Lang} */ (x.l)));
  return hit ? /** @type {Lang} */ (hit.l) : null;
}

/** @param {Request} req @param {string} name */
export function cookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return ''; }
    }
  }
  return '';
}

/* ---------- testi fissi ---------- */
const T = {
  it: {
    'avail.in_stock': 'Disponibile', 'avail.on_order': 'Su ordinazione', 'avail.unavailable': 'Non disponibile',
    'badge.new': 'Novità', 'badge.sale': 'In offerta', 'badge.clearance': 'Liquidazione',
    from: 'da', priceOnRequest: 'Prezzo su richiesta', pcs: 'pz',
    brand: 'Marca', code: 'Codice', price: 'Prezzo', availability: 'Disponibilità', action: 'Azione', choose: 'Scegli',
    sizesTitle: 'Misure disponibili', versionsTitle: 'Versioni disponibili', size: 'Misura', version: 'Versione',
    dontKnow: 'Non so, consigliatemi voi', unavailableSuffix: '(non disponibile)', qty: 'Quantità',
    requestBuy: 'Richiedi acquisto', addToRequest: 'Aggiungi alla richiesta',
    noPayment: 'Nessun pagamento online: ricevi disponibilità e preventivo via email o telefono.',
    description: 'Descrizione', home: 'Home', catalog: 'Catalogo', contacts: 'Contatti',
    skip: 'Vai al contenuto', nav: 'Navigazione', breadcrumb: 'Percorso', request: 'Richiesta', openRequest: 'Apri la tua richiesta',
    image: 'Immagine', noPhoto: 'Foto non disponibile',
    footerNote: 'Catalogo consultabile: nessun acquisto online. Invia una richiesta e ti rispondiamo con disponibilità e preventivo.',
    credit: 'Sito realizzato da',
    notFoundTitle: 'Prodotto non trovato', notFoundDesc: 'Il prodotto cercato non è disponibile.',
    notFoundH1: 'Prodotto non disponibile', notFoundText: "Il prodotto potrebbe essere stato rimosso dal catalogo o l'indirizzo non è corretto.",
    backToCatalog: 'Torna al catalogo', error404: 'Errore 404',
    seoFallback: '{name} — {category}. Richiedi disponibilità e preventivo a Imperial Performance.',
    currencyNote: 'Prezzi in {cur}, IVA inclusa', currency: 'Valuta', language: 'Lingua',
    fitTitle: 'Veicoli compatibili', fitSearch: 'Cerca il tuo veicolo (marca, modello, motore, codice)…',
    fitVehicles: '{n} versioni di veicolo', fitNoMatch: 'Nessun veicolo corrisponde alla ricerca.',
    fitEngine: 'Motore', fitYears: 'Anni', fitPower: 'Potenza', fitBody: 'Carrozzeria', fitType: 'Tipo',
    fitLowering: 'Ribassamento ant. / post.', fitAxle: 'Carico asse ant. / post.', fitNotes: 'Note', fitOnly: 'solo: {v}',
    fitEngineCodes: 'Codici motore', fitLegend: 'Note di montaggio specifiche', fitCheck: 'Verifica sempre il tuo veicolo nella lista prima di inviare la richiesta.',
    hp: 'CV', kw: 'kW'
  },
  de: {
    'avail.in_stock': 'Verfügbar', 'avail.on_order': 'Auf Bestellung', 'avail.unavailable': 'Nicht verfügbar',
    'badge.new': 'Neu', 'badge.sale': 'Im Angebot', 'badge.clearance': 'Abverkauf',
    from: 'ab', priceOnRequest: 'Preis auf Anfrage', pcs: 'Stk.',
    brand: 'Marke', code: 'Artikelnummer', price: 'Preis', availability: 'Verfügbarkeit', action: 'Aktion', choose: 'Wählen',
    sizesTitle: 'Verfügbare Grössen', versionsTitle: 'Verfügbare Ausführungen', size: 'Grösse', version: 'Ausführung',
    dontKnow: 'Weiss nicht, bitte beraten Sie mich', unavailableSuffix: '(nicht verfügbar)', qty: 'Menge',
    requestBuy: 'Kaufanfrage senden', addToRequest: 'Zur Anfrage hinzufügen',
    noPayment: 'Keine Online-Zahlung: Sie erhalten Verfügbarkeit und Angebot per E-Mail oder Telefon.',
    description: 'Beschreibung', home: 'Startseite', catalog: 'Katalog', contacts: 'Kontakt',
    skip: 'Zum Inhalt springen', nav: 'Navigation', breadcrumb: 'Pfad', request: 'Anfrage', openRequest: 'Ihre Anfrage öffnen',
    image: 'Bild', noPhoto: 'Foto nicht verfügbar',
    footerNote: 'Online-Katalog: kein Online-Kauf. Senden Sie eine Anfrage und wir antworten mit Verfügbarkeit und Angebot.',
    credit: 'Website erstellt von',
    notFoundTitle: 'Produkt nicht gefunden', notFoundDesc: 'Das gesuchte Produkt ist nicht verfügbar.',
    notFoundH1: 'Produkt nicht verfügbar', notFoundText: 'Das Produkt wurde möglicherweise aus dem Katalog entfernt oder die Adresse ist falsch.',
    backToCatalog: 'Zurück zum Katalog', error404: 'Fehler 404',
    seoFallback: '{name} — {category}. Verfügbarkeit und Angebot bei Imperial Performance anfragen.',
    currencyNote: 'Preise in {cur}, inkl. MWST', currency: 'Währung', language: 'Sprache',
    fitTitle: 'Passende Fahrzeuge', fitSearch: 'Fahrzeug suchen (Marke, Modell, Motor, Code)…',
    fitVehicles: '{n} Fahrzeugversionen', fitNoMatch: 'Kein Fahrzeug entspricht der Suche.',
    fitEngine: 'Motor', fitYears: 'Baujahre', fitPower: 'Leistung', fitBody: 'Karosserie', fitType: 'Typ',
    fitLowering: 'Tieferlegung VA / HA', fitAxle: 'Achslast VA / HA', fitNotes: 'Hinweise', fitOnly: 'nur: {v}',
    fitEngineCodes: 'Motorcodes', fitLegend: 'Fahrzeugspezifische Montagehinweise', fitCheck: 'Prüfen Sie Ihr Fahrzeug immer in der Liste, bevor Sie die Anfrage senden.',
    hp: 'PS', kw: 'kW'
  },
  fr: {
    'avail.in_stock': 'Disponible', 'avail.on_order': 'Sur commande', 'avail.unavailable': 'Non disponible',
    'badge.new': 'Nouveauté', 'badge.sale': 'En promotion', 'badge.clearance': 'Liquidation',
    from: 'dès', priceOnRequest: 'Prix sur demande', pcs: 'pcs',
    brand: 'Marque', code: 'Référence', price: 'Prix', availability: 'Disponibilité', action: 'Action', choose: 'Choisir',
    sizesTitle: 'Tailles disponibles', versionsTitle: 'Versions disponibles', size: 'Taille', version: 'Version',
    dontKnow: 'Je ne sais pas, conseillez-moi', unavailableSuffix: '(non disponible)', qty: 'Quantité',
    requestBuy: "Demande d'achat", addToRequest: 'Ajouter à la demande',
    noPayment: 'Aucun paiement en ligne : vous recevez disponibilité et devis par e-mail ou téléphone.',
    description: 'Description', home: 'Accueil', catalog: 'Catalogue', contacts: 'Contact',
    skip: 'Aller au contenu', nav: 'Navigation', breadcrumb: "Fil d'Ariane", request: 'Demande', openRequest: 'Ouvrir votre demande',
    image: 'Image', noPhoto: 'Photo non disponible',
    footerNote: 'Catalogue consultable : aucun achat en ligne. Envoyez une demande et nous vous répondons avec disponibilité et devis.',
    credit: 'Site réalisé par',
    notFoundTitle: 'Produit introuvable', notFoundDesc: "Le produit recherché n'est pas disponible.",
    notFoundH1: 'Produit non disponible', notFoundText: "Le produit a peut-être été retiré du catalogue ou l'adresse n'est pas correcte.",
    backToCatalog: 'Retour au catalogue', error404: 'Erreur 404',
    seoFallback: '{name} — {category}. Demandez disponibilité et devis à Imperial Performance.',
    currencyNote: 'Prix en {cur}, TVA incluse', currency: 'Devise', language: 'Langue',
    fitTitle: 'Véhicules compatibles', fitSearch: 'Cherchez votre véhicule (marque, modèle, moteur, code)…',
    fitVehicles: '{n} versions de véhicule', fitNoMatch: 'Aucun véhicule ne correspond à la recherche.',
    fitEngine: 'Moteur', fitYears: 'Années', fitPower: 'Puissance', fitBody: 'Carrosserie', fitType: 'Type',
    fitLowering: 'Rabaissement AV / AR', fitAxle: 'Charge essieu AV / AR', fitNotes: 'Notes', fitOnly: 'seulement : {v}',
    fitEngineCodes: 'Codes moteur', fitLegend: 'Notes de montage spécifiques', fitCheck: 'Vérifiez toujours votre véhicule dans la liste avant d’envoyer la demande.',
    hp: 'ch', kw: 'kW'
  },
  en: {
    'avail.in_stock': 'In stock', 'avail.on_order': 'On order', 'avail.unavailable': 'Unavailable',
    'badge.new': 'New', 'badge.sale': 'On sale', 'badge.clearance': 'Clearance',
    from: 'from', priceOnRequest: 'Price on request', pcs: 'pcs',
    brand: 'Brand', code: 'Part number', price: 'Price', availability: 'Availability', action: 'Action', choose: 'Choose',
    sizesTitle: 'Available sizes', versionsTitle: 'Available versions', size: 'Size', version: 'Version',
    dontKnow: "I'm not sure, please advise me", unavailableSuffix: '(unavailable)', qty: 'Quantity',
    requestBuy: 'Request to buy', addToRequest: 'Add to request',
    noPayment: 'No online payment: you receive availability and a quote by email or phone.',
    description: 'Description', home: 'Home', catalog: 'Catalogue', contacts: 'Contact',
    skip: 'Skip to content', nav: 'Navigation', breadcrumb: 'Breadcrumb', request: 'Request', openRequest: 'Open your request',
    image: 'Image', noPhoto: 'Photo not available',
    footerNote: 'Browsable catalogue: no online purchase. Send a request and we will reply with availability and a quote.',
    credit: 'Website by',
    notFoundTitle: 'Product not found', notFoundDesc: 'The product you are looking for is not available.',
    notFoundH1: 'Product not available', notFoundText: 'The product may have been removed from the catalogue or the address is incorrect.',
    backToCatalog: 'Back to the catalogue', error404: 'Error 404',
    seoFallback: '{name} — {category}. Ask Imperial Performance for availability and a quote.',
    currencyNote: 'Prices in {cur}, incl. VAT', currency: 'Currency', language: 'Language',
    fitTitle: 'Compatible vehicles', fitSearch: 'Find your vehicle (make, model, engine, code)…',
    fitVehicles: '{n} vehicle versions', fitNoMatch: 'No vehicle matches your search.',
    fitEngine: 'Engine', fitYears: 'Years', fitPower: 'Power', fitBody: 'Body', fitType: 'Type',
    fitLowering: 'Lowering front / rear', fitAxle: 'Axle load front / rear', fitNotes: 'Notes', fitOnly: 'only: {v}',
    fitEngineCodes: 'Engine codes', fitLegend: 'Vehicle-specific fitting notes', fitCheck: 'Always check your vehicle in the list before sending the request.',
    hp: 'hp', kw: 'kW'
  }
};

/** Etichette per carrozzeria, trazione e alimentazione dei veicoli. */
const VEHICLE = {
  body: {
    hatchback: { it: 'Berlina 2 volumi', de: 'Schrägheck', fr: 'Bicorps', en: 'Hatchback' },
    sedan: { it: 'Berlina', de: 'Stufenheck', fr: 'Berline', en: 'Saloon' },
    wagon: { it: 'Station wagon', de: 'Kombi', fr: 'Break', en: 'Estate' },
    coupe: { it: 'Coupé', de: 'Coupé', fr: 'Coupé', en: 'Coupé' },
    convertible: { it: 'Cabriolet', de: 'Cabriolet', fr: 'Cabriolet', en: 'Convertible' },
    mpv: { it: 'Monovolume', de: 'Van', fr: 'Monospace', en: 'MPV' },
    suv: { it: 'SUV', de: 'SUV', fr: 'SUV', en: 'SUV' },
    bus: { it: 'Minibus', de: 'Bus', fr: 'Minibus', en: 'Minibus' },
    van: { it: 'Furgone', de: 'Kastenwagen', fr: 'Fourgon', en: 'Panel van' },
    van_mpv: { it: 'Furgone / monovolume', de: 'Kastenwagen / Van', fr: 'Fourgon / monospace', en: 'Van / MPV' },
    chassis: { it: 'Telaio cabinato', de: 'Fahrgestell', fr: 'Châssis cabine', en: 'Chassis cab' },
    offroad: { it: 'Fuoristrada', de: 'Geländewagen', fr: 'Tout-terrain', en: 'Off-roader' },
    offroad_open: { it: 'Fuoristrada aperto', de: 'Geländewagen offen', fr: 'Tout-terrain découvrable', en: 'Open off-roader' },
    van_wagon: { it: 'Furgone / station wagon', de: 'Kastenwagen / Kombi', fr: 'Fourgon / break', en: 'Van / estate' },
    targa: { it: 'Targa', de: 'Targa', fr: 'Targa', en: 'Targa' },
    pickup: { it: 'Pick-up', de: 'Pick-up', fr: 'Pick-up', en: 'Pick-up' },
    // moto e scooter (listino Remus moto di Aerotechnik)
    motorcycle: { it: 'Moto', de: 'Motorrad', fr: 'Moto', en: 'Motorcycle' },
    scooter: { it: 'Scooter', de: 'Roller', fr: 'Scooter', en: 'Scooter' }
  },
  drive: {
    fwd: { it: 'Trazione anteriore', de: 'Frontantrieb', fr: 'Traction avant', en: 'Front-wheel drive' },
    rwd: { it: 'Trazione posteriore', de: 'Heckantrieb', fr: 'Propulsion', en: 'Rear-wheel drive' },
    awd: { it: 'Trazione integrale', de: 'Allradantrieb', fr: 'Transmission intégrale', en: 'All-wheel drive' }
  },
  fuel: {
    petrol: { it: 'Benzina', de: 'Benzin', fr: 'Essence', en: 'Petrol' },
    diesel: { it: 'Diesel', de: 'Diesel', fr: 'Diesel', en: 'Diesel' },
    hybrid_petrol: { it: 'Ibrida benzina', de: 'Hybrid (Benzin)', fr: 'Hybride essence', en: 'Petrol hybrid' },
    hybrid_diesel: { it: 'Ibrida diesel', de: 'Hybrid (Diesel)', fr: 'Hybride diesel', en: 'Diesel hybrid' },
    electric: { it: 'Elettrica', de: 'Elektro', fr: 'Électrique', en: 'Electric' },
    petrol_ethanol: { it: 'Benzina / etanolo', de: 'Benzin / Ethanol', fr: 'Essence / éthanol', en: 'Petrol / ethanol' },
    petrol_lpg: { it: 'Benzina / GPL', de: 'Benzin / Autogas', fr: 'Essence / GPL', en: 'Petrol / LPG' },
    petrol_cng: { it: 'Benzina / metano', de: 'Benzin / Erdgas', fr: 'Essence / GNV', en: 'Petrol / CNG' },
    cng: { it: 'Metano', de: 'Erdgas', fr: 'GNV', en: 'CNG' }
  }
};

/**
 * Testo fisso nella lingua richiesta, con segnaposto {nome}.
 * @param {string} lang @param {string} key @param {Record<string, string | number>} [vars]
 */
export function t(lang, key, vars) {
  const l = normLang(lang);
  let s = T[l][key] ?? T.it[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return s;
}

/** @param {'body' | 'drive' | 'fuel'} kind @param {string} key @param {string} lang */
export function vehicleLabel(kind, key, lang) {
  if (!key) return '';
  return VEHICLE[kind][key]?.[normLang(lang)] || key;
}

/** Valore tradotto di un oggetto { it, de, fr, en } o di translations[lang][campo]. */
export function tr(row, field, lang) {
  const l = normLang(lang);
  if (l === 'it') return row?.[field] ?? '';
  const v = row?.translations?.[l]?.[field];
  return v != null && v !== '' ? v : (row?.[field] ?? '');
}

/* ---------- email al cliente ---------- */
const MAIL = {
  it: {
    subject: 'Abbiamo ricevuto la tua richiesta {n}', title: 'Richiesta {n} ricevuta', hello: 'Ciao {name},',
    body: 'abbiamo ricevuto la tua richiesta. Ti risponderemo al più presto con disponibilità e preventivo: non è stato effettuato alcun ordine né pagamento.',
    textBody: 'abbiamo ricevuto la tua richiesta {n}. Ti risponderemo al più presto con disponibilità e preventivo.',
    summary: 'Riepilogo', priceNote: 'Prezzi indicativi in {cur}, IVA inclusa: il preventivo definitivo arriverà con la nostra risposta.'
  },
  de: {
    subject: 'Wir haben Ihre Anfrage {n} erhalten', title: 'Anfrage {n} erhalten', hello: 'Guten Tag {name},',
    body: 'wir haben Ihre Anfrage erhalten. Wir melden uns so bald wie möglich mit Verfügbarkeit und Angebot: Es wurde weder eine Bestellung noch eine Zahlung ausgelöst.',
    textBody: 'wir haben Ihre Anfrage {n} erhalten. Wir melden uns so bald wie möglich mit Verfügbarkeit und Angebot.',
    summary: 'Übersicht', priceNote: 'Richtpreise in {cur}, inkl. MWST: Das verbindliche Angebot erhalten Sie mit unserer Antwort.'
  },
  fr: {
    subject: 'Nous avons bien reçu votre demande {n}', title: 'Demande {n} reçue', hello: 'Bonjour {name},',
    body: "nous avons bien reçu votre demande. Nous vous répondrons au plus vite avec disponibilité et devis : aucune commande ni aucun paiement n'a été effectué.",
    textBody: 'nous avons bien reçu votre demande {n}. Nous vous répondrons au plus vite avec disponibilité et devis.',
    summary: 'Récapitulatif', priceNote: 'Prix indicatifs en {cur}, TVA incluse : le devis définitif suivra avec notre réponse.'
  },
  en: {
    subject: 'We have received your request {n}', title: 'Request {n} received', hello: 'Hello {name},',
    body: 'we have received your request. We will get back to you as soon as possible with availability and a quote: no order or payment has been made.',
    textBody: 'we have received your request {n}. We will get back to you as soon as possible with availability and a quote.',
    summary: 'Summary', priceNote: 'Indicative prices in {cur}, incl. VAT: the final quote will follow with our reply.'
  }
};

/** @param {string} lang @param {string} key @param {Record<string, string | number>} [vars] */
export function mailText(lang, key, vars) {
  let s = MAIL[normLang(lang)][key] ?? MAIL.it[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return s;
}
