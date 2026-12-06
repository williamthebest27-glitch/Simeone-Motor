/* ============================================================
   Testi delle pagine semplici del sito Vercel, nelle 4 lingue.
   I modelli stanno in pubblico/lingue/*.html con segnaposto
   {{lang}} (codice lingua) e {{t.chiave}} (testo da questa tabella).
   ============================================================ */

/* Testi comuni alle pagine legali (testata, piede, dati della ditta). */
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
  credit: { it: 'Sito realizzato da', de: 'Website erstellt von', fr: 'Site réalisé par', en: 'Website by' },
  aboutLink: { it: 'Chi siamo', de: 'Über uns', fr: 'Qui sommes-nous', en: 'About us' },
  imprintLink: { it: 'Note legali', de: 'Impressum', fr: 'Mentions légales', en: 'Legal notice' },
  privacyLink: { it: 'Privacy', de: 'Datenschutz', fr: 'Confidentialité', en: 'Privacy' },
  termsLink: { it: 'Termini', de: 'AGB', fr: 'Conditions', en: 'Terms' },
  cookieLink: { it: 'Cookie', de: 'Cookies', fr: 'Cookies', en: 'Cookies' },
  privacyFull: { it: 'informativa privacy', de: 'Datenschutzerklärung', fr: 'politique de confidentialité', en: 'privacy policy' },
  vatShort: { it: 'P.IVA', de: 'USt-IdNr.', fr: 'TVA', en: 'VAT' },
  vatLbl: {
    it: 'Partita IVA',
    de: 'Umsatzsteuer-Identifikationsnummer (USt-IdNr.)',
    fr: 'Numéro de TVA intracommunautaire',
    en: 'VAT number'
  },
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
    }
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

    /* WhatsApp: pulsante fisso e invio facoltativo della richiesta
       (pubblico/assets/whatsapp.js). Da far rivedere con il resto
       dell'informativa. */
    s3d: {
      it: 'Puoi anche scriverci su WhatsApp, con il pulsante in basso a sinistra oppure, dopo l’invio di una richiesta, con il messaggio già compilato che ti proponiamo. In questo caso usi il servizio WhatsApp di WhatsApp Ireland Limited (gruppo Meta), che tratta il tuo numero di telefono, il tuo nome e i messaggi secondo la propria informativa privacy; i dati possono essere trasferiti anche negli Stati Uniti. Usiamo i messaggi solo per risponderti e gestire la tua richiesta (art. 6, par. 1, lett. b GDPR). WhatsApp è facoltativo: puoi sempre contattarci via email o con il modulo del sito. Il sito non carica script di WhatsApp: il pulsante è un semplice link, che si apre solo se lo tocchi.',
      de: 'Sie können uns auch über WhatsApp schreiben – über die Schaltfläche unten links oder, nach dem Senden einer Anfrage, mit der vorbereiteten Nachricht, die wir Ihnen anbieten. Dabei nutzen Sie den Dienst WhatsApp der WhatsApp Ireland Limited (Meta-Gruppe), die Ihre Telefonnummer, Ihren Namen und die Nachrichten gemäss ihrer eigenen Datenschutzerklärung verarbeitet; die Daten können auch in die USA übermittelt werden. Wir verwenden die Nachrichten nur, um Ihnen zu antworten und Ihre Anfrage zu bearbeiten (Art. 6 Abs. 1 lit. b DSGVO). WhatsApp ist freiwillig: Sie können uns jederzeit per E-Mail oder über das Formular der Website kontaktieren. Die Website lädt keine Skripte von WhatsApp: Die Schaltfläche ist ein einfacher Link, der sich nur öffnet, wenn Sie ihn antippen.',
      fr: 'Vous pouvez aussi nous écrire sur WhatsApp, avec le bouton en bas à gauche ou, après l’envoi d’une demande, avec le message déjà rédigé que nous vous proposons. Vous utilisez alors le service WhatsApp de WhatsApp Ireland Limited (groupe Meta), qui traite votre numéro de téléphone, votre nom et vos messages selon sa propre politique de confidentialité ; les données peuvent aussi être transférées aux États-Unis. Nous utilisons les messages uniquement pour vous répondre et traiter votre demande (art. 6, par. 1, let. b RGPD). WhatsApp est facultatif : vous pouvez toujours nous contacter par e-mail ou via le formulaire du site. Le site ne charge aucun script de WhatsApp : le bouton est un simple lien, qui ne s’ouvre que si vous le touchez.',
      en: 'You can also write to us on WhatsApp, using the button at the bottom left or, after sending a request, with the ready-made message we offer you. In that case you use the WhatsApp service of WhatsApp Ireland Limited (Meta group), which processes your phone number, your name and your messages under its own privacy policy; data may also be transferred to the United States. We use the messages only to reply to you and handle your request (Art. 6(1)(b) GDPR). WhatsApp is optional: you can always contact us by email or through the form on the website. The website loads no WhatsApp scripts: the button is a simple link that only opens if you tap it.'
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
      it: 'la memoria del browser (localStorage e sessionStorage), per conservare i prodotti della tua richiesta finché non la invii o la svuoti e, dopo l’invio, i dati per l’eventuale messaggio WhatsApp fino alla chiusura della scheda, la valuta rilevata, il fatto che l’animazione iniziale è già stata mostrata in questa sessione e che hai chiuso l’avviso sui cookie;',
      de: 'den Speicher Ihres Browsers (localStorage und sessionStorage), um die Produkte Ihrer Anfrage bis zum Senden oder Leeren zu behalten und nach dem Senden die Angaben für eine mögliche WhatsApp-Nachricht bis zum Schliessen des Tabs, ebenso die erkannte Währung, die Information, dass die Startanimation in dieser Sitzung bereits gezeigt wurde, und dass Sie den Cookie-Hinweis geschlossen haben;',
      fr: 'le stockage du navigateur (localStorage et sessionStorage), pour conserver les produits de votre demande jusqu’à son envoi ou sa suppression et, après l’envoi, les données pour un éventuel message WhatsApp jusqu’à la fermeture de l’onglet, la devise détectée, le fait que l’animation d’ouverture a déjà été affichée pendant la session et que vous avez fermé l’information sur les cookies ;',
      en: 'your browser’s storage (localStorage and sessionStorage), to keep the products in your request until you send or clear it and, after sending, the details for an optional WhatsApp message until you close the tab, the detected currency, whether the opening animation has already been shown in this session and whether you have closed the cookie notice;'
    },
    s5c: {
      it: 'il paese da cui ti colleghi, che il nostro hosting ricava dall’indirizzo IP, solo per proporti la valuta (CHF o EUR); questo dato non viene salvato;',
      de: 'das Land, aus dem Sie sich verbinden – von unserem Hosting aus der IP-Adresse abgeleitet –, nur um Ihnen die Währung (CHF oder EUR) vorzuschlagen; diese Angabe wird nicht gespeichert;',
      fr: 'le pays depuis lequel vous vous connectez, que notre hébergeur déduit de l’adresse IP, uniquement pour vous proposer la devise (CHF ou EUR) ; cette information n’est pas enregistrée ;',
      en: 'the country you connect from, which our hosting derives from your IP address, only to suggest the currency (CHF or EUR); this information is not stored;'
    },
    s5d: {
      it: 'caratteri tipografici di Google Fonts, una libreria di animazione da jsDelivr e le foto dei prodotti dallo spazio di archiviazione di Supabase: per scaricarli il tuo browser si collega ai loro server, che ricevono così il tuo indirizzo IP (art. 6, par. 1, lett. f GDPR: interesse a una presentazione uniforme e veloce del sito).',
      de: 'Schriften von Google Fonts, eine Animationsbibliothek von jsDelivr und die Produktfotos aus dem Speicher von Supabase: Zum Laden verbindet sich Ihr Browser mit deren Servern, die dabei Ihre IP-Adresse erhalten (Art. 6 Abs. 1 lit. f DSGVO: Interesse an einer einheitlichen und schnellen Darstellung der Website).',
      fr: 'des polices de Google Fonts, une bibliothèque d’animation de jsDelivr et les photos des produits depuis l’espace de stockage de Supabase : pour les télécharger, votre navigateur se connecte à leurs serveurs, qui reçoivent ainsi votre adresse IP (art. 6, par. 1, let. f RGPD : intérêt à un affichage uniforme et rapide du site).',
      en: 'fonts from Google Fonts, an animation library from jsDelivr and product photos from Supabase storage: to load them, your browser connects to their servers, which therefore receive your IP address (Art. 6(1)(f) GDPR: interest in a consistent and fast presentation of the website).'
    },
    s5more: {
      it: 'Nomi, finalità e durata di ciascuno strumento sono indicati nella',
      de: 'Name, Zweck und Speicherdauer jedes einzelnen Mittels finden Sie in der',
      fr: 'Le nom, la finalité et la durée de chaque outil sont indiqués dans la',
      en: 'The name, purpose and duration of each tool are listed in the'
    },
    cookieFull: { it: 'cookie policy', de: 'Cookie-Richtlinie', fr: 'politique en matière de cookies', en: 'cookie policy' },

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


  /* Cookie policy: elenca gli strumenti che il sito usa davvero
     (cookie sm_lang e sm_valuta, localStorage e sessionStorage, risorse
     esterne). Solo strumenti tecnici: per l'art. 122 del Codice privacy e
     le Linee guida del Garante del 10 giugno 2021 basta informare, non
     serve consenso; per questo l'avviso (pubblico/assets/cookie.js) è
     solo informativo. Se si aggiungono statistiche o pubblicità, vanno
     aggiornati questa pagina e l'avviso, che allora deve chiedere il consenso. */
  cookie: {
    ...COMUNI,
    title: {
      it: 'Cookie policy | Imperial Performance',
      de: 'Cookie-Richtlinie | Imperial Performance',
      fr: 'Politique en matière de cookies | Imperial Performance',
      en: 'Cookie policy | Imperial Performance'
    },
    description: {
      it: 'Cookie policy di Imperial Performance: il sito usa solo cookie e strumenti tecnici, nessun cookie di profilazione, statistica o pubblicità.',
      de: 'Cookie-Richtlinie von Imperial Performance: Die Website verwendet nur technisch notwendige Cookies – keine Cookies für Profiling, Statistik oder Werbung.',
      fr: 'Politique en matière de cookies d’Imperial Performance : le site utilise uniquement des cookies techniques, aucun cookie de profilage, de statistiques ou de publicité.',
      en: 'Imperial Performance cookie policy: the website only uses technical cookies – no profiling, analytics or advertising cookies.'
    },
    eyebrow: { it: 'Informazioni legali', de: 'Rechtliches', fr: 'Informations légales', en: 'Legal information' },
    heading: { it: 'Cookie policy', de: 'Cookie-Richtlinie', fr: 'Politique en matière de cookies', en: 'Cookie policy' },
    lead: {
      it: 'Questa pagina spiega quali cookie e strumenti simili usa il sito di Imperial Performance, a cosa servono e come puoi gestirli. In breve: usiamo solo strumenti tecnici, nessun cookie di profilazione, statistica o pubblicità.',
      de: 'Diese Seite erklärt, welche Cookies und ähnlichen Technologien die Website von Imperial Performance verwendet, wozu sie dienen und wie Sie sie verwalten können. Kurz gesagt: Wir setzen nur technisch notwendige Mittel ein – keine Cookies für Profiling, Statistik oder Werbung.',
      fr: 'Cette page explique quels cookies et technologies similaires le site d’Imperial Performance utilise, à quoi ils servent et comment les gérer. En bref : nous n’utilisons que des outils techniques, aucun cookie de profilage, de statistiques ou de publicité.',
      en: 'This page explains which cookies and similar technologies the Imperial Performance website uses, what they are for and how you can manage them. In short: we only use technical tools – no profiling, analytics or advertising cookies.'
    },

    c1h: { it: '1. Cosa sono i cookie', de: '1. Was sind Cookies?', fr: '1. Qu’est-ce qu’un cookie ?', en: '1. What are cookies?' },
    c1: {
      it: 'I cookie sono piccoli file di testo che un sito salva nel browser per ricordare alcune informazioni da una pagina all’altra o tra una visita e la successiva. Allo stesso modo funzionano localStorage e sessionStorage, due memorie del browser: le trattiamo come i cookie e le elenchiamo insieme a loro.',
      de: 'Cookies sind kleine Textdateien, die eine Website im Browser speichert, um sich bestimmte Informationen von Seite zu Seite oder bis zum nächsten Besuch zu merken. Ähnlich funktionieren localStorage und sessionStorage, zwei Speicherbereiche des Browsers: Wir behandeln sie wie Cookies und führen sie gemeinsam auf.',
      fr: 'Les cookies sont de petits fichiers texte qu’un site enregistre dans le navigateur pour mémoriser certaines informations d’une page à l’autre ou d’une visite à la suivante. Le localStorage et le sessionStorage, deux espaces de stockage du navigateur, fonctionnent de la même manière : nous les traitons comme des cookies et les présentons ensemble.',
      en: 'Cookies are small text files that a website stores in your browser to remember certain information from one page to the next or between visits. localStorage and sessionStorage, two storage areas of the browser, work in a similar way: we treat them like cookies and list them together.'
    },

    c2h: { it: '2. Cosa usiamo', de: '2. Was wir verwenden', fr: '2. Ce que nous utilisons', en: '2. What we use' },
    c2: {
      it: 'Tutti gli strumenti elencati sono tecnici e di prima parte: li imposta questo sito, servono solo a farlo funzionare come ti aspetti e non vengono usati per profilarti né condivisi con altri.',
      de: 'Alle aufgeführten Mittel sind technisch notwendig und werden von dieser Website selbst gesetzt. Sie dienen nur dazu, dass die Website wie erwartet funktioniert, und werden weder für Profiling verwendet noch an Dritte weitergegeben.',
      fr: 'Tous les outils listés sont techniques et internes : ils sont définis par ce site, servent uniquement à son bon fonctionnement et ne sont ni utilisés pour vous profiler ni partagés avec des tiers.',
      en: 'All the tools listed are technical and first-party: they are set by this website, are only used to make it work as you expect, and are neither used to profile you nor shared with anyone else.'
    },
    tableCap: {
      it: 'Cookie e memorie del browser usati dal sito',
      de: 'Von der Website verwendete Cookies und Browserspeicher',
      fr: 'Cookies et stockages du navigateur utilisés par le site',
      en: 'Cookies and browser storage used by the website'
    },
    thName: { it: 'Nome', de: 'Name', fr: 'Nom', en: 'Name' },
    thType: { it: 'Tipo', de: 'Art', fr: 'Type', en: 'Type' },
    thPurpose: { it: 'A cosa serve', de: 'Zweck', fr: 'Finalité', en: 'Purpose' },
    thDuration: { it: 'Durata', de: 'Speicherdauer', fr: 'Durée', en: 'Duration' },
    ckLang: {
      it: 'Ricorda la lingua che hai scelto dal selettore.',
      de: 'Speichert die Sprache, die Sie in der Sprachauswahl gewählt haben.',
      fr: 'Mémorise la langue choisie dans le sélecteur.',
      en: 'Remembers the language you picked in the language selector.'
    },
    ckCur: {
      it: 'Ricorda la valuta dei prezzi (CHF o EUR) che hai scelto.',
      de: 'Speichert die von Ihnen gewählte Preiswährung (CHF oder EUR).',
      fr: 'Mémorise la devise des prix choisie (CHF ou EUR).',
      en: 'Remembers the price currency you chose (CHF or EUR).'
    },
    ckReq: {
      it: 'Conserva i prodotti che aggiungi alla richiesta, finché non la invii o la svuoti.',
      de: 'Behält die Produkte, die Sie zur Anfrage hinzufügen, bis Sie sie senden oder leeren.',
      fr: 'Conserve les produits ajoutés à votre demande jusqu’à son envoi ou sa suppression.',
      en: 'Keeps the products you add to your request until you send or clear it.'
    },
    ckBanner: {
      it: 'Ricorda che hai chiuso l’avviso sui cookie, così non ricompare a ogni pagina.',
      de: 'Merkt sich, dass Sie den Cookie-Hinweis geschlossen haben, damit er nicht auf jeder Seite erscheint.',
      fr: 'Mémorise que vous avez fermé l’information sur les cookies, pour qu’elle ne réapparaisse pas sur chaque page.',
      en: 'Remembers that you closed the cookie notice, so it does not appear on every page.'
    },
    ckGeo: {
      it: 'Conserva la valuta proposta in base al paese da cui ti colleghi, per non ricalcolarla a ogni pagina.',
      de: 'Speichert die anhand Ihres Landes vorgeschlagene Währung, damit sie nicht auf jeder Seite neu ermittelt wird.',
      fr: 'Conserve la devise proposée selon le pays depuis lequel vous vous connectez, pour ne pas la recalculer à chaque page.',
      en: 'Keeps the currency suggested for the country you connect from, so it is not worked out again on every page.'
    },
    ckWa: {
      it: 'Dopo l’invio di una richiesta tiene prodotti, nome e messaggio per il pulsante «Invia anche su WhatsApp» della pagina di conferma, se scegli di usarlo.',
      de: 'Behält nach dem Senden einer Anfrage Produkte, Name und Nachricht für die Schaltfläche «Auch per WhatsApp senden» auf der Bestätigungsseite, falls Sie sie nutzen möchten.',
      fr: 'Après l’envoi d’une demande, conserve les produits, le nom et le message pour le bouton « Envoyer aussi sur WhatsApp » de la page de confirmation, si vous choisissez de l’utiliser.',
      en: 'After you send a request, keeps the products, your name and message for the “Also send on WhatsApp” button on the confirmation page, if you choose to use it.'
    },
    ckIntro: {
      it: 'Fa vedere l’animazione iniziale una sola volta per visita.',
      de: 'Sorgt dafür, dass die Startanimation nur einmal pro Besuch gezeigt wird.',
      fr: 'Permet de n’afficher l’animation d’ouverture qu’une fois par visite.',
      en: 'Makes sure the opening animation is only shown once per visit.'
    },
    d12m: { it: '12 mesi', de: '12 Monate', fr: '12 mois', en: '12 months' },
    dPersist: { it: 'Fino alla cancellazione', de: 'Bis zur Löschung', fr: 'Jusqu’à suppression', en: 'Until deleted' },
    dSession: { it: 'Fino alla chiusura della scheda', de: 'Bis zum Schliessen des Tabs', fr: 'Jusqu’à la fermeture de l’onglet', en: 'Until you close the tab' },
    c2b: {
      it: 'I due cookie vengono scritti solo quando scegli tu una lingua o una valuta. Chi accede al pannello riservato al personale (/admin) usa in più un dato tecnico di accesso (sm-admin-auth, in localStorage) che mantiene la sessione fino all’uscita: i visitatori del sito non lo ricevono.',
      de: 'Die beiden Cookies werden nur gesetzt, wenn Sie selbst eine Sprache oder Währung wählen. Wer sich im internen Bereich für Mitarbeitende (/admin) anmeldet, erhält zusätzlich einen technischen Anmeldeschlüssel (sm-admin-auth, im localStorage), der die Sitzung bis zur Abmeldung aufrechterhält; Besucher der Website erhalten ihn nicht.',
      fr: 'Les deux cookies ne sont écrits que lorsque vous choisissez vous-même une langue ou une devise. Les personnes qui se connectent à l’espace réservé au personnel (/admin) reçoivent en plus une donnée technique de connexion (sm-admin-auth, dans le localStorage) qui maintient la session jusqu’à la déconnexion ; les visiteurs du site ne la reçoivent pas.',
      en: 'The two cookies are only written when you choose a language or currency yourself. Anyone who signs in to the staff-only area (/admin) also gets a technical sign-in token (sm-admin-auth, in localStorage) that keeps the session open until they sign out; website visitors never receive it.'
    },

    c3h: {
      it: '3. Niente statistiche, pubblicità o profilazione',
      de: '3. Keine Statistik, Werbung oder Profilbildung',
      fr: '3. Ni statistiques, ni publicité, ni profilage',
      en: '3. No analytics, advertising or profiling'
    },
    c3: {
      it: 'Non usiamo Google Analytics né altri strumenti di statistica, pixel pubblicitari, pulsanti dei social network che tracciano o cookie di profilazione. Per questo l’avviso che compare alla prima visita è solo informativo: non c’è nulla da accettare o rifiutare.',
      de: 'Wir verwenden weder Google Analytics noch andere Statistikwerkzeuge, Werbepixel, trackende Social-Media-Schaltflächen oder Cookies zur Profilbildung. Deshalb ist der Hinweis beim ersten Besuch rein informativ: Es gibt nichts zu akzeptieren oder abzulehnen.',
      fr: 'Nous n’utilisons ni Google Analytics ni aucun autre outil de statistiques, pixel publicitaire, bouton de réseau social traceur ou cookie de profilage. C’est pourquoi l’information affichée lors de la première visite est purement informative : il n’y a rien à accepter ni à refuser.',
      en: 'We do not use Google Analytics or any other analytics tool, advertising pixels, tracking social media buttons or profiling cookies. That is why the notice shown on your first visit is for information only: there is nothing to accept or reject.'
    },

    c4h: { it: '4. Risorse di terze parti', de: '4. Inhalte von Drittanbietern', fr: '4. Ressources de tiers', en: '4. Third-party resources' },
    c4: {
      it: 'Per mostrare il sito il tuo browser scarica alcuni file da server esterni, che ricevono così il tuo indirizzo IP e i dati tecnici della richiesta (ad esempio tipo di browser e sistema operativo):',
      de: 'Zur Darstellung der Website lädt Ihr Browser einige Dateien von externen Servern, die dabei Ihre IP-Adresse und technische Angaben zur Anfrage erhalten (z. B. Browsertyp und Betriebssystem):',
      fr: 'Pour afficher le site, votre navigateur télécharge certains fichiers depuis des serveurs externes, qui reçoivent ainsi votre adresse IP et les données techniques de la requête (par exemple le type de navigateur et le système d’exploitation) :',
      en: 'To display the website, your browser downloads some files from external servers, which therefore receive your IP address and technical details of the request (for example browser type and operating system):'
    },
    c4a: {
      it: 'Google Fonts (Google Ireland Ltd.): i caratteri tipografici delle pagine;',
      de: 'Google Fonts (Google Ireland Ltd.): die Schriften der Seiten;',
      fr: 'Google Fonts (Google Ireland Ltd.) : les polices des pages ;',
      en: 'Google Fonts (Google Ireland Ltd.): the fonts used on the pages;'
    },
    c4b: {
      it: 'jsDelivr: la libreria che anima la home (GSAP);',
      de: 'jsDelivr: die Bibliothek für die Animationen der Startseite (GSAP);',
      fr: 'jsDelivr : la bibliothèque qui anime la page d’accueil (GSAP) ;',
      en: 'jsDelivr: the library that animates the home page (GSAP);'
    },
    c4c: {
      it: 'Supabase: le foto dei prodotti del catalogo;',
      de: 'Supabase: die Fotos der Katalogprodukte;',
      fr: 'Supabase : les photos des produits du catalogue ;',
      en: 'Supabase: the photos of catalogue products;'
    },
    c4d: {
      it: 'Cloudflare Turnstile, quando è attivo: il controllo anti-spam del modulo di richiesta, una misura di sicurezza tecnica.',
      de: 'Cloudflare Turnstile, sofern aktiv: die Spam-Prüfung des Anfrageformulars, eine technische Sicherheitsmassnahme.',
      fr: 'Cloudflare Turnstile, lorsqu’il est activé : le contrôle anti-spam du formulaire de demande, une mesure de sécurité technique.',
      en: 'Cloudflare Turnstile, when enabled: the anti-spam check on the request form, a technical security measure.'
    },
    c4e: {
      it: 'Google Fonts, jsDelivr e Supabase non salvano cookie nel tuo browser. I link alla mappa nella sezione Contatti aprono Google Maps solo se li clicchi: da quel momento valgono le regole sulla privacy e sui cookie di Google.',
      de: 'Google Fonts, jsDelivr und Supabase speichern keine Cookies in Ihrem Browser. Die Kartenlinks im Kontaktbereich öffnen Google Maps nur, wenn Sie darauf klicken; ab dann gelten die Datenschutz- und Cookie-Regeln von Google.',
      fr: 'Google Fonts, jsDelivr et Supabase n’enregistrent aucun cookie dans votre navigateur. Les liens vers la carte dans la section Contact n’ouvrent Google Maps que si vous cliquez dessus ; ce sont alors les règles de Google en matière de confidentialité et de cookies qui s’appliquent.',
      en: 'Google Fonts, jsDelivr and Supabase do not store any cookies in your browser. The map links in the Contact section only open Google Maps if you click them; from then on, Google’s privacy and cookie rules apply.'
    },

    c5h: { it: '5. Base giuridica', de: '5. Rechtsgrundlage', fr: '5. Base juridique', en: '5. Legal basis' },
    c5: {
      it: 'Per i cookie e gli strumenti tecnici non serve il consenso: lo prevedono l’art. 122 del Codice in materia di protezione dei dati personali (D.Lgs. 196/2003) e le Linee guida del Garante privacy del 10 giugno 2021. Il trattamento si basa sul nostro legittimo interesse a far funzionare il sito (art. 6, par. 1, lett. f GDPR). Se in futuro useremo strumenti che richiedono il consenso, te lo chiederemo prima di attivarli e aggiorneremo questa pagina.',
      de: 'Für technisch notwendige Cookies und Mittel ist keine Einwilligung erforderlich (Art. 122 des italienischen Datenschutzgesetzes, D.Lgs. 196/2003, und Leitlinien der italienischen Datenschutzbehörde vom 10. Juni 2021). Die Verarbeitung beruht auf unserem berechtigten Interesse am Betrieb der Website (Art. 6 Abs. 1 lit. f DSGVO). Sollten wir künftig Mittel einsetzen, die eine Einwilligung erfordern, holen wir diese vorher ein und aktualisieren diese Seite.',
      fr: 'Les cookies et outils techniques ne nécessitent pas de consentement : c’est ce que prévoient l’art. 122 du Code italien de la protection des données (D.Lgs. 196/2003) et les lignes directrices de l’autorité italienne de protection des données du 10 juin 2021. Le traitement repose sur notre intérêt légitime au fonctionnement du site (art. 6, par. 1, let. f RGPD). Si nous utilisons à l’avenir des outils nécessitant un consentement, nous vous le demanderons avant de les activer et mettrons cette page à jour.',
      en: 'Technical cookies and tools do not require consent: this is provided for by Article 122 of the Italian Data Protection Code (Legislative Decree 196/2003) and by the Italian Data Protection Authority’s guidelines of 10 June 2021. The processing is based on our legitimate interest in running the website (Art. 6(1)(f) GDPR). If we ever use tools that require consent, we will ask for it before switching them on and will update this page.'
    },

    c6h: { it: '6. Come gestirli', de: '6. So verwalten Sie Cookies', fr: '6. Comment les gérer', en: '6. How to manage them' },
    c6: {
      it: 'Puoi cancellare in qualsiasi momento i cookie e la memoria del sito dalle impostazioni del browser, alla voce dedicata a privacy, cookie o dati dei siti, e puoi anche bloccarli. Il sito resta consultabile, ma non ricorderà lingua, valuta e prodotti della richiesta, e l’avviso sui cookie ricomparirà.',
      de: 'Sie können Cookies und den Speicher der Website jederzeit in den Einstellungen Ihres Browsers löschen – im Bereich Datenschutz, Cookies oder Website-Daten – und sie auch blockieren. Die Website bleibt nutzbar, merkt sich dann aber Sprache, Währung und die Produkte Ihrer Anfrage nicht mehr, und der Cookie-Hinweis erscheint erneut.',
      fr: 'Vous pouvez à tout moment supprimer les cookies et les données du site dans les paramètres de votre navigateur, à la rubrique consacrée à la confidentialité, aux cookies ou aux données de sites, et vous pouvez aussi les bloquer. Le site reste consultable, mais il ne mémorisera plus la langue, la devise ni les produits de votre demande, et l’information sur les cookies réapparaîtra.',
      en: 'You can delete cookies and the website’s stored data at any time in your browser settings, under privacy, cookies or site data, and you can also block them. The website will still work, but it will no longer remember your language, currency or the products in your request, and the cookie notice will appear again.'
    },

    c7h: { it: '7. Titolare e contatti', de: '7. Verantwortlicher und Kontakt', fr: '7. Responsable et contact', en: '7. Controller and contact' },
    c7: {
      it: 'Titolare del trattamento è Imperial Performance di Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italia. Per qualsiasi domanda scrivici a',
      de: 'Verantwortlich ist Imperial Performance, Inhaber Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italien. Bei Fragen schreiben Sie uns an',
      fr: 'Le responsable du traitement est Imperial Performance, entreprise de Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italie. Pour toute question, écrivez-nous à',
      en: 'The controller is Imperial Performance, owned by Sandro Simeone, Via Cannata 53, 88069 Stalettì (CZ), Italy. If you have any questions, write to us at'
    },
    c7b: {
      it: 'Trovi tutti i dettagli sul trattamento dei dati e sui tuoi diritti nella nostra',
      de: 'Alle Einzelheiten zur Datenverarbeitung und zu Ihren Rechten finden Sie in unserer',
      fr: 'Vous trouverez tous les détails sur le traitement des données et vos droits dans notre',
      en: 'You will find full details about data processing and your rights in our'
    },
    updated: { it: 'Ultimo aggiornamento: dicembre 2026.', de: 'Stand: Dezember 2026.', fr: 'Dernière mise à jour : décembre 2026.', en: 'Last updated: December 2026.' }
  },

  /* Termini e condizioni: le regole commerciali vengono dalle AGB di
     imperial-performance.com (spedizione in Italia e Svizzera, bonifico,
     PayPal e contanti al ritiro, prova dei cerchi, officine partner,
     riserva di proprietà, legge italiana e foro di Catanzaro). Adattate
     al sito a richiesta (il contratto nasce dal preventivo) e alle norme
     inderogabili: per i consumatori recesso di 14 giorni (artt. 52 ss.
     Codice del Consumo) invece dei 5 giorni delle AGB, che restano per i
     professionisti; garanzia legale di 24 mesi (artt. 128 ss.); niente
     esclusioni di responsabilità per dolo o colpa grave. */
  termini: {
    ...COMUNI,
    title: {
      it: 'Termini e condizioni | Imperial Performance',
      de: 'Allgemeine Geschäftsbedingungen (AGB) | Imperial Performance',
      fr: 'Conditions générales de vente | Imperial Performance',
      en: 'Terms and conditions | Imperial Performance'
    },
    description: {
      it: 'Termini e condizioni di vendita di Imperial Performance: richieste e preventivi, prezzi, pagamento, spedizione in Italia e Svizzera, recesso e garanzia.',
      de: 'Allgemeine Geschäftsbedingungen von Imperial Performance: Anfragen und Angebote, Preise, Zahlung, Versand nach Italien und in die Schweiz, Widerruf und Gewährleistung.',
      fr: 'Conditions générales de vente d’Imperial Performance : demandes et devis, prix, paiement, livraison en Italie et en Suisse, rétractation et garantie.',
      en: 'Imperial Performance terms and conditions of sale: requests and quotes, prices, payment, delivery to Italy and Switzerland, withdrawal and warranty.'
    },
    eyebrow: { it: 'Informazioni legali', de: 'Rechtliches', fr: 'Informations légales', en: 'Legal information' },
    heading: { it: 'Termini e condizioni', de: 'Allgemeine Geschäftsbedingungen', fr: 'Conditions générales de vente', en: 'Terms and conditions' },
    lead: {
      it: 'Queste condizioni regolano l’uso del sito e le vendite di Imperial Performance. Leggile prima di accettare un preventivo: quando lo accetti, valgono per il tuo acquisto.',
      de: 'Diese Bedingungen regeln die Nutzung der Website und die Verkäufe von Imperial Performance. Bitte lesen Sie sie, bevor Sie ein Angebot annehmen: Mit der Annahme gelten sie für Ihren Kauf.',
      fr: 'Les présentes conditions régissent l’utilisation du site et les ventes d’Imperial Performance. Lisez-les avant d’accepter un devis : dès que vous l’acceptez, elles s’appliquent à votre achat.',
      en: 'These terms govern the use of the website and sales by Imperial Performance. Please read them before accepting a quote: once you accept it, they apply to your purchase.'
    },

    t1h: { it: '1. Ambito di applicazione', de: '1. Geltungsbereich', fr: '1. Champ d’application', en: '1. Scope' },
    t1: {
      it: 'Le presenti condizioni si applicano ai contratti di vendita tra Imperial Performance (di seguito «venditore») e i suoi clienti, conclusi dopo una richiesta inviata dal sito, via email, per telefono o di persona. Condizioni diverse del cliente valgono solo se le accettiamo per iscritto. È «consumatore» chi acquista per scopi estranei alla propria attività imprenditoriale, commerciale, artigianale o professionale; gli altri clienti sono «professionisti».',
      de: 'Diese Bedingungen gelten für Kaufverträge zwischen Imperial Performance (nachfolgend «Verkäufer») und seinen Kunden, die nach einer Anfrage über die Website, per E-Mail, telefonisch oder persönlich geschlossen werden. Abweichende Bedingungen des Kunden gelten nur, wenn wir ihnen schriftlich zustimmen. «Verbraucher» ist, wer zu Zwecken kauft, die nicht seiner gewerblichen oder beruflichen Tätigkeit zuzurechnen sind; alle anderen Kunden sind «Unternehmer».',
      fr: 'Les présentes conditions s’appliquent aux contrats de vente conclus entre Imperial Performance (ci-après le « vendeur ») et ses clients à la suite d’une demande envoyée depuis le site, par e-mail, par téléphone ou en personne. Les conditions divergentes du client ne s’appliquent que si nous les acceptons par écrit. Est « consommateur » toute personne qui achète à des fins étrangères à son activité commerciale, industrielle, artisanale ou libérale ; les autres clients sont des « professionnels ».',
      en: 'These terms apply to sales contracts between Imperial Performance (the “seller”) and its customers that are concluded after a request sent through the website, by email, by phone or in person. Any different terms of the customer only apply if we accept them in writing. A “consumer” is anyone who buys for purposes outside their trade, business, craft or profession; all other customers are “business customers”.'
    },

    t2h: { it: '2. Il sito e le richieste', de: '2. Website und Anfragen', fr: '2. Le site et les demandes', en: '2. The website and requests' },
    t2: {
      it: 'Il sito è un catalogo: descrizioni, prezzi e disponibilità servono a presentare i prodotti e non costituiscono un’offerta vincolante. Dal catalogo puoi inviarci una richiesta per uno o più prodotti: è gratuita, non è un ordine e non ti impegna. Ti rispondiamo via email con disponibilità, compatibilità con il tuo veicolo, prezzo finale e spese di spedizione. Sul sito non si effettuano ordini né pagamenti.',
      de: 'Die Website ist ein Katalog: Beschreibungen, Preise und Verfügbarkeiten dienen der Präsentation der Produkte und stellen kein verbindliches Angebot dar. Über den Katalog können Sie uns eine Anfrage zu einem oder mehreren Produkten senden; sie ist kostenlos, keine Bestellung und unverbindlich. Wir antworten per E-Mail mit Verfügbarkeit, Kompatibilität mit Ihrem Fahrzeug, Endpreis und Versandkosten. Auf der Website werden weder Bestellungen noch Zahlungen abgewickelt.',
      fr: 'Le site est un catalogue : les descriptions, prix et disponibilités servent à présenter les produits et ne constituent pas une offre ferme. Depuis le catalogue, vous pouvez nous envoyer une demande pour un ou plusieurs produits : elle est gratuite, ce n’est pas une commande et elle ne vous engage à rien. Nous vous répondons par e-mail avec la disponibilité, la compatibilité avec votre véhicule, le prix final et les frais de livraison. Aucune commande ni aucun paiement n’a lieu sur le site.',
      en: 'The website is a catalogue: descriptions, prices and availability are there to present the products and are not a binding offer. From the catalogue you can send us a request for one or more products: it is free, it is not an order and it does not commit you to anything. We reply by email with availability, compatibility with your vehicle, the final price and delivery costs. No orders or payments are made on the website.'
    },

    t3h: { it: '3. Conclusione del contratto', de: '3. Vertragsschluss', fr: '3. Conclusion du contrat', en: '3. Conclusion of the contract' },
    t3: {
      it: 'Il contratto si conclude quando accetti il nostro preventivo scritto e noi ti confermiamo l’ordine, oppure quando consegniamo o spediamo la merce. Il preventivo indica il prodotto, il prezzo totale comprensivo di imposte, le spese di consegna, le modalità di pagamento, i tempi di consegna e, per i consumatori, le informazioni sul diritto di recesso. La conferma ti arriva via email.',
      de: 'Der Vertrag kommt zustande, wenn Sie unser schriftliches Angebot annehmen und wir Ihnen die Bestellung bestätigen oder wenn wir die Ware übergeben oder versenden. Das Angebot nennt das Produkt, den Gesamtpreis einschliesslich Steuern, die Lieferkosten, die Zahlungsarten, die Lieferfrist und für Verbraucher die Informationen zum Widerrufsrecht. Die Bestätigung erhalten Sie per E-Mail.',
      fr: 'Le contrat est conclu lorsque vous acceptez notre devis écrit et que nous vous confirmons la commande, ou lorsque nous remettons ou expédions la marchandise. Le devis indique le produit, le prix total toutes taxes comprises, les frais de livraison, les modes de paiement, le délai de livraison et, pour les consommateurs, les informations sur le droit de rétractation. La confirmation vous est envoyée par e-mail.',
      en: 'The contract is concluded when you accept our written quote and we confirm the order, or when we hand over or ship the goods. The quote states the product, the total price including taxes, delivery costs, payment methods, delivery time and, for consumers, the information on the right of withdrawal. You receive the confirmation by email.'
    },

    t4h: { it: '4. Prezzi', de: '4. Preise', fr: '4. Prix', en: '4. Prices' },
    t4: {
      it: 'I prezzi sono indicati in euro o in franchi svizzeri e quelli mostrati sul sito sono comprensivi di IVA. Quando un prezzo è mostrato in una valuta diversa da quella del listino, è convertito al cambio di riferimento della Banca centrale europea, aggiornato ogni giorno lavorativo: in quel caso è indicativo. L’importo dovuto è sempre quello del preventivo che accetti. Se un prezzo o una descrizione contengono un errore evidente, lo correggiamo prima della conclusione del contratto.',
      de: 'Die Preise werden in Euro oder Schweizer Franken angegeben; die auf der Website angezeigten Preise verstehen sich inklusive MWST. Wird ein Preis in einer anderen Währung als der des Listenpreises angezeigt, ist er zum Referenzkurs der Europäischen Zentralbank umgerechnet, der an jedem Arbeitstag aktualisiert wird, und daher unverbindlich. Massgebend ist immer der Betrag des Angebots, das Sie annehmen. Enthält ein Preis oder eine Beschreibung einen offensichtlichen Fehler, korrigieren wir ihn vor Vertragsschluss.',
      fr: 'Les prix sont indiqués en euros ou en francs suisses ; ceux affichés sur le site s’entendent TVA comprise. Lorsqu’un prix est affiché dans une autre devise que celle du tarif, il est converti au taux de référence de la Banque centrale européenne, mis à jour chaque jour ouvrable : il est alors indicatif. Le montant dû est toujours celui du devis que vous acceptez. Si un prix ou une description contient une erreur manifeste, nous la corrigeons avant la conclusion du contrat.',
      en: 'Prices are shown in euros or Swiss francs, and those shown on the website include VAT. When a price is shown in a currency other than that of the price list, it is converted at the European Central Bank reference rate, updated every working day, and is therefore indicative. The amount due is always the one in the quote you accept. If a price or description contains an obvious error, we correct it before the contract is concluded.'
    },

    t5h: { it: '5. Prodotti e compatibilità', de: '5. Produkte und Kompatibilität', fr: '5. Produits et compatibilité', en: '5. Products and compatibility' },
    t5a: {
      it: 'Vendiamo componenti e accessori per auto, tra cui cerchi e assetti, destinati all’uso privato o alle competizioni. Prima dell’acquisto devi verificare che il prodotto sia compatibile con il tuo veicolo (ad esempio misure, offset, foratura, foro centrale e carico ammesso): ti aiutiamo volentieri se ci indichi i dati del veicolo.',
      de: 'Wir verkaufen Teile und Zubehör für Autos, darunter Felgen und Fahrwerke, für den privaten Gebrauch oder den Motorsport. Vor dem Kauf müssen Sie prüfen, ob das Produkt mit Ihrem Fahrzeug kompatibel ist (z. B. Grösse, Einpresstiefe, Lochkreis, Mittenbohrung und zulässige Traglast); wir helfen Ihnen gerne, wenn Sie uns die Fahrzeugdaten nennen.',
      fr: 'Nous vendons des pièces et accessoires automobiles, notamment des jantes et des suspensions, destinés à un usage privé ou à la compétition. Avant l’achat, vous devez vérifier que le produit est compatible avec votre véhicule (par exemple dimensions, déport, entraxe, alésage central et charge admissible) : nous vous aidons volontiers si vous nous indiquez les données du véhicule.',
      en: 'We sell car parts and accessories, including wheels and suspension, intended for private use or motorsport. Before buying, you must check that the product is compatible with your vehicle (for example size, offset, bolt pattern, centre bore and permitted load): we are happy to help if you send us your vehicle details.'
    },
    t5b: {
      it: 'Per circolare su strada alcuni prodotti possono richiedere omologazione, collaudo o l’aggiornamento della carta di circolazione; i prodotti destinati alle sole competizioni non sono omologati per l’uso stradale. Spetta al cliente rispettare le norme del proprio Paese. Le foto sono indicative: colori e finiture possono apparire leggermente diversi a seconda dello schermo.',
      de: 'Für den Strassenverkehr können einzelne Produkte eine Typengenehmigung, eine Prüfung oder eine Eintragung in die Fahrzeugpapiere erfordern; reine Motorsportprodukte sind für den Strassenverkehr nicht zugelassen. Die Einhaltung der Vorschriften des jeweiligen Landes liegt beim Kunden. Die Fotos sind unverbindlich: Farben und Oberflächen können je nach Bildschirm leicht abweichen.',
      fr: 'Pour circuler sur route, certains produits peuvent nécessiter une homologation, un contrôle technique ou une mise à jour du certificat d’immatriculation ; les produits destinés uniquement à la compétition ne sont pas homologués pour la route. Il appartient au client de respecter les règles de son pays. Les photos sont indicatives : les couleurs et finitions peuvent sembler légèrement différentes selon l’écran.',
      en: 'For road use, some products may require type approval, an inspection or an update of the vehicle registration document; products intended for motorsport only are not approved for road use. It is the customer’s responsibility to comply with the rules of their country. Photos are indicative: colours and finishes may look slightly different depending on your screen.'
    },

    t6h: { it: '6. Pagamento', de: '6. Zahlung', fr: '6. Paiement', en: '6. Payment' },
    t6: {
      it: 'Accettiamo bonifico bancario anticipato, PayPal e pagamento in contanti al ritiro, nei limiti previsti dalla legge. Salvo diverso accordo nel preventivo, spediamo la merce dopo aver ricevuto il pagamento.',
      de: 'Wir akzeptieren Vorauskasse per Banküberweisung, PayPal und Barzahlung bei Abholung im gesetzlich zulässigen Rahmen. Sofern im Angebot nichts anderes vereinbart ist, versenden wir die Ware nach Zahlungseingang.',
      fr: 'Nous acceptons le virement bancaire anticipé, PayPal et le paiement en espèces au retrait, dans les limites prévues par la loi. Sauf accord contraire dans le devis, nous expédions la marchandise après réception du paiement.',
      en: 'We accept advance bank transfer, PayPal and cash payment on collection, within the limits set by law. Unless otherwise agreed in the quote, we ship the goods once we have received payment.'
    },

    t7h: { it: '7. Consegna e spedizione', de: '7. Lieferung und Versand', fr: '7. Livraison et expédition', en: '7. Delivery and shipping' },
    t7a: {
      it: 'Spediamo in Italia e in Svizzera; su appuntamento puoi anche ritirare la merce da noi a Stalettì. Le spese di spedizione sono indicate nel preventivo. I tempi di consegna sono indicativi, salvo che li confermiamo per iscritto come vincolanti; per i consumatori, se non è stato concordato un termine, la consegna avviene entro 30 giorni dalla conclusione del contratto (art. 61 del Codice del Consumo).',
      de: 'Wir liefern nach Italien und in die Schweiz; nach Vereinbarung können Sie die Ware auch bei uns in Stalettì abholen. Die Versandkosten stehen im Angebot. Lieferfristen sind unverbindlich, sofern wir sie nicht schriftlich als verbindlich bestätigen; für Verbraucher erfolgt die Lieferung, wenn keine Frist vereinbart wurde, innerhalb von 30 Tagen nach Vertragsschluss (Art. 61 des italienischen Verbrauchergesetzbuchs, Codice del Consumo).',
      fr: 'Nous livrons en Italie et en Suisse ; sur rendez-vous, vous pouvez aussi retirer la marchandise chez nous à Stalettì. Les frais de livraison figurent dans le devis. Les délais de livraison sont indicatifs, sauf si nous les confirmons par écrit comme fermes ; pour les consommateurs, à défaut de délai convenu, la livraison a lieu dans les 30 jours suivant la conclusion du contrat (art. 61 du Code italien de la consommation).',
      en: 'We deliver to Italy and Switzerland; by appointment you can also collect the goods from us in Stalettì. Delivery costs are stated in the quote. Delivery times are indicative unless we confirm them in writing as binding; for consumers, if no deadline has been agreed, delivery takes place within 30 days of the conclusion of the contract (Art. 61 of the Italian Consumer Code).'
    },
    t7b: {
      it: 'Per le spedizioni in Svizzera possono essere dovuti dazi, IVA all’importazione e spese di sdoganamento, a carico del cliente salvo diverso accordo nel preventivo. Al ricevimento controlla l’imballo: se è danneggiato, accetta la consegna con riserva sul documento del corriere e avvisaci subito. Per i consumatori il rischio di perdita o danneggiamento passa al momento della consegna.',
      de: 'Bei Lieferungen in die Schweiz können Zölle, Einfuhrmehrwertsteuer und Verzollungsgebühren anfallen; sie gehen zulasten des Kunden, sofern im Angebot nichts anderes vereinbart ist. Prüfen Sie die Verpackung bei Erhalt: Ist sie beschädigt, nehmen Sie die Sendung nur unter Vorbehalt auf dem Beleg des Transportunternehmens an und informieren Sie uns sofort. Für Verbraucher geht die Gefahr des Verlusts oder der Beschädigung mit der Übergabe über.',
      fr: 'Pour les livraisons en Suisse, des droits de douane, la TVA à l’importation et des frais de dédouanement peuvent être dus ; ils sont à la charge du client, sauf accord contraire dans le devis. À la réception, vérifiez l’emballage : s’il est endommagé, acceptez la livraison sous réserve sur le document du transporteur et prévenez-nous immédiatement. Pour les consommateurs, le risque de perte ou de dommage est transféré au moment de la livraison.',
      en: 'For deliveries to Switzerland, customs duties, import VAT and clearance fees may apply; they are paid by the customer unless otherwise agreed in the quote. Check the packaging on receipt: if it is damaged, accept the delivery only with a reservation noted on the carrier’s document and let us know straight away. For consumers, the risk of loss or damage passes on delivery.'
    },

    t8h: { it: '8. Diritto di recesso per i consumatori', de: '8. Widerrufsrecht für Verbraucher', fr: '8. Droit de rétractation des consommateurs', en: '8. Right of withdrawal for consumers' },
    t8a: {
      it: 'Se sei un consumatore e hai concluso il contratto a distanza (ad esempio via email o per telefono), puoi recedere entro 14 giorni senza indicarne il motivo (artt. 52 e seguenti del Codice del Consumo). Il termine decorre dal giorno in cui tu, o una persona da te indicata diversa dal corriere, ricevi la merce; se l’ordine comprende più beni consegnati separatamente, dal giorno dell’ultima consegna.',
      de: 'Wenn Sie Verbraucher sind und den Vertrag im Fernabsatz geschlossen haben (z. B. per E-Mail oder Telefon), können Sie ihn binnen 14 Tagen ohne Angabe von Gründen widerrufen (Art. 52 ff. des italienischen Verbrauchergesetzbuchs). Die Frist beginnt an dem Tag, an dem Sie oder eine von Ihnen benannte Person, die nicht der Beförderer ist, die Ware erhalten; umfasst die Bestellung mehrere getrennt gelieferte Waren, ab dem Tag der letzten Lieferung.',
      fr: 'Si vous êtes consommateur et avez conclu le contrat à distance (par exemple par e-mail ou par téléphone), vous pouvez vous rétracter dans un délai de 14 jours sans avoir à motiver votre décision (art. 52 et suivants du Code italien de la consommation). Le délai court à compter du jour où vous-même, ou une personne que vous désignez autre que le transporteur, recevez la marchandise ; si la commande comprend plusieurs biens livrés séparément, à compter du jour de la dernière livraison.',
      en: 'If you are a consumer and concluded the contract at a distance (for example by email or phone), you can withdraw within 14 days without giving any reason (Art. 52 et seq. of the Italian Consumer Code). The period starts on the day you, or a person you name other than the carrier, receive the goods; if the order includes several goods delivered separately, from the day of the last delivery.'
    },
    t8b: {
      it: 'Per recedere inviaci, prima della scadenza, una dichiarazione esplicita via email all’indirizzo indicato in questa pagina; puoi usare il modulo qui sotto, ma non è obbligatorio. Restituisci poi la merce entro 14 giorni dalla comunicazione; i costi diretti della restituzione sono a tuo carico.',
      de: 'Um zu widerrufen, senden Sie uns vor Fristablauf eine eindeutige Erklärung per E-Mail an die auf dieser Seite angegebene Adresse; Sie können das untenstehende Formular verwenden, müssen es aber nicht. Senden Sie die Ware danach innerhalb von 14 Tagen nach Ihrer Mitteilung zurück; die unmittelbaren Kosten der Rücksendung tragen Sie.',
      fr: 'Pour vous rétracter, envoyez-nous avant l’expiration du délai une déclaration explicite par e-mail à l’adresse indiquée sur cette page ; vous pouvez utiliser le formulaire ci-dessous, mais ce n’est pas obligatoire. Renvoyez ensuite la marchandise dans les 14 jours suivant votre communication ; les frais directs de renvoi sont à votre charge.',
      en: 'To withdraw, send us a clear statement by email to the address on this page before the period expires; you can use the form below, but you do not have to. Then return the goods within 14 days of your notice; you bear the direct cost of returning them.'
    },
    t8c: {
      it: 'Entro 14 giorni dal ricevimento della tua comunicazione ti rimborsiamo tutti i pagamenti ricevuti, comprese le spese di consegna standard, con lo stesso mezzo di pagamento che hai usato, salvo diverso accordo. Possiamo trattenere il rimborso finché non riceviamo la merce o la prova della sua spedizione.',
      de: 'Innerhalb von 14 Tagen nach Eingang Ihrer Mitteilung erstatten wir Ihnen alle erhaltenen Zahlungen einschliesslich der Standardlieferkosten, mit demselben Zahlungsmittel, das Sie verwendet haben, sofern nichts anderes vereinbart ist. Wir können die Rückzahlung verweigern, bis wir die Ware zurückerhalten haben oder Sie den Nachweis der Rücksendung erbracht haben.',
      fr: 'Dans les 14 jours suivant la réception de votre communication, nous vous remboursons tous les paiements reçus, y compris les frais de livraison standard, avec le même moyen de paiement que celui utilisé, sauf accord contraire. Nous pouvons différer le remboursement jusqu’à la réception de la marchandise ou de la preuve de son expédition.',
      en: 'Within 14 days of receiving your notice, we refund all payments received, including standard delivery costs, using the same payment method you used, unless otherwise agreed. We may withhold the refund until we have received the goods back or proof that you have sent them.'
    },
    t8d: {
      it: 'Rispondi soltanto della diminuzione di valore dovuta a una manipolazione diversa da quella necessaria per verificare natura, caratteristiche e funzionamento del prodotto: per esempio, cerchi montati con gli pneumatici, usati su strada o danneggiati possono essere rimborsati per un importo ridotto.',
      de: 'Sie haften nur für einen Wertverlust, der auf einen Umgang mit der Ware zurückzuführen ist, der zur Prüfung der Beschaffenheit, Eigenschaften und Funktionsweise nicht notwendig war: Felgen, die mit Reifen montiert, gefahren oder beschädigt wurden, können zum Beispiel nur zu einem geringeren Betrag erstattet werden.',
      fr: 'Vous n’êtes responsable que de la dépréciation résultant de manipulations autres que celles nécessaires pour établir la nature, les caractéristiques et le bon fonctionnement du produit : par exemple, des jantes montées avec des pneus, utilisées sur route ou endommagées peuvent être remboursées pour un montant réduit.',
      en: 'You are only liable for any loss in value resulting from handling the goods beyond what is needed to establish their nature, characteristics and functioning: for example, wheels that have been fitted with tyres, driven on or damaged may be refunded at a reduced amount.'
    },
    t8e: {
      it: 'Il recesso è escluso per i beni confezionati su misura o chiaramente personalizzati, come i cerchi prodotti, forati o verniciati su tua richiesta (art. 59 del Codice del Consumo).',
      de: 'Das Widerrufsrecht besteht nicht bei Waren, die nach Kundenspezifikation angefertigt oder eindeutig auf persönliche Bedürfnisse zugeschnitten sind, etwa Felgen, die auf Ihren Wunsch gefertigt, gebohrt oder lackiert werden (Art. 59 des italienischen Verbrauchergesetzbuchs).',
      fr: 'Le droit de rétractation ne s’applique pas aux biens confectionnés selon vos spécifications ou nettement personnalisés, comme les jantes fabriquées, percées ou peintes à votre demande (art. 59 du Code italien de la consommation).',
      en: 'The right of withdrawal does not apply to goods made to your specifications or clearly personalised, such as wheels manufactured, drilled or painted at your request (Art. 59 of the Italian Consumer Code).'
    },

    fH: { it: 'Modulo di recesso tipo', de: 'Muster-Widerrufsformular', fr: 'Formulaire de rétractation type', en: 'Model withdrawal form' },
    fIntro: {
      it: 'Compila e invia questo modulo solo se desideri recedere dal contratto.',
      de: 'Wenn Sie den Vertrag widerrufen wollen, füllen Sie dieses Formular aus und senden Sie es zurück.',
      fr: 'Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.',
      en: 'Complete and return this form only if you wish to withdraw from the contract.'
    },
    fTo: { it: 'Destinatario:', de: 'An:', fr: 'À l’attention de :', en: 'To:' },
    f1: {
      it: 'Con la presente io/noi (*) notifichiamo il recesso dal mio/nostro (*) contratto di vendita dei seguenti beni:',
      de: 'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren:',
      fr: 'Je/Nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la vente du bien (*) ci-dessous :',
      en: 'I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract of sale of the following goods:'
    },
    f2: { it: 'Ordinato il (*) / ricevuto il (*):', de: 'Bestellt am (*) / erhalten am (*):', fr: 'Commandé le (*) / reçu le (*) :', en: 'Ordered on (*) / received on (*):' },
    f3: { it: 'Nome del/dei consumatore/i:', de: 'Name des/der Verbraucher(s):', fr: 'Nom du (des) consommateur(s) :', en: 'Name of consumer(s):' },
    f4: { it: 'Indirizzo del/dei consumatore/i:', de: 'Anschrift des/der Verbraucher(s):', fr: 'Adresse du (des) consommateur(s) :', en: 'Address of consumer(s):' },
    f5: {
      it: 'Firma del/dei consumatore/i (solo se il modulo è inviato su carta):',
      de: 'Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier):',
      fr: 'Signature du (des) consommateur(s) (uniquement en cas de notification sur papier) :',
      en: 'Signature of consumer(s) (only if this form is sent on paper):'
    },
    f6: { it: 'Data:', de: 'Datum:', fr: 'Date :', en: 'Date:' },
    fNote: { it: '(*) Cancellare la dicitura inutile.', de: '(*) Unzutreffendes streichen.', fr: '(*) Rayez la mention inutile.', en: '(*) Delete as appropriate.' },

    t9h: { it: '9. Resi per i professionisti', de: '9. Rücknahme bei Unternehmern', fr: '9. Retours pour les professionnels', en: '9. Returns for business customers' },
    t9: {
      it: 'Per i professionisti il reso è possibile solo per cerchi non montati e non danneggiati, rispediti entro 5 giorni dalla consegna e previo accordo con noi. Sono esclusi i prodotti realizzati su misura e i prodotti montati.',
      de: 'Bei Unternehmern ist eine Rücknahme nur für unmontierte und unbeschädigte Felgen möglich, die innerhalb von 5 Tagen nach Lieferung und nach Absprache mit uns zurückgesendet werden. Individuell angefertigte und montierte Produkte sind ausgeschlossen.',
      fr: 'Pour les professionnels, le retour n’est possible que pour des jantes non montées et non endommagées, renvoyées dans les 5 jours suivant la livraison et après accord avec nous. Les produits fabriqués sur mesure et les produits montés sont exclus.',
      en: 'For business customers, returns are only possible for unfitted and undamaged wheels sent back within 5 days of delivery and after agreeing it with us. Made-to-order and fitted products are excluded.'
    },

    t10h: { it: '10. Prova prima del montaggio', de: '10. Probe vor der Montage', fr: '10. Essai avant le montage', en: '10. Test fit before fitting' },
    t10: {
      it: 'Prima del montaggio definitivo prova i cerchi senza pneumatici sull’asse anteriore e su quello posteriore, per controllare la distanza da freni, sospensioni e carrozzeria. Così, se qualcosa non va, il cerchio resta intatto e puoi restituirlo.',
      de: 'Probieren Sie die Felgen vor der endgültigen Montage ohne Reifen an Vorder- und Hinterachse an, um den Abstand zu Bremsen, Fahrwerk und Karosserie zu prüfen. So bleibt die Felge unbeschädigt und kann zurückgegeben werden, falls etwas nicht passt.',
      fr: 'Avant le montage définitif, essayez les jantes sans pneus sur l’essieu avant et sur l’essieu arrière, pour contrôler la distance avec les freins, la suspension et la carrosserie. Ainsi, si quelque chose ne va pas, la jante reste intacte et vous pouvez la renvoyer.',
      en: 'Before final fitting, try the wheels without tyres on both the front and rear axle to check the clearance to brakes, suspension and bodywork. That way, if something is wrong, the wheel stays intact and you can return it.'
    },

    t11h: { it: '11. Garanzia legale', de: '11. Gesetzliche Gewährleistung', fr: '11. Garantie légale', en: '11. Legal warranty' },
    t11a: {
      it: 'Per i consumatori vale la garanzia legale di conformità (artt. 128 e seguenti del Codice del Consumo): rispondiamo dei difetti di conformità esistenti al momento della consegna che si manifestano entro due anni. In caso di difetto puoi chiedere la riparazione o la sostituzione e, nei casi previsti dalla legge, una riduzione del prezzo o la risoluzione del contratto. Scrivici indicando il riferimento dell’ordine e allegando qualche foto.',
      de: 'Für Verbraucher gilt die gesetzliche Gewährleistung für Vertragswidrigkeiten (Art. 128 ff. des italienischen Verbrauchergesetzbuchs): Wir haften für Mängel, die bei der Lieferung bestehen und innerhalb von zwei Jahren auftreten. Bei einem Mangel können Sie Reparatur oder Ersatz verlangen und in den gesetzlich vorgesehenen Fällen eine Preisminderung oder die Vertragsauflösung. Schreiben Sie uns mit der Bestellreferenz und einigen Fotos.',
      fr: 'Les consommateurs bénéficient de la garantie légale de conformité (art. 128 et suivants du Code italien de la consommation) : nous répondons des défauts de conformité existant au moment de la livraison qui apparaissent dans un délai de deux ans. En cas de défaut, vous pouvez demander la réparation ou le remplacement et, dans les cas prévus par la loi, une réduction du prix ou la résolution du contrat. Écrivez-nous en indiquant la référence de la commande et en joignant quelques photos.',
      en: 'Consumers benefit from the legal guarantee of conformity (Art. 128 et seq. of the Italian Consumer Code): we are liable for any lack of conformity that exists at the time of delivery and becomes apparent within two years. In the event of a defect you can ask for repair or replacement and, where the law provides, a price reduction or termination of the contract. Write to us with the order reference and a few photos.'
    },
    t11b: {
      it: 'Per i professionisti valgono gli artt. 1490 e seguenti del Codice civile: i vizi vanno denunciati entro 8 giorni dalla scoperta e l’azione si prescrive in un anno dalla consegna.',
      de: 'Für Unternehmer gelten die Art. 1490 ff. des italienischen Zivilgesetzbuchs: Mängel sind innerhalb von 8 Tagen nach ihrer Entdeckung anzuzeigen, und Ansprüche verjähren ein Jahr nach der Lieferung.',
      fr: 'Pour les professionnels, ce sont les art. 1490 et suivants du Code civil italien qui s’appliquent : les vices doivent être dénoncés dans les 8 jours suivant leur découverte et l’action se prescrit par un an à compter de la livraison.',
      en: 'For business customers, Art. 1490 et seq. of the Italian Civil Code apply: defects must be reported within 8 days of discovery, and claims become time-barred one year after delivery.'
    },
    t11c: {
      it: 'La garanzia non copre i danni causati da montaggio non corretto, modifiche al prodotto, incidenti, uso improprio o normale usura.',
      de: 'Nicht unter die Gewährleistung fallen Schäden durch unsachgemässe Montage, Veränderungen am Produkt, Unfälle, unsachgemässen Gebrauch oder normale Abnutzung.',
      fr: 'La garantie ne couvre pas les dommages dus à un montage incorrect, à des modifications du produit, à des accidents, à une utilisation inappropriée ou à l’usure normale.',
      en: 'The warranty does not cover damage caused by incorrect fitting, modifications to the product, accidents, improper use or normal wear and tear.'
    },

    t12h: { it: '12. Montaggio presso officine partner', de: '12. Montage durch Partnerwerkstätten', fr: '12. Montage dans des garages partenaires', en: '12. Fitting at partner workshops' },
    t12: {
      it: 'Su richiesta ti mettiamo in contatto con una delle nostre officine partner per il montaggio. Il contratto per il montaggio si conclude direttamente tra te e l’officina, che ne risponde: Imperial Performance non è responsabile di questa prestazione.',
      de: 'Auf Wunsch vermitteln wir die Montage bei einer unserer Partnerwerkstätten. Der Vertrag über die Montage kommt direkt zwischen Ihnen und der Werkstatt zustande, die dafür haftet; Imperial Performance übernimmt für diese Leistung keine Haftung.',
      fr: 'Sur demande, nous vous mettons en relation avec l’un de nos garages partenaires pour le montage. Le contrat de montage est conclu directement entre vous et le garage, qui en répond : Imperial Performance n’est pas responsable de cette prestation.',
      en: 'On request, we can put you in touch with one of our partner workshops for fitting. The fitting contract is concluded directly between you and the workshop, which is responsible for it: Imperial Performance is not liable for this service.'
    },

    t13h: { it: '13. Responsabilità', de: '13. Haftung', fr: '13. Responsabilité', en: '13. Liability' },
    t13: {
      it: 'Non rispondiamo dei danni causati da montaggio non corretto, uso in competizione, modifiche al prodotto o uso non conforme alla sua destinazione. Restano ferme la responsabilità per dolo o colpa grave e le responsabilità che la legge non consente di escludere, come quella per danno da prodotti difettosi.',
      de: 'Wir haften nicht für Schäden durch unsachgemässe Montage, Einsatz im Motorsport, Veränderungen am Produkt oder bestimmungswidrigen Gebrauch. Unberührt bleiben die Haftung für Vorsatz und grobe Fahrlässigkeit sowie jede Haftung, die gesetzlich nicht ausgeschlossen werden kann, etwa die Produkthaftung.',
      fr: 'Nous ne répondons pas des dommages causés par un montage incorrect, une utilisation en compétition, des modifications du produit ou une utilisation non conforme à sa destination. Demeurent réservées la responsabilité pour dol ou faute grave ainsi que les responsabilités que la loi ne permet pas d’exclure, comme celle du fait des produits défectueux.',
      en: 'We are not liable for damage caused by incorrect fitting, use in motorsport, modifications to the product or use other than for its intended purpose. This does not affect liability for wilful misconduct or gross negligence, or any liability that cannot be excluded by law, such as product liability.'
    },

    t14h: { it: '14. Riserva di proprietà', de: '14. Eigentumsvorbehalt', fr: '14. Réserve de propriété', en: '14. Retention of title' },
    t14: {
      it: 'La merce resta di proprietà di Imperial Performance fino al pagamento completo del prezzo.',
      de: 'Die Ware bleibt bis zur vollständigen Bezahlung Eigentum von Imperial Performance.',
      fr: 'La marchandise reste la propriété d’Imperial Performance jusqu’au paiement intégral du prix.',
      en: 'The goods remain the property of Imperial Performance until the price has been paid in full.'
    },

    t15h: { it: '15. Contenuti del sito e marchi', de: '15. Inhalte der Website und Marken', fr: '15. Contenus du site et marques', en: '15. Website content and trademarks' },
    t15: {
      it: 'Testi, foto, grafica e logo del sito appartengono a Imperial Performance o ai rispettivi titolari e non possono essere copiati senza permesso. I marchi di auto e di prodotti citati appartengono ai loro proprietari e servono solo a indicare la compatibilità e la provenienza dei prodotti.',
      de: 'Texte, Fotos, Grafiken und Logo der Website gehören Imperial Performance oder den jeweiligen Rechteinhabern und dürfen nicht ohne Erlaubnis kopiert werden. Genannte Auto- und Produktmarken gehören ihren Inhabern und dienen nur zur Angabe von Kompatibilität und Herkunft der Produkte.',
      fr: 'Les textes, photos, graphismes et le logo du site appartiennent à Imperial Performance ou à leurs titulaires respectifs et ne peuvent pas être copiés sans autorisation. Les marques automobiles et de produits citées appartiennent à leurs propriétaires et servent uniquement à indiquer la compatibilité et la provenance des produits.',
      en: 'The texts, photos, graphics and logo on the website belong to Imperial Performance or their respective owners and may not be copied without permission. Car and product brands mentioned belong to their owners and are only used to indicate the compatibility and origin of the products.'
    },

    t16h: { it: '16. Dati personali', de: '16. Personenbezogene Daten', fr: '16. Données personnelles', en: '16. Personal data' },
    t16: {
      it: 'Trattiamo i tuoi dati come descritto nella nostra',
      de: 'Wir verarbeiten Ihre Daten gemäss unserer',
      fr: 'Nous traitons vos données comme décrit dans notre',
      en: 'We process your data as described in our'
    },

    t17h: {
      it: '17. Legge applicabile e foro competente',
      de: '17. Anwendbares Recht und Gerichtsstand',
      fr: '17. Droit applicable et juridiction compétente',
      en: '17. Governing law and jurisdiction'
    },
    t17: {
      it: 'Si applica la legge italiana. Se sei un consumatore restano ferme le norme inderogabili a tua tutela del Paese in cui risiedi abitualmente e il tuo diritto di agire davanti al giudice del luogo in cui risiedi (per chi risiede in Italia, art. 66-bis del Codice del Consumo). Per i professionisti il foro competente è quello di Catanzaro.',
      de: 'Es gilt italienisches Recht. Für Verbraucher bleiben die zwingenden Schutzvorschriften des Landes ihres gewöhnlichen Aufenthalts sowie ihr Recht unberührt, vor dem Gericht ihres Wohnorts zu klagen (für Personen mit Wohnsitz in Italien: Art. 66-bis des Verbrauchergesetzbuchs). Für Unternehmer ist der Gerichtsstand Catanzaro.',
      fr: 'Le droit italien est applicable. Pour les consommateurs, les dispositions impératives protectrices du pays de leur résidence habituelle ainsi que leur droit d’agir devant le tribunal de leur domicile demeurent réservés (pour les personnes résidant en Italie : art. 66-bis du Code de la consommation). Pour les professionnels, le tribunal compétent est celui de Catanzaro.',
      en: 'Italian law applies. For consumers, the mandatory protective rules of their country of habitual residence and their right to bring proceedings before the courts of their place of residence remain unaffected (for residents of Italy: Art. 66-bis of the Consumer Code). For business customers, the courts of Catanzaro have jurisdiction.'
    },

    t18h: { it: '18. Modifiche', de: '18. Änderungen', fr: '18. Modifications', en: '18. Changes' },
    t18: {
      it: 'Possiamo aggiornare queste condizioni: a ogni acquisto si applica la versione in vigore quando accetti il preventivo. Ultimo aggiornamento: dicembre 2026.',
      de: 'Wir können diese Bedingungen anpassen; für jeden Kauf gilt die Fassung, die bei der Annahme des Angebots gültig ist. Stand: Dezember 2026.',
      fr: 'Nous pouvons mettre à jour les présentes conditions : chaque achat est régi par la version en vigueur au moment où vous acceptez le devis. Dernière mise à jour : décembre 2026.',
      en: 'We may update these terms: each purchase is governed by the version in force when you accept the quote. Last updated: December 2026.'
    }
  },


  'richiesta-inviata': {
    ...COMUNI,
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
    waText: {
      it: 'Vuoi mandarla anche su WhatsApp? Si apre un messaggio già scritto con i prodotti della richiesta: decidi tu se inviarlo.',
      de: 'Möchten Sie die Anfrage auch per WhatsApp senden? Es öffnet sich eine fertige Nachricht mit den Produkten Ihrer Anfrage – Sie entscheiden, ob Sie sie senden.',
      fr: 'Vous souhaitez aussi l’envoyer sur WhatsApp ? Un message déjà rédigé avec les produits de votre demande s’ouvre : c’est vous qui décidez de l’envoyer.',
      en: 'Would you like to send it on WhatsApp too? A ready-made message with the products in your request opens: you decide whether to send it.'
    },
    waButton: { it: 'Invia anche su WhatsApp', de: 'Auch per WhatsApp senden', fr: 'Envoyer aussi sur WhatsApp', en: 'Also send on WhatsApp' },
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
