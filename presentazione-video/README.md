# Presentazioni video di DevRecruit

Tre racconti per far conoscere il progetto, su `/presentazione`. È una pagina statica dell'app: si apre senza login, nessun menu la collega e i motori di ricerca non la mostrano. Si pubblica insieme all'app.

| Racconto | Quando usarlo | Durata | Cartella in `public/presentazione/` |
| --- | --- | --- | --- |
| Dalla posizione alla decisione | Per spiegare il progetto a chi lo vede per la prima volta | 2:55 | `percorso/` |
| A chi tocca? | Per aprire una riunione: il problema e l'idea | 2:29 | `turno/` |
| Una giornata in DevRecruit | Per far vedere l'app a chi la userà | 2:42 | `giornata/` |

Per ognuno si può scegliere:

- **Presenta**: si ferma alla fine di ogni scena e prosegue con un tocco. Frecce, spazio e telecomando funzionano; un tocco durante l'animazione mette in pausa.
- **Guarda il video**: tutto di seguito; il riepilogo finale resta a schermo.
- **Scarica il video**: file MP4, 1920×1080 a 60 fotogrammi al secondo.

## File

| File | Contiene |
| --- | --- |
| `public/presentazione.html`, `stile.css` | Pagina di scelta e stili |
| `<racconto>/tempi.js` | Orologio: inizio delle scene, soste e momento di ogni azione, letto da immagini e suoni |
| `<racconto>/video.js` | Le scene |
| `motore.js`, `linea.js`, `voci.js` | Mattoni comuni, persone a tratto unico, volume delle voci |
| `lettore.js` | Comandi: presentazione, video, schermo intero |
| `risorse/app/` | Schermate dell'app usate in "Una giornata in DevRecruit" |
| `audio/`, `video/` | File generati con i comandi qui sotto |
| `presentazione-video/` | Strumenti per audio e video, voci sintetiche (ElevenLabs tramite Higgsfield) |

```sh
node presentazione-video/suono-percorso.mjs <ffmpeg>       # anche suono-turno.mjs e suono-giornata.mjs
node presentazione-video/esporta.mjs <ffmpeg> percorso     # oppure turno, giornata; serve Google Chrome
```

`<ffmpeg>` è il percorso del programma ffmpeg. Se cambiano i tempi o le scene di un racconto, vanno rigenerati audio e video.

Persone, candidati e riscontri sono dati demo inventati. Le schermate sono dell'app in tema chiaro con i dati Demo HR, ritoccate: senza selettore utente della demo, scritte sulla demo e righe di prova. L'avanzamento 0/3 → 3/3 del primo piano è animato sopra la schermata.
