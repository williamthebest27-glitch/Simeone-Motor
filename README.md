# SIMEONE Motor

Sito vetrina + catalogo per autofficina / ricambi auto.
Statico: nessun build step richiesto in produzione, Vercel serve i file così come sono.

**Online:** https://simeone-motor.vercel.app

## Struttura

```
index.html          pagina generata (hero + cerchi + catalogo)
video/hero.mp4      video della hero (H.264, 715 KB)
img/                fotogramma finale del video, usato come sfondo a fine clip
sezioni/            le tre sezioni originali per widget HTML di Elementor
_build/build.js     script che assembla index.html dalle sezioni
_build/perf.html    patch di performance applicata in coda alla pagina
```

`sezioni/` contiene i file 1:1 incollabili in un widget HTML di Elementor.
`index.html` è **generato**: non modificarlo a mano, si rigenera con

```
node _build/build.js
```

Lo script parte dalle sezioni, sistema i riferimenti (video, fotogramma finale,
ancore della navbar e delle card) e accoda `_build/perf.html`. Ogni sostituzione
è verificata: se un file sorgente cambia e una sostituzione non trova più il suo
testo, la build si ferma con l'errore invece di produrre una pagina incompleta.

## Performance

La pagina montava tre snippet nati per essere usati da soli. Insieme, i costi si
sommavano. La patch in `_build/perf.html` interviene su:

- **smooth scroll JS (Lenis)** — disattivato: era avviato con `lerp: 0.1`, cioè la
  pagina inseguiva la rotella muovendosi del 10% per frame. Ora scroll nativo.
- **backdrop-filter** — da 80 elementi a 11: resta solo sulle superfici grandi e
  uniche (navbar, barre di ricerca, pannello filtri, scrim del modale), tolto dai
  componenti ripetuti (30 bottoni icona, 20 quick-action, badge, chip).
- **filter: blur()** — tolto dai glow ambientali, che sono già dei radial-gradient
  morbidi, e dai drop-shadow su elementi ripetuti e in rotazione continua.
- **will-change** — da ~90 layer GPU sempre promossi a 38.
- **canvas particelle** — niente `shadowBlur` (era un blur CPU per particella a
  ogni frame) e loop fermo quando la hero è fuori schermo.
- **animazioni infinite e video** — in pausa quando la sezione non è a schermo.

## Deploy

Progetto Vercel `simeone-motor`. Deploy manuale:

```
vercel deploy --prod
```

`_build/`, `sezioni/` e questo README non vengono caricati (vedi `.vercelignore`).
