// Colonna sonora di "A chi tocca?". Uso: node suono-turno.mjs <ffmpeg>
import "../public/presentazione/turno/tempi.js"; import { crea } from "./strumenti.mjs";
const T = globalThis.TEMPI, I = T.inizio, { mus, fx, TAU, nota, pizz, tappeto, basso, cassa, piatto, clic, notifica, soffio, timbro, carta, musica, chiudi } = crea(T, process.argv[2], import.meta.dirname);
musica([[I[1], I[2], .055, .17, .3, 2], [I[2], I[2] + 14.4, .032, 0, 0, 0], [I[2] + 14.4, I[2] + 19.2, .048, .1, .2, 1], [I[2] + 19.2, I[3], .055, .17, .31, 2], [I[3], I[4], .052, .16, .3, 2], [I[4], I[4] + 7.2, .048, .13, .26, 1], [I[4] + 7.2, I[5], .053, .16, .3, 2],
  [I[5], I[5] + 7.2, .036, .04, 0, 0], [I[5] + 7.2, I[6], .053, .16, .3, 2], [I[6], I[6] + 9.6, .05, .14, .28, 1], [I[6] + 9.6, I[7], .054, .17, .31, 2], [I[7] + 7.2, I[8], .055, .17, .31, 2],
  [I[8], I[8] + 4.8, .026, 0, 0, 0], [I[8] + 9.6, I[9], .055, .15, .3, 1], [I[9], I[9] + 16.8, .06, .19, .34, 2]]);
// 1: i messaggi si accavallano, poi il vuoto e la domanda
nota(mus, 0, T.buio + .4, x => (Math.sin(TAU * 55 * x) + .6 * Math.sin(TAU * 58.3 * x) + .3 * Math.sin(TAU * 110.4 * x)) * Math.min(1, x / 1.5) * (.3 + .8 * x / T.buio) * Math.min(1, (T.buio + .4 - x) / .03), .11, 0, .1);
T.messaggi.forEach((t, i) => { soffio(t - .1, .5, .25); notifica(t + .2, [79, 76, 81, 74, 83, 78][i % 6], .13 + i * .008, i % 2 ? .6 : -.6); }); soffio(T.buio - .2, .8, 1.3);
timbro(T.domanda + .1, 1.1); tappeto(T.domanda, 1.6, [38, 50, 57], .05);
// il punto cade e accende la linea
nota(fx, I[1] - .5, .8, (x, k) => Math.sin(TAU * (900 * x - 420 * x * x)) * Math.sin(Math.PI * k) * .5, .12, .2, .4); timbro(I[1] + T.accende, 1); [74, 78, 81, 86].forEach((m, i) => pizz(fx, I[1] + T.accende + i * .06, m, .15, 0, 2.4));
T.salti.forEach((t, i) => { pizz(fx, I[1] + t, [74, 78, 81, 86][i], .22, -.6 + i * .4, 4); clic(I[1] + t, .4, -.6 + i * .4); });
// voli: soffio, corsa di note, atterraggio del nome
for (let i = 2; i < 9; i++) { soffio(I[i] - .75, 1.5, 1.05); [62, 66, 69, 74, 78, 81].forEach((m, k) => pizz(fx, I[i] - .5 + k * .11, m + (i % 2 ? 0 : 5), .07, -.6 + k * .24, 8)); clic(I[i] + .82, .6, -.4); pizz(fx, I[i] + .82, 81, .16, -.4, 5); }
const a = I[2]; pizz(fx, a + T.piano, 76, .12); pizz(fx, a + T.piano + .1, 83, .12); soffio(a + T.piano - .1, .6, .5); clic(a + T.avvia, .65, .3); T.spunte.forEach((t, i) => pizz(fx, a + t, [78, 81, 86][i], .24, .3, 4)); T.fasi.forEach((t, i) => { timbro(a + t, .7); pizz(fx, a + t, [74, 78, 81][i], .15, -.5 + i * .5, 4); });
clic(I[3] + T.candida, .6, -.2); soffio(I[3] + T.candida + .25, 1, .6); [T.arriva, ...T.altri].forEach((t, i) => { carta(I[3] + t, .6, .4); pizz(fx, I[3] + t, [81, 74, 76, 78][i], .15, .4, 5); });
for (let i = 0; i < 4; i++) pizz(fx, I[4] + 2.2 + i * .2, [81, 83, 86, 90][i], .1, -.3 + i * .2, 7); pizz(fx, I[4] + T.sintesi, 85, .12); timbro(I[4] + T.scelta, 1.05); timbro(I[4] + T.scarta, .5);
timbro(I[5] + T.conoscitivo, .5); pizz(fx, I[5] + 7, 83, .12); clic(I[5] + T.conferma, .65, -.3); timbro(I[5] + T.evento, .9); [78, 81, 86].forEach((m, i) => pizz(fx, I[5] + T.evento + i * .07, m, .17, .3, 3.5));
T.carte.forEach((t, i) => { soffio(I[6] + t - .1, .6, .55); carta(I[6] + t + .3, .7, .1); pizz(fx, I[6] + t + .35, [74, 78, 81, 85][i], .13, .1, 5); }); for (let i = 0; i < 30; i++) clic(I[6] + T.carte[2] + .8 + i * .085 + (i % 3) * .014, .08, 0); timbro(I[6] + T.voto, 1.1);
// 8: tutto fermo, resta un orologio; la musica riparte quando Luca invia
for (let t = 1.2; t < T.invia; t += .6) piatto(I[7] + t, t % 1.2 < .1 ? .5 : .28, t % 1.2 < .1 ? -.3 : .3); notifica(I[7] + T.dubbio, 76, .16, .5); soffio(I[7] + T.invia - .9, 1, .8); timbro(I[7] + T.invia, 1.2); [74, 78, 81, 86, 90].forEach((m, i) => pizz(fx, I[7] + T.invia + i * .07, m, .18, 0, 2.6));
// 9: il battito, poi la decisione
for (let t = 1.2; t < T.avanti - .2; t += 1.2) { cassa(I[8] + t, .45); cassa(I[8] + t + .22, .26); } timbro(I[8] + T.avanti, 1.3); tappeto(I[8] + T.avanti, 3, [50, 57, 62, 66], .05); timbro(I[8] + T.finale, .7); timbro(I[8] + T.assunta, 1.2); [74, 78, 81, 86, 90, 93].forEach((m, i) => pizz(fx, I[8] + T.assunta + i * .06, m, .17, i % 2 ? .4 : -.4, 2));
for (let i = 0; i < 16; i++) pizz(fx, I[8] + T.assunta + .3 + i * .09, [86, 90, 93, 98][i * 7 % 4], .05, i % 2 ? .7 : -.7, 9);
// 10: si allarga su tutto
soffio(I[9] - .5, 3.2, 1.2); timbro(I[9] + 2.5, .8); T.tappe.forEach((t, i) => { pizz(fx, I[9] + t, [74, 76, 78, 81, 86][i], .15, -.6 + i * .3, 5); clic(I[9] + t, .22, -.6 + i * .3); }); soffio(I[9] + T.noi - .9, 1.1, .7); timbro(I[9] + T.noi + .15, 1.25);
tappeto(I[9] + 16.8, 4.4, [50, 57, 62, 66], .065); basso(I[9] + 16.8, 3.8, 38, .34); [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => pizz(mus, I[9] + 16.8 + i * .12, m, .16, i % 2 ? .4 : -.4, 1.5));
chiudi("turno", [["voce1", a + T.voce1], ["voce2", I[5] + T.voce2]], [[T.buio + .5, T.domanda - .05]]);
