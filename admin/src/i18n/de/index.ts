/* Dizionario tedesco del pannello, diviso per area. Una chiave è il testo
   italiano esatto (con i segnaposto {…}); il valore è il tedesco. */
import { comune } from './comune.ts';
import { prodotti } from './prodotti.ts';
import { fatture } from './fatture.ts';
import { richieste } from './richieste.ts';
import { resi } from './resi.ts';

export const DE: Readonly<Record<string, string>> = { ...comune, ...prodotti, ...fatture, ...richieste, ...resi };
