/* ============================================================
   Testi delle pagine semplici del sito Vercel, nelle 4 lingue.
   I modelli stanno in pubblico/lingue/*.html con segnaposto
   {{lang}} (codice lingua) e {{t.chiave}} (testo da questa tabella).
   ============================================================ */

/** @type {Record<string, Record<string, {it: string, de: string, fr: string, en: string}>>} */
export const PAGINE = {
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
