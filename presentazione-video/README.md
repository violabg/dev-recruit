# Presentazione video di DevRecruit

Presentazione di 2:34 per far conoscere il progetto. Non fa parte dell'applicazione: nessuna pagina la importa e il progetto Vercel dell'app la ignora (`.vercelignore` nella radice). Ha un progetto Vercel suo, `devrecruit-presentazione`: https://devrecruit-presentazione.vercel.app (aperto a chi ha il link, escluso dai motori di ricerca).

- `index.html`: la presentazione nel browser, in due modi.
  - **Presenta**: si ferma alla fine di ogni scena e prosegue con un tocco. Frecce, spazio e telecomando funzionano; un tocco durante l'animazione mette in pausa.
  - **Guarda il video**: tutto di seguito.
- `devrecruit.mp4`: lo stesso video, 1920×1080 a 60 fotogrammi al secondo.

## Modificarlo

| File | Contiene |
| --- | --- |
| `tempi.js` | Orologio unico: inizio delle scene e momento di ogni azione, letto da immagini e suoni |
| `video.js` | Le 13 scene e il motore dell'animazione |
| `lettore.js` | Comandi della pagina: presentazione, video, schermo intero |
| `linea.js` | Le persone disegnate a tratto unico |
| `suono.mjs` | Musica ed effetti, generati da codice |
| `voci.js` | Volume delle due voci, muove la linea |
| `audio/voce1.mp3`, `audio/voce2.mp3` | Voci sintetiche (ElevenLabs tramite Higgsfield) |

```sh
node suono.mjs <ffmpeg>     # rigenera le due tracce in audio/
node esporta.mjs <ffmpeg>   # rigenera devrecruit.mp4, con Google Chrome installato
vercel deploy --prod --yes --project devrecruit-presentazione   # pubblica, da questa cartella
```

Persone, candidati e riscontri sono dati demo inventati.
