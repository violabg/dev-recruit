# Presentazione video di DevRecruit

Presentazione di 2:48 per far conoscere il progetto. È una pagina statica dell'app, su `/presentazione`: si apre senza login, nessun menu la collega e i motori di ricerca non la mostrano. Si pubblica insieme all'app.

- **Presenta**: si ferma alla fine di ogni scena e prosegue con un tocco. Frecce, spazio e telecomando funzionano; un tocco durante l'animazione mette in pausa.
- **Guarda il video**: tutto di seguito; lo schema finale resta a schermo.

In questa cartella ci sono solo gli strumenti che producono audio e video. La pagina è in `public/`.

| File | Contiene |
| --- | --- |
| `public/presentazione.html` | Pagina e stili; si apre anche con un doppio clic |
| `public/presentazione/tempi.js` | Orologio unico: inizio delle scene e momento di ogni azione, letto da immagini e suoni |
| `public/presentazione/video.js` | Le 14 scene e il motore dell'animazione |
| `public/presentazione/lettore.js` | Comandi della pagina: presentazione, video, schermo intero |
| `public/presentazione/linea.js` | Le persone disegnate a tratto unico |
| `public/presentazione/voci.js` | Volume delle due voci, muove la linea |
| `public/presentazione/devrecruit.mp4` | Il video da scaricare, 1920×1080 a 60 fotogrammi al secondo |
| `suono.mjs` | Musica ed effetti, generati da codice |
| `audio/voce1.mp3`, `audio/voce2.mp3` | Voci sintetiche (ElevenLabs tramite Higgsfield) |

```sh
node presentazione-video/suono.mjs <ffmpeg>     # rigenera le due tracce audio
node presentazione-video/esporta.mjs <ffmpeg>   # rigenera il video, con Google Chrome installato
```

Persone, candidati e riscontri sono dati demo inventati.
