/** Traduce gli errori di Supabase/PostgREST in messaggi comprensibili. */
import { hasTranslation, t } from './i18n';

interface PgLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
}

/* Messaggi con valori variabili che arrivano dal database (raise exception
   nelle migrazioni) o dal server (api/admin, api/_lib): riconosciuti qui e
   tradotti nella lingua del pannello. Quelli fissi sono chiavi del dizionario. */
const VARIABILI: [RegExp, (m: RegExpMatchArray) => string][] = [
  // fatture: righe
  [/^Riga (\d+) non valida$/, (m) => t('Riga {n} non valida', { n: m[1] })],
  [/^Riga (\d+): quantità, prezzo e IVA devono essere numeri$/, (m) => t('Riga {n}: quantità, prezzo e IVA devono essere numeri', { n: m[1] })],
  [/^Riga (\d+): quantità, prezzo, sconto e IVA devono essere numeri$/, (m) => t('Riga {n}: quantità, prezzo, sconto e IVA devono essere numeri', { n: m[1] })],
  [/^Riga (\d+): la descrizione è obbligatoria \(massimo 500 caratteri\)$/, (m) => t('Riga {n}: la descrizione è obbligatoria (massimo 500 caratteri)', { n: m[1] })],
  [/^Riga (\d+): la quantità deve essere maggiore di zero$/, (m) => t('Riga {n}: la quantità deve essere maggiore di zero', { n: m[1] })],
  [/^Riga (\d+): prezzo non valido$/, (m) => t('Riga {n}: prezzo non valido', { n: m[1] })],
  [/^Riga (\d+): l'aliquota IVA va da 0 a 100$/, (m) => t("Riga {n}: l'aliquota IVA va da 0 a 100", { n: m[1] })],
  [/^Riga (\d+): lo sconto va da 0 a 100%$/, (m) => t('Riga {n}: lo sconto va da 0 a 100%', { n: m[1] })],
  // fatture: emissione e pagamenti
  [/^La data di emissione \((.+?)\) è precedente a quella dell'ultima fattura emessa del (\d+) \((.+?)\)$/,
    (m) => t("La data di emissione ({data}) è precedente a quella dell'ultima fattura emessa del {anno} ({ultima})", { data: m[1], anno: m[2], ultima: m[3] })],
  [/^Il nuovo totale \((.+?)\) è inferiore ai pagamenti già registrati \((.+?)\)$/,
    (m) => t('Il nuovo totale ({totale}) è inferiore ai pagamenti già registrati ({pagato})', { totale: m[1], pagato: m[2] })],
  [/^L'importo supera il saldo della fattura (.+?): restano da pagare (.+)$/,
    (m) => t("L'importo supera il saldo della fattura {n}: restano da pagare {importo}", { n: m[1], importo: m[2] })],
  // resi e garanzie
  [/^Prodotto (\d+) non valido$/, (m) => t('Prodotto {n} non valido', { n: m[1] })],
  [/^Prodotto (\d+): la descrizione è obbligatoria$/, (m) => t('Prodotto {n}: la descrizione è obbligatoria', { n: m[1] })],
  [/^Prodotto (\d+): testo troppo lungo$/, (m) => t('Prodotto {n}: testo troppo lungo', { n: m[1] })],
  [/^Prodotto (\d+): quantità non valida$/, (m) => t('Prodotto {n}: quantità non valida', { n: m[1] })],
  [/^Prodotto (\d+): la quantità è un numero intero da 1 a 9999$/, (m) => t('Prodotto {n}: la quantità è un numero intero da 1 a 9999', { n: m[1] })],
  [/^La data della richiesta resta nell'anno del numero (.+)$/, (m) => t("La data della richiesta resta nell'anno del numero {n}", { n: m[1] })],
  [/^La fattura (.+?) è di un altro cliente$/, (m) => t('La fattura {n} è di un altro cliente', { n: m[1] })],
  [/^Il rimborso supera quanto incassato sulla fattura (.+?): si possono rimborsare al massimo (.+)$/,
    (m) => t('Il rimborso supera quanto incassato sulla fattura {n}: si possono rimborsare al massimo {importo}', { n: m[1], importo: m[2] })],
  [/^La pratica (.+?) ha un rimborso pagato: non si elimina, si chiude$/, (m) => t('La pratica {n} ha un rimborso pagato: non si elimina, si chiude', { n: m[1] })],
  // server (api/admin) e avvio del pannello
  [/^Vercel non risponde: ([\s\S]*)$/, (m) => t('Vercel non risponde: {errore}', { errore: m[1] })],
  [/^Vercel non ha accettato la richiesta \(HTTP (\d+)\)\.$/, (m) => t('Vercel non ha accettato la richiesta (HTTP {n}).', { n: m[1] })],
  [/^Email non inviata: ([\s\S]*)$/, (m) => t('Email non inviata: {errore}', { errore: serverMessage(m[1]) })],
  [/^Utente non creato: ([\s\S]*)$/, (m) => t('Utente non creato: {errore}', { errore: m[1] })],
  [/^Configurazione non disponibile \(HTTP (\d+)\)$/, (m) => t('Configurazione non disponibile (HTTP {n})', { n: m[1] })]
];

/** Messaggio arrivato così com'è dal database o dal server: tradotto se lo conosciamo. */
export function serverMessage(msg: string): string {
  if (hasTranslation(msg)) return t(msg);
  for (const [re, tr] of VARIABILI) {
    const m = msg.match(re);
    if (m) return tr(m);
  }
  return msg;
}

export function errorMessage(e: unknown): string {
  if (!e) return t('Errore sconosciuto.');
  if (typeof e === 'string') return serverMessage(e);
  const err = e as PgLike;
  const msg = err.message || '';
  const details = err.details || '';

  switch (err.code) {
    case '23505': {
      if (/slug/.test(msg + details)) return t('Esiste già un elemento con questo slug (indirizzo): scegline un altro.');
      if (/sku/.test(msg + details)) return t('Questo codice (SKU) è già usato da un altro prodotto o variante.');
      if (/storage_path/.test(msg + details)) return t('Immagine già presente.');
      return t('Valore già esistente: controlla i campi univoci.');
    }
    case '23503':
      if (/categor/.test(msg + details)) return t('La categoria contiene ancora prodotti o sottocategorie: spostali o eliminali prima.');
      return t('Elemento collegato ad altri dati: non può essere eliminato.');
    case '23514':
      return t('Uno dei valori non rispetta i limiti consentiti (lunghezza, formato o numero negativo).');
    case '22P02':
      return t('Formato di un valore non valido.');
    case '42501':
      return t('Permesso negato: il tuo utente non è autorizzato a questa operazione.');
    case 'PGRST116':
      return t('Elemento non trovato.');
    case 'PGRST301':
    case '401':
      return t('Sessione scaduta: accedi di nuovo.');
    case 'P0001':
      return msg ? serverMessage(msg) : t('Operazione non consentita.');
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return t('Connessione non riuscita: controlla la rete e riprova.');
  if (/JWT expired/i.test(msg)) return t('Sessione scaduta: accedi di nuovo.');
  if (/row-level security/i.test(msg)) return t('Permesso negato dalle regole di sicurezza del database.');
  if (/Invalid login credentials/i.test(msg)) return t('Email o password non corretti.');
  if (/Email not confirmed/i.test(msg)) return t('Email non ancora confermata.');
  if (/Password should be|weak/i.test(msg)) return t('Password troppo debole: almeno 10 caratteri con lettere e numeri.');
  if (/rate limit/i.test(msg)) return t('Troppi tentativi: attendi qualche minuto e riprova.');
  if (/mime type|not supported/i.test(msg)) return t('Formato immagine non supportato (usa JPG, PNG, WebP o AVIF).');
  if (/exceeded the maximum allowed size|Payload too large/i.test(msg)) return t('Immagine troppo grande (massimo 5 MB).');
  return msg ? serverMessage(msg) : t('Errore imprevisto.');
}
