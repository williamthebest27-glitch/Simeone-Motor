# Imperial Performance

_(già SIMEONE Motor: i nomi tecnici — progetto Vercel `simeone-motor`, repository, progetto Supabase — restano invariati)_

Sito vetrina con **catalogo a richiesta d'acquisto** e **pannello amministrativo**.
Nessun carrello e nessun pagamento online: il cliente sceglie i prodotti, invia una
richiesta e l'officina risponde con disponibilità e preventivo.

**Online:** https://imperial-performance.vercel.app (il vecchio https://simeone-motor.vercel.app rimanda qui)

## Architettura

| Parte | Tecnologia | Dove |
|---|---|---|
| Home (hero, cerchi, catalogo, contatti) | HTML statico generato da `_build/build.js` | `index.html` |
| Catalogo e cerchi in home | JS che legge `/api/catalogo` | `_build/catalogo-live.html`, `_build/cerchi-live.html` |
| Pagine prodotto `/prodotti/<slug>` | generate lato server (SEO, schema.org) | `api/pagina-prodotto.js` |
| Lista richiesta + modulo | JS condiviso da tutte le pagine | `pubblico/assets/richiesta.js` |
| Pannello `/admin` | React + TypeScript (Vite) | `admin/` |
| API | funzioni Vercel (Node) | `api/` |
| Database, login, immagini | Supabase (Postgres + Auth + Storage, RLS) | `supabase/migrations/` |

Le modifiche fatte dal pannello compaiono sul sito **entro un minuto**, senza deploy
(cache CDN di 60 secondi su catalogo e pagine prodotto).

### Sicurezza
- RLS su tutte le tabelle; il ruolo anonimo non ha accesso diretto a nulla.
- Il sito pubblico legge solo tramite `/api` (service role, colonne esplicite): bozze,
  prezzi d'acquisto e note interne non escono mai.
- Gli admin sono gli utenti attivi in `admin_users` (ruoli **titolare** e **staff**);
  registrazioni libere disattivate, accesso solo su invito.
- Modulo richieste: campo esca, tempo minimo, limite 5 invii/ora per IP (salvato come
  hash), Cloudflare Turnstile opzionale.
- Nessuna chiave nel codice: tutto in variabili d'ambiente.

## Variabili d'ambiente

| Nome | Obbligatoria | A cosa serve |
|---|---|---|
| `SUPABASE_URL` | sì | URL del progetto Supabase |
| `SUPABASE_ANON_KEY` | sì | chiave pubblica (usata dal pannello, protetta dalle RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | sì | **segreta**, solo lato server |
| `IP_HASH_SALT` | sì | sale segreto per l'hash degli IP (anti-spam) |
| `SITE_URL` | consigliata | URL pubblico, per link canonici e sitemap |
| `RESEND_API_KEY` | per le email | chiave di [Resend](https://resend.com) |
| `EMAIL_NOTIFICHE` | per le email | indirizzo/i dell'officina che ricevono le nuove richieste |
| `EMAIL_FROM` | con dominio | es. `SIMEONE Motor <richieste@tuodominio.ch>` |
| `EMAIL_CLIENTI_ATTIVE` | con dominio | `true` = conferma al cliente e risposte dal pannello |
| `EMAIL_RISPOSTE` | facoltativa | indirizzo a cui rispondono i clienti |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | facoltative | anti-spam Cloudflare sul modulo |

Senza dominio verificato Resend consegna solo all'indirizzo del proprio account: in quel
caso arrivano gli avvisi all'officina, mentre conferme e risposte ai clienti restano
spente e dal pannello si risponde con "Apri nel programma di posta".

## Sviluppo locale

Serve Docker Desktop acceso.

```
npm install
supabase start -x edge-runtime,logflare,vector,realtime,supavisor   # porte 583xx
npm run build        # pannello + sito in dist/
npm run dev          # http://localhost:3000  (admin: /admin)
npm test             # test end-to-end (solo contro Supabase locale)
```

`.env.local` contiene le chiavi locali (vedi tabella sopra). Pannello con ricarica
istantanea: `npm run dev` in una finestra e `npm run dev:admin` in un'altra
(http://localhost:5173/admin/).

## Operazioni

```
# importa/aggiorna un listino cerchi wheel-master (stesso formato di 008/009/010)
npm run import:felgen -- "../cataloghi Simeone/009_FelgenWPWheels(3).csv"

# primo titolare del pannello (stampa il link per impostare la password)
npm run admin:crea -- email@dominio.ch "Nome Cognome" --sito https://imperial-performance.vercel.app

# rigenera index.html dopo aver toccato sezioni/ o _build/
npm run build:pagina
```

Per lanciare import e creazione utente contro il database online, usare
`node --env-file=.env.production.local scripts/…` (file locale, mai versionato).

Reimportare lo stesso listino è sicuro: i prodotti già presenti non cambiano testi né
stato, si aggiornano solo prezzi e dati tecnici delle varianti.

## Struttura

```
admin/              pannello React + TypeScript
api/                funzioni server (catalogo, richieste, pagine prodotto, sitemap, admin)
pubblico/           file statici: assets condivisi, pagina di conferma
scripts/            build, server di sviluppo, import listini, creazione admin
supabase/           config locale e migrazioni SQL (tabelle, RLS, storage)
tests/              test end-to-end
_build/             genera index.html dalle sezioni (+ catalogo live, solo Vercel)
sezioni/            sezioni originali per Elementor (invariate)
index.html          GENERATO: non modificarlo a mano
```

`_build/build.js` produce anche il pacchetto per Elementor/WordPress: quello resta
identico a prima, le modifiche del catalogo live valgono solo per il sito su Vercel.

## Deploy

Progetto Vercel `simeone-motor` (build: `npm run build`, output `dist/`, regione `fra1`).
Il repository è collegato a Vercel: **un push su `main` pubblica in produzione**.
Database: progetto Supabase "Simeone Motor" (`kyyeggjnbfdtxqxyfvzu`, Francoforte);
le migrazioni si applicano con `supabase db push --linked`.
