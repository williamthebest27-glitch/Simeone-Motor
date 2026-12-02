/** Traduce gli errori di Supabase/PostgREST in messaggi comprensibili. */
interface PgLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
}

export function errorMessage(e: unknown): string {
  if (!e) return 'Errore sconosciuto.';
  if (typeof e === 'string') return e;
  const err = e as PgLike;
  const msg = err.message || '';
  const details = err.details || '';

  switch (err.code) {
    case '23505': {
      if (/slug/.test(msg + details)) return 'Esiste già un elemento con questo slug (indirizzo): scegline un altro.';
      if (/sku/.test(msg + details)) return 'Questo codice (SKU) è già usato da un altro prodotto o variante.';
      if (/storage_path/.test(msg + details)) return 'Immagine già presente.';
      return 'Valore già esistente: controlla i campi univoci.';
    }
    case '23503':
      if (/categor/.test(msg + details)) return 'La categoria contiene ancora prodotti o sottocategorie: spostali o eliminali prima.';
      return 'Elemento collegato ad altri dati: non può essere eliminato.';
    case '23514':
      return 'Uno dei valori non rispetta i limiti consentiti (lunghezza, formato o numero negativo).';
    case '22P02':
      return 'Formato di un valore non valido.';
    case '42501':
      return 'Permesso negato: il tuo utente non è autorizzato a questa operazione.';
    case 'PGRST116':
      return 'Elemento non trovato.';
    case 'PGRST301':
    case '401':
      return 'Sessione scaduta: accedi di nuovo.';
    case 'P0001':
      return msg || 'Operazione non consentita.';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Connessione non riuscita: controlla la rete e riprova.';
  if (/JWT expired/i.test(msg)) return 'Sessione scaduta: accedi di nuovo.';
  if (/row-level security/i.test(msg)) return 'Permesso negato dalle regole di sicurezza del database.';
  if (/Invalid login credentials/i.test(msg)) return 'Email o password non corretti.';
  if (/Email not confirmed/i.test(msg)) return 'Email non ancora confermata.';
  if (/Password should be|weak/i.test(msg)) return 'Password troppo debole: almeno 10 caratteri con lettere e numeri.';
  if (/rate limit/i.test(msg)) return 'Troppi tentativi: attendi qualche minuto e riprova.';
  if (/mime type|not supported/i.test(msg)) return 'Formato immagine non supportato (usa JPG, PNG, WebP o AVIF).';
  if (/exceeded the maximum allowed size|Payload too large/i.test(msg)) return 'Immagine troppo grande (massimo 5 MB).';
  return msg || 'Errore imprevisto.';
}
