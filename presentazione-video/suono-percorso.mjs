// Colonna sonora di "Dalla posizione alla decisione". Uso: node suono-percorso.mjs <ffmpeg>
import "../public/presentazione/percorso/tempi.js"; import { crea } from "./strumenti.mjs";
const T = globalThis.TEMPI, I = T.inizio, { mus, fx, TAU, nota, pizz, tappeto, basso, cassa, clic, notifica, soffio, timbro, carta, musica, chiudi } = crea(T, process.argv[2], import.meta.dirname);
musica([[I[1], I[2], .05, .12, 0, 0], [I[2], I[3], .045, .14, .26, 1], [I[3], I[3] + 14.4, .032, 0, 0, 0], [I[3] + 14.4, I[4], .05, .13, .24, 1], [I[4], I[5], .05, .15, .28, 1],
  [I[5], I[6], .05, .16, .3, 2], [I[6], I[6] + 9.6, .048, .12, .24, 1], [I[6] + 9.6, I[7], .05, .16, .3, 2], [I[7], I[7] + 7.2, .036, .04, 0, 0], [I[7] + 7.2, I[8], .05, .14, .26, 1], [I[8], I[9], .052, .15, .28, 1], [I[9], I[10], .052, .16, .3, 2],
  [I[10], I[11], .046, .1, .2, 1], [I[11], I[12], .05, .14, .28, 1], [I[12], I[12] + 7.2, .028, 0, 0, 0], [I[12] + 7.2, I[13], .05, .13, .28, 1], [I[13], I[13] + 12, .055, .17, .31, 2]]);
nota(mus, 0, 6.7, x => (Math.sin(TAU * 55 * x) + .6 * Math.sin(TAU * 58.3 * x) + .25 * Math.sin(TAU * 110.4 * x)) * Math.min(1, x / 1.5) * (.35 + .65 * x / 6.7) * Math.min(1, (6.7 - x) / .03), .11, 0, .1);
T.fogli.forEach((t, i) => { carta(t, .5, i % 2 ? .4 : -.4); notifica(t + .04, [79, 76, 81, 74, 83, 78][i % 6], .1 + i * .008, i % 2 ? .6 : -.6); });
for (let t = 4.7, i = 0; t < 6.6; t += Math.max(.075, .22 - i * .012), i++) notifica(t, [84, 79, 88, 81, 86][i % 5], .09 + i * .004, i % 2 ? .8 : -.8);
soffio(I[1] - .25, 1.5, .9); timbro(I[1] + 1.1, .7); [74, 78, 81].forEach(m => pizz(fx, I[1] + 1.1, m, .12, 0, 2.2)); [0, 1, 2, 3, 4].forEach(i => pizz(fx, I[1] + 1.5 + i * .3, [74, 76, 78, 81, 86][i], .13, -.4 + i * .2, 5));
I.slice(2).forEach(t => soffio(t - .5, 1, .55));
T.clic.forEach((t, i) => clic(I[2] + t, .42 + i * .022, .3)); for (let i = 0; i < 12; i++) clic(I[2] + T.clic[1] + .18 + i * .066, .09, .2);
const s4 = I[3]; pizz(fx, s4 + .6, 81, .12); pizz(fx, s4 + .72, 88, .1); pizz(fx, s4 + T.piano, 76, .12); pizz(fx, s4 + T.piano + .1, 83, .12); clic(s4 + T.avvia, .65, .3);
T.spunte.forEach((t, i) => pizz(fx, s4 + t, [78, 81, 86][i], .24, .3, 4)); [74, 78, 81, 86].forEach((m, i) => pizz(fx, s4 + T.esito + i * .06, m, .14, 0, 2.5));
T.percorso.forEach((t, i) => { timbro(I[4] + t, .55); pizz(fx, I[4] + t, [74, 78, 81][i], .16, -.4 + i * .4, 4); });
T.canali.forEach((t, i) => { carta(I[5] + t, .5, -.5); pizz(fx, I[5] + t, [74, 76, 78, 81][i], .12, -.4, 6); });
T.arrivi.forEach((t, i) => { carta(I[6] + t, .5, -.6 + i * .3); pizz(fx, I[6] + t, [74, 76, 78, 81, 83][i], .09, -.6 + i * .3, 8); }); pizz(fx, I[6] + T.sintesi, 85, .1); pizz(fx, I[6] + T.sintesi + .1, 90, .08); timbro(I[6] + T.scelta); timbro(I[6] + T.scarta, .5);
timbro(I[7] + T.conoscitivo, .6); pizz(fx, I[7] + 1.1, 81, .1); pizz(fx, I[7] + 7, 83, .12); clic(I[7] + T.conferma, .65, -.3); timbro(I[7] + T.evento, .7); [78, 81, 86].forEach((m, i) => pizz(fx, I[7] + T.evento + i * .07, m, .17, .3, 3.5));
T.voci.forEach((t, i) => pizz(fx, I[8] + t + .3, [78, 79, 81, 83][i], .15, .2, 6));
T.tipi.forEach((t, i) => pizz(fx, I[9] + t, [74, 76, 78, 81, 86][i], .11, -.5, 7)); notifica(I[9] + T.link, 81, .16, 0); for (let i = 0; i < 24; i++) clic(I[9] + T.codice + i * .08 + (i % 3) * .014, .08, 0); pizz(fx, I[9] + T.corretta + .2, 83, .15, .5, 5); pizz(fx, I[9] + T.proposta + .1, 85, .1, .5); timbro(I[9] + T.voto, .9);
pizz(fx, I[10] + T.inviato, 74, .19, -.5, 3); timbro(I[11] + T.sblocco - .5, .9); [74, 81, 86].forEach((m, i) => pizz(fx, I[11] + T.sblocco + .2 + i * .08, m, .18, .2, 3));
for (let t = 1.2; t < 6.7; t += 1.2) { cassa(I[12] + t, .42); cassa(I[12] + t + .22, .24); }
timbro(I[12] + T.avanti, 1.15); timbro(I[12] + T.finale, .5); timbro(I[12] + T.assunto, .95); [74, 78, 81, 86, 90].forEach((m, i) => pizz(fx, I[12] + T.assunto + i * .07, m, .16, 0, 2.2));
T.tappa.forEach((t, i) => { pizz(fx, I[13] + t, [74, 76, 78, 81, 86][i], .15, -.6 + i * .3, 5); clic(I[13] + t, .22, -.6 + i * .3); }); timbro(I[13] + T.tappa[4] + .7, .7); timbro(I[13] + T.ritorno + .5, .6);
tappeto(I[13] + 12, 3.6, [50, 57, 62, 66], .06); basso(I[13] + 12, 3.2, 38, .3); [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => pizz(mus, I[13] + 12 + i * .12, m, .15, i % 2 ? .4 : -.4, 1.5));
chiudi("percorso", [["voce1", s4 + T.voce1], ["voce2", I[7] + T.voce2]], [[6.7, I[1] - .25]]);
