/* ============================================================
   Testi delle pagine semplici del sito Vercel, nelle 4 lingue.
   I modelli stanno in pubblico/lingue/*.html con segnaposto
   {{lang}} (codice lingua) e {{t.chiave}} (testo da questa tabella).
   ============================================================ */

/* Testi comuni a Chi siamo, Note legali e Privacy (testata, piede, dati della ditta). */
const COMUNI = {
  skip: { it: 'Vai al contenuto', de: 'Zum Inhalt springen', fr: 'Aller au contenu', en: 'Skip to content' },
  homeLabel: {
    it: 'Imperial Performance — Home',
    de: 'Imperial Performance — Startseite',
    fr: 'Imperial Performance — Accueil',
    en: 'Imperial Performance — Home'
  },
  nav: { it: 'Navigazione', de: 'Navigation', fr: 'Navigation', en: 'Navigation' },
  catalog: { it: 'Catalogo', de: 'Katalog', fr: 'Catalogue', en: 'Catalogue' },
  contacts: { it: 'Contatti', de: 'Kontakt', fr: 'Contact', en: 'Contact' },
  legalNav: { it: 'Informazioni legali', de: 'Rechtliches', fr: 'Informations légales', en: 'Legal information' },
  aboutLink: { it: 'Chi siamo', de: 'Über uns', fr: 'Qui sommes-nous', en: 'About us' },
  imprintLink: { it: 'Note legali', de: 'Impressum', fr: 'Mentions légales', en: 'Legal notice' },
  privacyLink: { it: 'Privacy', de: 'Datenschutz', fr: 'Confidentialité', en: 'Privacy' },
  vatShort: { it: 'P.IVA', de: 'USt-IdNr.', fr: 'TVA', en: 'VAT' },
  country: { it: 'Italia', de: 'Italien', fr: 'Italie', en: 'Italy' },
  kind: { it: 'Ditta individuale', de: 'Einzelunternehmen', fr: 'Entreprise individuelle', en: 'Sole proprietorship' },
  ownerLbl: { it: 'Titolare', de: 'Inhaber', fr: 'Titulaire', en: 'Owner' },
  emailLbl: { it: 'Email', de: 'E-Mail', fr: 'E-mail', en: 'Email' }
};

/** @type {Record<string, Record<string, {it: string, de: string, fr: string, en: string}>>} */
export const PAGINE = {
  /* Dall'Impressum di imperial-performance.com. Tolti il rimando alla
     piattaforma ODR dell'UE (chiusa il 20 luglio 2025) e il riferimento
     al § 5 TMG (legge sostituita dal DDG nel 2024). */
  impressum: {
    ...COMUNI,
    title: {
      it: 'Note legali | Imperial Performance',
      de: 'Impressum | Imperial Performance',
      fr: 'Mentions légales | Imperial Performance',
      en: 'Legal notice | Imperial Performance'
    },
    description: {
      it: 'Note legali di Imperial Performance: ditta individuale di Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), P.IVA IT03980450799.',
      de: 'Impressum von Imperial Performance: Einzelunternehmen von Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italien.',
      fr: 'Mentions légales d’Imperial Performance : entreprise individuelle de Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italie.',
      en: 'Legal notice of Imperial Performance: sole proprietorship of Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italy.'
    },
    eyebrow: { it: 'Informazioni legali', de: 'Rechtliches', fr: 'Informations légales', en: 'Legal information' },
    heading: { it: 'Note legali', de: 'Impressum', fr: 'Mentions légales', en: 'Legal notice' },
    vatLbl: {
      it: 'Partita IVA',
      de: 'Umsatzsteuer-Identifikationsnummer (USt-IdNr.)',
      fr: 'Numéro de TVA intracommunautaire',
      en: 'VAT number'
    },
    respLbl: {
      it: 'Responsabile dei contenuti',
      de: 'Verantwortlich für den Inhalt',
      fr: 'Responsable du contenu',
      en: 'Responsible for content'
    },
    disclaimerH: { it: 'Esclusione di responsabilità', de: 'Haftungsausschluss', fr: 'Clause de non-responsabilité', en: 'Disclaimer' },
    disclaimer: {
      it: 'Nonostante un attento controllo dei contenuti, non ci assumiamo alcuna responsabilità per i contenuti dei link esterni. Dei contenuti delle pagine collegate sono responsabili esclusivamente i rispettivi gestori.',
      de: 'Trotz sorgfältiger inhaltlicher Kontrolle übernehmen wir keine Haftung für die Inhalte externer Links. Für den Inhalt der verlinkten Seiten sind ausschliesslich deren Betreiber verantwortlich.',
      fr: 'Malgré un contrôle attentif des contenus, nous déclinons toute responsabilité quant au contenu des liens externes. Seuls leurs exploitants sont responsables du contenu des pages liées.',
      en: 'Despite careful checks of the content, we accept no liability for the content of external links. The operators of the linked pages are solely responsible for their content.'
    },
    privacyH: { it: 'Protezione dei dati', de: 'Datenschutz', fr: 'Protection des données', en: 'Data protection' },
    privacyText: {
      it: 'Per sapere come trattiamo i dati personali, leggi la nostra',
      de: 'Wie wir personenbezogene Daten verarbeiten, erfahren Sie in unserer',
      fr: 'Pour savoir comment nous traitons les données personnelles, consultez notre',
      en: 'To find out how we process personal data, please read our'
    },
    privacyFull: { it: 'informativa privacy', de: 'Datenschutzerklärung', fr: 'politique de confidentialité', en: 'privacy policy' }
  },

  /* Da "Über uns" di imperial-performance.com, allineato ai reparti
     attivi (cerchi e assetti: niente scarichi e tuning). */
  'chi-siamo': {
    ...COMUNI,
    title: {
      it: 'Chi siamo | Imperial Performance',
      de: 'Über uns | Imperial Performance',
      fr: 'Qui sommes-nous | Imperial Performance',
      en: 'About us | Imperial Performance'
    },
    description: {
      it: 'Imperial Performance, da Stalettì (Calabria): cerchi esclusivi e assetti di qualità per clienti in tutta Italia e in Svizzera, con montaggio presso officine partner.',
      de: 'Imperial Performance aus Stalettì (Kalabrien): exklusive Felgen und hochwertige Fahrwerke für Kunden in ganz Italien und der Schweiz, mit Montage bei Partnerwerkstätten.',
      fr: 'Imperial Performance, à Stalettì (Calabre) : jantes exclusives et suspensions de qualité pour des clients dans toute l’Italie et en Suisse, avec montage dans des ateliers partenaires.',
      en: 'Imperial Performance, from Stalettì (Calabria): exclusive wheels and quality suspension for customers throughout Italy and Switzerland, with fitting at partner workshops.'
    },
    eyebrow: { it: 'Chi siamo', de: 'Über uns', fr: 'Qui sommes-nous', en: 'About us' },
    p1: {
      it: 'Benvenuto da Imperial Performance: il tuo partner per cerchi esclusivi e assetti di alta qualità.',
      de: 'Willkommen bei Imperial Performance – Ihr Partner für exklusive Felgen und hochwertige Fahrwerke.',
      fr: 'Bienvenue chez Imperial Performance, votre partenaire pour des jantes exclusives et des suspensions de grande qualité.',
      en: 'Welcome to Imperial Performance – your partner for exclusive wheels and high-quality suspension.'
    },
    p2: {
      it: 'La nostra azienda, con sede nel Sud Italia (Stalettì, Calabria), fornisce clienti in tutta Italia e in Svizzera con componenti di tuning premium: in modo rapido, affidabile e a prezzi onesti.',
      de: 'Unser Unternehmen mit Sitz in Süditalien (Stalettì, Kalabrien) beliefert Kunden in ganz Italien und der Schweiz mit Premium-Tuningteilen – schnell, zuverlässig und zu fairen Preisen.',
      fr: 'Basée dans le sud de l’Italie (Stalettì, Calabre), notre entreprise fournit des pièces de tuning haut de gamme à des clients dans toute l’Italie et en Suisse : rapidement, de manière fiable et à des prix justes.',
      en: 'Based in southern Italy (Stalettì, Calabria), our company supplies customers throughout Italy and Switzerland with premium tuning parts – quickly, reliably and at fair prices.'
    },
    p3: {
      it: 'Siamo un team piccolo e appassionato, con un obiettivo: non solo soddisfare i nostri clienti, ma entusiasmarli. Che tu cerchi un look sportivo o il massimo delle prestazioni, da noi trovi i componenti giusti e la consulenza giusta.',
      de: 'Wir sind ein kleines, leidenschaftliches Team mit dem Ziel, unsere Kunden nicht nur zufrieden, sondern begeistert zu machen. Ob Sie sportliche Optik oder maximale Performance suchen – bei uns finden Sie die passenden Teile und die passende Beratung.',
      fr: 'Nous sommes une petite équipe passionnée, avec un objectif : ne pas seulement satisfaire nos clients, mais les enthousiasmer. Que vous recherchiez un look sportif ou des performances maximales, vous trouverez chez nous les bonnes pièces et les bons conseils.',
      en: 'We are a small, passionate team whose goal is not just to satisfy our customers but to delight them. Whether you are after a sporty look or maximum performance, you will find the right parts and the right advice with us.'
    },
    p4: {
      it: 'Grazie a officine partner di fiducia, se lo desideri garantiamo anche il montaggio professionale. Per noi non conta solo la vendita, ma la vera soddisfazione dei clienti, il passaparola e la fiducia.',
      de: 'Mit starken Partnerwerkstätten garantieren wir auf Wunsch auch eine professionelle Montage. Bei uns zählt nicht nur der Verkauf – sondern echte Kundenzufriedenheit, Weiterempfehlung und Vertrauen.',
      fr: 'Grâce à des ateliers partenaires solides, nous assurons aussi, si vous le souhaitez, un montage professionnel. Pour nous, ce n’est pas seulement la vente qui compte, mais la vraie satisfaction des clients, la recommandation et la confiance.',
      en: 'With strong partner workshops, we can also guarantee professional fitting if you wish. For us it is not just about the sale – it is about genuine customer satisfaction, recommendations and trust.'
    },
    whereLbl: { it: 'Sede', de: 'Standort', fr: 'Adresse', en: 'Location' },
    toCatalog: { it: 'Vai al catalogo', de: 'Zum Katalog', fr: 'Voir le catalogue', en: 'Browse the catalogue' },
    contactUs: { it: 'Contattaci', de: 'Kontaktieren Sie uns', fr: 'Contactez-nous', en: 'Contact us' }
  },

  /* Struttura e testi dalla Datenschutzerklärung di imperial-performance.com;
     i punti 3, 4 e 5 descrivono i trattamenti reali di questo sito
     (richieste invece di ordini, fornitori tecnici, cookie e servizi esterni). */
  privacy: {
    ...COMUNI,
    title: {
      it: 'Informativa privacy | Imperial Performance',
      de: 'Datenschutzerklärung | Imperial Performance',
      fr: 'Politique de confidentialité | Imperial Performance',
      en: 'Privacy policy | Imperial Performance'
    },
    description: {
      it: 'Informativa privacy di Imperial Performance: quali dati trattiamo quando visiti il sito o ci invii una richiesta, e quali sono i tuoi diritti.',
      de: 'Datenschutzerklärung von Imperial Performance: welche Daten wir beim Besuch der Website und bei Anfragen verarbeiten und welche Rechte Sie haben.',
      fr: 'Politique de confidentialité d’Imperial Performance : les données que nous traitons lorsque vous visitez le site ou envoyez une demande, et vos droits.',
      en: 'Imperial Performance privacy policy: what data we process when you visit the website or send a request, and your rights.'
    },
    eyebrow: { it: 'Informazioni legali', de: 'Rechtliches', fr: 'Informations légales', en: 'Legal information' },
    heading: { it: 'Informativa privacy', de: 'Datenschutzerklärung', fr: 'Politique de confidentialité', en: 'Privacy policy' },

    s1h: { it: '1. Informazioni generali', de: '1. Allgemeine Hinweise', fr: '1. Informations générales', en: '1. General information' },
    s1: {
      it: 'La protezione dei tuoi dati personali è importante per noi. Trattiamo i tuoi dati personali in modo riservato, nel rispetto delle norme di legge sulla protezione dei dati e della presente informativa.',
      de: 'Der Schutz Ihrer persönlichen Daten ist uns wichtig. Wir behandeln Ihre personenbezogenen Daten vertraulich und entsprechend der gesetzlichen Datenschutzvorschriften sowie dieser Datenschutzerklärung.',
      fr: 'La protection de vos données personnelles nous tient à cœur. Nous traitons vos données personnelles de manière confidentielle, conformément aux dispositions légales sur la protection des données et à la présente politique de confidentialité.',
      en: 'The protection of your personal data is important to us. We treat your personal data confidentially and in accordance with the statutory data protection regulations and this privacy policy.'
    },

    s2h: { it: '2. Titolare del trattamento', de: '2. Verantwortlicher', fr: '2. Responsable du traitement', en: '2. Controller' },
    s2: {
      it: 'Titolare del trattamento dei dati è:',
      de: 'Verantwortlich für die Datenverarbeitung ist:',
      fr: 'Le responsable du traitement des données est :',
      en: 'The controller responsible for data processing is:'
    },

    s3h: {
      it: '3. Dati raccolti e finalità',
      de: '3. Erhebung und Speicherung personenbezogener Daten sowie Art und Zweck von deren Verwendung',
      fr: '3. Collecte et conservation des données personnelles, nature et finalité de leur utilisation',
      en: '3. Collection and storage of personal data, and the nature and purpose of their use'
    },
    s3a: {
      it: 'Su questo sito non si fanno ordini né pagamenti online. Se ci invii una richiesta dal catalogo, salviamo i dati che inserisci (nome, email, telefono se lo indichi, messaggio e prodotti scelti) insieme alla lingua e alla valuta della pagina, per preparare il preventivo e rispondere a eventuali domande. Se ci scrivi via email, anche dal modulo contatti in fondo alla home (che apre il tuo programma di posta), usiamo i dati del messaggio per lo stesso scopo. Lo stesso vale se, dopo il preventivo, ci contatti per un ordine.',
      de: 'Auf dieser Website gibt es keine Online-Bestellungen und keine Online-Zahlungen. Wenn Sie uns über den Katalog eine Anfrage senden, speichern wir die eingegebenen Daten (Name, E-Mail, Telefonnummer falls angegeben, Nachricht und gewählte Produkte) zusammen mit Sprache und Währung der Seite, um das Angebot zu erstellen und eventuelle Rückfragen zu beantworten. Wenn Sie uns per E-Mail schreiben – auch über das Kontaktformular am Ende der Startseite, das Ihr E-Mail-Programm öffnet –, verwenden wir die Daten der Nachricht zum gleichen Zweck. Dasselbe gilt, wenn Sie nach dem Angebot bei uns bestellen.',
      fr: 'Ce site ne permet ni commande ni paiement en ligne. Si vous nous envoyez une demande depuis le catalogue, nous enregistrons les données saisies (nom, e-mail, téléphone si vous l’indiquez, message et produits choisis) ainsi que la langue et la devise de la page, afin d’établir le devis et de répondre à d’éventuelles questions. Si vous nous écrivez par e-mail, y compris via le formulaire de contact en bas de la page d’accueil (qui ouvre votre messagerie), nous utilisons les données du message dans le même but. Il en va de même si vous passez commande après le devis.',
      en: 'This website has no online orders or payments. If you send us a request from the catalogue, we store the data you enter (name, email, phone number if given, message and selected products) together with the language and currency of the page, in order to prepare the quote and answer any questions. If you write to us by email – including through the contact form at the bottom of the home page, which opens your email program – we use the data in the message for the same purpose. The same applies if you place an order with us after the quote.'
    },
    s3b: {
      it: 'Il trattamento avviene su tua richiesta ed è necessario per l’esecuzione di un contratto o di misure precontrattuali (art. 6, par. 1, lett. b GDPR). Conserviamo i dati per il tempo necessario a gestire la richiesta e a rispettare gli obblighi di legge (ad esempio quelli fiscali, se ne nasce un ordine).',
      de: 'Die Datenverarbeitung erfolgt auf Ihre Anfrage hin und ist nach Art. 6 Abs. 1 lit. b DSGVO zur Erfüllung eines Vertrags oder vorvertraglicher Massnahmen erforderlich. Wir speichern die Daten so lange, wie es für die Bearbeitung der Anfrage und die Erfüllung gesetzlicher Pflichten (z. B. steuerlicher Pflichten, falls daraus eine Bestellung entsteht) nötig ist.',
      fr: 'Le traitement a lieu à votre demande et est nécessaire à l’exécution d’un contrat ou de mesures précontractuelles (art. 6, par. 1, let. b RGPD). Nous conservons les données le temps nécessaire au traitement de la demande et au respect des obligations légales (par exemple fiscales, si une commande en découle).',
      en: 'The processing takes place at your request and is necessary for the performance of a contract or of pre-contractual measures (Art. 6(1)(b) GDPR). We keep the data for as long as needed to handle the request and to meet legal obligations (for example tax obligations, if an order results from it).'
    },
    s3c: {
      it: 'Per proteggere il modulo di richiesta da spam e abusi registriamo anche il tipo di browser e l’indirizzo IP, quest’ultimo solo in forma pseudonimizzata (hash), e limitiamo il numero di invii per ora. La base giuridica è il nostro legittimo interesse alla sicurezza del sito (art. 6, par. 1, lett. f GDPR).',
      de: 'Um das Anfrageformular vor Spam und Missbrauch zu schützen, erfassen wir ausserdem den Browsertyp und die IP-Adresse – Letztere nur pseudonymisiert (als Hashwert) – und begrenzen die Anzahl der Anfragen pro Stunde. Rechtsgrundlage ist unser berechtigtes Interesse an der Sicherheit der Website (Art. 6 Abs. 1 lit. f DSGVO).',
      fr: 'Pour protéger le formulaire de demande contre le spam et les abus, nous enregistrons aussi le type de navigateur et l’adresse IP, cette dernière uniquement sous forme pseudonymisée (hachage), et nous limitons le nombre d’envois par heure. La base juridique est notre intérêt légitime à la sécurité du site (art. 6, par. 1, let. f RGPD).',
      en: 'To protect the request form against spam and abuse, we also record the browser type and the IP address – the latter only in pseudonymised form (as a hash) – and limit the number of submissions per hour. The legal basis is our legitimate interest in the security of the website (Art. 6(1)(f) GDPR).'
    },

    s4h: { it: '4. Comunicazione dei dati', de: '4. Weitergabe von Daten', fr: '4. Transmission des données', en: '4. Disclosure of data' },
    s4a: {
      it: 'I tuoi dati personali vengono trasmessi a terzi solo se necessario per l’esecuzione del contratto (ad esempio a corrieri o a fornitori di servizi di pagamento, se dopo il preventivo nasce un ordine).',
      de: 'Eine Übermittlung Ihrer persönlichen Daten an Dritte findet nur statt, wenn dies zur Vertragsabwicklung notwendig ist (z. B. an Versanddienstleister oder Zahlungsanbieter, falls nach dem Angebot eine Bestellung erfolgt).',
      fr: 'Vos données personnelles ne sont transmises à des tiers que si cela est nécessaire à l’exécution du contrat (par exemple à des transporteurs ou à des prestataires de paiement, si une commande suit le devis).',
      en: 'Your personal data is only passed on to third parties where this is necessary to perform the contract (for example to delivery services or payment providers, if an order follows the quote).'
    },
    s4b: {
      it: 'Per far funzionare il sito ci affidiamo a fornitori tecnici che trattano i dati solo per nostro conto e secondo le nostre istruzioni: Vercel (hosting del sito), Supabase (database delle richieste), Resend (invio delle email legate alle richieste, quando attivo) e Cloudflare (verifica anti-spam del modulo, quando attiva). Alcuni di questi fornitori hanno sede negli Stati Uniti: l’eventuale trasferimento di dati fuori dall’UE avviene con le garanzie previste dal GDPR (decisione di adeguatezza o clausole contrattuali standard). Non avviene alcuna ulteriore trasmissione dei tuoi dati.',
      de: 'Für den Betrieb der Website setzen wir technische Dienstleister ein, die Daten nur in unserem Auftrag und nach unseren Weisungen verarbeiten: Vercel (Hosting der Website), Supabase (Datenbank der Anfragen), Resend (Versand der E-Mails zu Anfragen, sofern aktiv) und Cloudflare (Spam-Prüfung des Formulars, sofern aktiv). Einige dieser Anbieter haben ihren Sitz in den USA; eine Übermittlung in Länder ausserhalb der EU erfolgt nur mit den Garantien der DSGVO (Angemessenheitsbeschluss oder Standardvertragsklauseln). Eine weitergehende Übermittlung Ihrer Daten erfolgt nicht.',
      fr: 'Pour faire fonctionner le site, nous faisons appel à des prestataires techniques qui traitent les données uniquement pour notre compte et selon nos instructions : Vercel (hébergement du site), Supabase (base de données des demandes), Resend (envoi des e-mails liés aux demandes, lorsqu’il est activé) et Cloudflare (vérification anti-spam du formulaire, lorsqu’elle est activée). Certains de ces prestataires sont établis aux États-Unis ; tout transfert hors de l’UE s’effectue avec les garanties prévues par le RGPD (décision d’adéquation ou clauses contractuelles types). Aucune autre transmission de vos données n’a lieu.',
      en: 'To run the website we use technical service providers that process data only on our behalf and according to our instructions: Vercel (website hosting), Supabase (request database), Resend (sending emails about requests, when enabled) and Cloudflare (anti-spam check on the form, when enabled). Some of these providers are based in the United States; any transfer outside the EU takes place with the safeguards provided by the GDPR (adequacy decision or standard contractual clauses). Your data is not passed on in any other way.'
    },

    s5h: {
      it: '5. Cookie, memoria del browser e servizi esterni',
      de: '5. Cookies, Speicher im Browser und externe Dienste',
      fr: '5. Cookies, stockage dans le navigateur et services externes',
      en: '5. Cookies, browser storage and external services'
    },
    s5: {
      it: 'Il sito non usa cookie di profilazione né strumenti di statistica o pubblicità. Usa soltanto:',
      de: 'Die Website verwendet keine Tracking-Cookies und keine Analyse- oder Werbewerkzeuge. Sie verwendet nur:',
      fr: 'Le site n’utilise ni cookies de profilage ni outils de statistiques ou de publicité. Il utilise uniquement :',
      en: 'The website uses no profiling cookies and no analytics or advertising tools. It only uses:'
    },
    s5a: {
      it: 'due cookie tecnici, sm_lang e sm_valuta, che ricordano per un anno la lingua e la valuta che hai scelto;',
      de: 'zwei technische Cookies, sm_lang und sm_valuta, die die von Ihnen gewählte Sprache und Währung ein Jahr lang speichern;',
      fr: 'deux cookies techniques, sm_lang et sm_valuta, qui mémorisent pendant un an la langue et la devise choisies ;',
      en: 'two technical cookies, sm_lang and sm_valuta, which remember the language and currency you chose for one year;'
    },
    s5b: {
      it: 'la memoria del browser (localStorage e sessionStorage), per conservare i prodotti della tua richiesta finché non la invii o la svuoti, la valuta rilevata e il fatto che l’animazione iniziale è già stata mostrata in questa sessione;',
      de: 'den Speicher Ihres Browsers (localStorage und sessionStorage), um die Produkte Ihrer Anfrage bis zum Senden oder Leeren zu behalten, ebenso die erkannte Währung und die Information, dass die Startanimation in dieser Sitzung bereits gezeigt wurde;',
      fr: 'le stockage du navigateur (localStorage et sessionStorage), pour conserver les produits de votre demande jusqu’à son envoi ou sa suppression, la devise détectée et le fait que l’animation d’ouverture a déjà été affichée pendant la session ;',
      en: 'your browser’s storage (localStorage and sessionStorage), to keep the products in your request until you send or clear it, the detected currency, and whether the opening animation has already been shown in this session;'
    },
    s5c: {
      it: 'il paese da cui ti colleghi, che il nostro hosting ricava dall’indirizzo IP, solo per proporti la valuta (CHF o EUR); questo dato non viene salvato;',
      de: 'das Land, aus dem Sie sich verbinden – von unserem Hosting aus der IP-Adresse abgeleitet –, nur um Ihnen die Währung (CHF oder EUR) vorzuschlagen; diese Angabe wird nicht gespeichert;',
      fr: 'le pays depuis lequel vous vous connectez, que notre hébergeur déduit de l’adresse IP, uniquement pour vous proposer la devise (CHF ou EUR) ; cette information n’est pas enregistrée ;',
      en: 'the country you connect from, which our hosting derives from your IP address, only to suggest the currency (CHF or EUR); this information is not stored;'
    },
    s5d: {
      it: 'caratteri tipografici di Google Fonts e una libreria di animazione da jsDelivr: per scaricarli il tuo browser si collega ai loro server, che ricevono così il tuo indirizzo IP (art. 6, par. 1, lett. f GDPR: interesse a una presentazione uniforme e veloce del sito).',
      de: 'Schriften von Google Fonts und eine Animationsbibliothek von jsDelivr: Zum Laden verbindet sich Ihr Browser mit deren Servern, die dabei Ihre IP-Adresse erhalten (Art. 6 Abs. 1 lit. f DSGVO: Interesse an einer einheitlichen und schnellen Darstellung der Website).',
      fr: 'des polices de Google Fonts et une bibliothèque d’animation de jsDelivr : pour les télécharger, votre navigateur se connecte à leurs serveurs, qui reçoivent ainsi votre adresse IP (art. 6, par. 1, let. f RGPD : intérêt à un affichage uniforme et rapide du site).',
      en: 'fonts from Google Fonts and an animation library from jsDelivr: to load them, your browser connects to their servers, which therefore receive your IP address (Art. 6(1)(f) GDPR: interest in a consistent and fast presentation of the website).'
    },

    s6h: { it: '6. I tuoi diritti', de: '6. Ihre Rechte', fr: '6. Vos droits', en: '6. Your rights' },
    s6: { it: 'Hai il diritto di:', de: 'Sie haben das Recht:', fr: 'Vous avez le droit :', en: 'You have the right:' },
    r15: {
      it: 'ottenere informazioni sui tuoi dati personali che trattiamo (art. 15 GDPR);',
      de: 'gemäss Art. 15 DSGVO Auskunft über Ihre von uns verarbeiteten personenbezogenen Daten zu verlangen,',
      fr: 'd’obtenir des informations sur vos données personnelles que nous traitons (art. 15 RGPD) ;',
      en: 'to obtain information about your personal data processed by us (Art. 15 GDPR);'
    },
    r16: {
      it: 'ottenere senza ritardo la rettifica dei dati inesatti o l’integrazione di quelli incompleti (art. 16 GDPR);',
      de: 'gemäss Art. 16 DSGVO unverzüglich die Berichtigung unrichtiger oder Vervollständigung Ihrer bei uns gespeicherten Daten zu verlangen,',
      fr: 'd’obtenir sans délai la rectification des données inexactes ou le complément des données incomplètes (art. 16 RGPD) ;',
      en: 'to have inaccurate data corrected or incomplete data completed without delay (Art. 16 GDPR);'
    },
    r17: {
      it: 'ottenere la cancellazione dei tuoi dati personali che conserviamo (art. 17 GDPR);',
      de: 'gemäss Art. 17 DSGVO die Löschung Ihrer bei uns gespeicherten personenbezogenen Daten zu verlangen,',
      fr: 'd’obtenir l’effacement de vos données personnelles que nous conservons (art. 17 RGPD) ;',
      en: 'to have the personal data we hold about you erased (Art. 17 GDPR);'
    },
    r18: {
      it: 'ottenere la limitazione del trattamento dei tuoi dati personali (art. 18 GDPR);',
      de: 'gemäss Art. 18 DSGVO die Einschränkung der Verarbeitung Ihrer personenbezogenen Daten zu verlangen,',
      fr: 'd’obtenir la limitation du traitement de vos données personnelles (art. 18 RGPD) ;',
      en: 'to have the processing of your personal data restricted (Art. 18 GDPR);'
    },
    r20: {
      it: 'ricevere i tuoi dati personali in un formato strutturato, di uso comune e leggibile da dispositivo automatico, o chiederne la trasmissione a un altro titolare (art. 20 GDPR);',
      de: 'gemäss Art. 20 DSGVO Ihre personenbezogenen Daten in einem strukturierten, gängigen und maschinenlesbaren Format zu erhalten oder die Übermittlung an einen anderen Verantwortlichen zu verlangen,',
      fr: 'de recevoir vos données personnelles dans un format structuré, couramment utilisé et lisible par machine, ou d’en demander la transmission à un autre responsable du traitement (art. 20 RGPD) ;',
      en: 'to receive your personal data in a structured, commonly used and machine-readable format, or to have it transmitted to another controller (Art. 20 GDPR);'
    },
    r7: {
      it: 'revocare in qualsiasi momento il consenso dato (art. 7, par. 3 GDPR);',
      de: 'gemäss Art. 7 Abs. 3 DSGVO Ihre einmal erteilte Einwilligung jederzeit zu widerrufen,',
      fr: 'de retirer à tout moment le consentement donné (art. 7, par. 3 RGPD) ;',
      en: 'to withdraw your consent at any time (Art. 7(3) GDPR);'
    },
    r77: {
      it: 'proporre reclamo a un’autorità di controllo (art. 77 GDPR).',
      de: 'gemäss Art. 77 DSGVO sich bei einer Aufsichtsbehörde zu beschweren.',
      fr: 'd’introduire une réclamation auprès d’une autorité de contrôle (art. 77 RGPD).',
      en: 'to lodge a complaint with a supervisory authority (Art. 77 GDPR).'
    },
    s6b: {
      it: 'Per esercitare i tuoi diritti scrivici a',
      de: 'Um Ihre Rechte auszuüben, schreiben Sie uns an',
      fr: 'Pour exercer vos droits, écrivez-nous à',
      en: 'To exercise your rights, write to us at'
    },

    s7h: { it: '7. Sicurezza dei dati', de: '7. Datensicherheit', fr: '7. Sécurité des données', en: '7. Data security' },
    s7: {
      it: 'Durante la visita del sito utilizziamo la diffusa tecnologia SSL/TLS, con il livello di crittografia più alto supportato dal tuo browser.',
      de: 'Wir verwenden innerhalb des Website-Besuchs das verbreitete SSL/TLS-Verfahren in Verbindung mit der jeweils höchsten Verschlüsselungsstufe, die von Ihrem Browser unterstützt wird.',
      fr: 'Pendant la visite du site, nous utilisons la technologie SSL/TLS répandue, avec le niveau de chiffrement le plus élevé pris en charge par votre navigateur.',
      en: 'During your visit to the website we use the widespread SSL/TLS method with the highest level of encryption supported by your browser.'
    },

    s8h: {
      it: '8. Aggiornamento di questa informativa',
      de: '8. Aktualität und Änderung dieser Datenschutzerklärung',
      fr: '8. Mise à jour de la présente politique',
      en: '8. Updates to this privacy policy'
    },
    s8: {
      it: 'Questa informativa è valida e aggiornata a dicembre 2026. Ci riserviamo di adattarla quando necessario.',
      de: 'Diese Datenschutzerklärung ist aktuell gültig und hat den Stand Dezember 2026. Wir behalten uns vor, diese Datenschutzerklärung bei Bedarf anzupassen.',
      fr: 'La présente politique est en vigueur et à jour en décembre 2026. Nous nous réservons le droit de l’adapter si nécessaire.',
      en: 'This privacy policy is currently valid and was last updated in December 2026. We reserve the right to amend it if necessary.'
    }
  },


  'richiesta-inviata': {
    title: {
      it: 'Richiesta inviata | Imperial Performance',
      de: 'Anfrage gesendet | Imperial Performance',
      fr: 'Demande envoyée | Imperial Performance',
      en: 'Request sent | Imperial Performance'
    },
    homeLabel: {
      it: 'Imperial Performance — Home',
      de: 'Imperial Performance — Startseite',
      fr: 'Imperial Performance — Accueil',
      en: 'Imperial Performance — Home'
    },
    nav: { it: 'Navigazione', de: 'Navigation', fr: 'Navigation', en: 'Navigation' },
    catalog: { it: 'Catalogo', de: 'Katalog', fr: 'Catalogue', en: 'Catalogue' },
    contacts: { it: 'Contatti', de: 'Kontakt', fr: 'Contact', en: 'Contact' },
    eyebrow: { it: 'Richiesta inviata', de: 'Anfrage gesendet', fr: 'Demande envoyée', en: 'Request sent' },
    heading: {
      it: 'Grazie, abbiamo ricevuto la tua richiesta.',
      de: 'Vielen Dank, wir haben Ihre Anfrage erhalten.',
      fr: 'Merci, nous avons bien reçu votre demande.',
      en: 'Thank you, we have received your request.'
    },
    refNumber: { it: 'Numero di riferimento', de: 'Referenznummer', fr: 'Numéro de référence', en: 'Reference number' },
    step1: {
      it: 'Verifichiamo disponibilità e compatibilità con la tua auto.',
      de: 'Wir prüfen Verfügbarkeit und Kompatibilität mit Ihrem Auto.',
      fr: 'Nous vérifions la disponibilité et la compatibilité avec votre voiture.',
      en: 'We check availability and compatibility with your car.'
    },
    step2: {
      it: 'Ti contattiamo via email o telefono con il preventivo.',
      de: 'Wir kontaktieren Sie per E-Mail oder Telefon mit dem Angebot.',
      fr: 'Nous vous contactons par e-mail ou par téléphone avec le devis.',
      en: 'We contact you by email or phone with the quote.'
    },
    step3: {
      it: 'Se ti va bene, concordiamo insieme ordine e consegna.',
      de: 'Wenn es für Sie passt, vereinbaren wir gemeinsam Bestellung und Lieferung.',
      fr: 'Si cela vous convient, nous convenons ensemble de la commande et de la livraison.',
      en: 'If you are happy with it, we arrange the order and delivery together.'
    },
    noOrder: {
      it: 'Non è stato effettuato alcun ordine né pagamento.',
      de: 'Es wurde keine Bestellung und keine Zahlung ausgelöst.',
      fr: 'Aucune commande ni aucun paiement n’a été effectué.',
      en: 'No order or payment has been made.'
    },
    back: { it: 'Torna al catalogo', de: 'Zurück zum Katalog', fr: 'Retour au catalogue', en: 'Back to the catalogue' },
    contactUs: { it: 'Contattaci', de: 'Kontaktieren Sie uns', fr: 'Contactez-nous', en: 'Contact us' }
  }
};
