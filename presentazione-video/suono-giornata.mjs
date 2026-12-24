// Colonna sonora di "Una giornata in DevRecruit". Uso: node suono-giornata.mjs <ffmpeg>
// 120 battute al minuto: ogni scena comincia su un battere, i clic del puntatore cadono dove si vedono.
import "../public/presentazione/giornata/tempi.js"; import { crea } from "./strumenti.mjs";
const T = globalThis.TEMPI, I = T.inizio, SR = 48000, { mus, fx, hz, TAU, nota, pizz, tappeto, basso, cassa, piatto, schiocco, clic, notifica, soffio, timbro, carta, chiudi } = crea(T, process.argv[2], import.meta.dirname);
const [, s1, s2, s3, s4, s5, s6, s7, s8, s9, sA, sB, sC, sD] = I, fine = T.durata;
// giro di accordi: si minore, sol, re, la; una misura ciascuno
const ACC = [[47, [62, 66, 71, 74]], [43, [62, 67, 71, 74]], [50, [62, 66, 69, 74]], [45, [61, 64, 69, 73]]];
const GANCIO = [[0, 78], [.5, 81], [1, 83], [1.25, 81], [1.75, 78], [2, 76], [2.5, 74], [3, 76], [3.25, 78], [4, 74], [4.5, 78], [5, 81], [5.25, 78], [5.75, 74], [6, 73], [6.5, 76], [7, 81], [7.5, 76]];
// blocchi: da, a, tappeto, accordi ritmici, basso, batteria (0-3), gancio
const blocchi = [[0, s1, .05, .1, 0, 1, 0], [s1, s2, .035, .11, .3, 3, .16], [s2, s2 + 14, .03, .035, 0, 1, 0], [s2 + 14, s3, .035, .1, .28, 2, 0], [s3, s4, .035, .11, .3, 3, .15], [s4, s5, .035, .11, .24, 2, .1], [s5, s5 + 8, .035, .1, .28, 3, 0], [s5 + 8, s6, .035, .11, .3, 3, .15],
  [s6, s6 + 6, .03, .035, 0, 1, 0], [s6 + 6, s7, .035, .11, .3, 3, .15], [s7, s8, .035, .11, .3, 3, 0], [s8, s9, .035, .09, .24, 2, .12], [s9, sA, .035, .11, .3, 3, 0], [sA, sB - 4, .045, .05, .14, 1, 0], [sB - 4, sC, .035, .11, .3, 3, .15], [sC, sC + 8, .04, .09, .24, 2, 0], [sC + 8, sD, .035, .11, .3, 3, .16], [sD, fine - 4, .04, .12, .32, 3, .17]];
const onda = (t, m, v, pan) => { const f = hz(m); nota(mus, t, .32, x => { let s = 0; for (let h = 1; h <= 6; h++) s += Math.sin(TAU * f * h * x) / h * Math.exp(-x * h * 5); return s * Math.min(1, x / .003) * Math.exp(-x * 9); }, v, pan, .3); };
for (const [da, a, pv, av, bv, dr, gv] of blocchi) for (let t = da; t < a - .01; t += 2) {
  const n = Math.round(t / 2), [rt, ch] = ACC[n % 4], ultima = t + 2 > a - .01 && a < fine - 4;
  tappeto(t, 2, ch.slice(0, 3), pv);
  if (av) [0, .375, .75, 1.125, 1.5, 1.75].forEach((x, i) => ch.slice(1).forEach((m, k) => onda(t + x, m, av * (i % 2 ? .7 : 1) * .62, (k - 1) * .5)));
  if (bv) [[0, 0], [.375, 0], [.75, 12], [1, 0], [1.375, 0], [1.75, 7]].forEach(([x, d]) => basso(t + x, .24, rt - 12 + (rt < 45 ? 12 : 0) + d, bv));
  if (gv) GANCIO.filter(([x]) => Math.floor(x / 2) == n % 4).forEach(([x, m]) => { const k = t + x % 2; pizz(mus, k, m, gv, .15, 5.5); pizz(mus, k + .25, m, gv * .22, -.6, 7); });
  if (dr) for (let b = 0; b < 4; b++) { const k = t + b * .5, taglio = ultima && b == 3;
    if (!taglio && (dr == 3 || dr == 2 && b % 2 == 0 || dr == 1 && b == 0)) cassa(k, [0, .3, .42, .52][dr]);
    if (dr > 1 && b % 2) schiocco(k, dr == 3 ? .5 : .32);
    piatto(k + .25, [0, .05, .1, .19][dr], .3); if (dr == 3) [0, .125, .375].forEach((x, i) => piatto(k + x, [.07, .04, .06][i], -.35));
    if (taglio && dr > 1) [0, .125, .25, .375].forEach((x, i) => schiocco(k + x, .16 + i * .08)); }
}
// la musica respira con la cassa
for (const [da, a, , , , dr] of blocchi) if (dr > 1) for (let i = da * SR | 0; i < a * SR; i++) { const x = i / SR % .5, g = 1 - (dr == 3 ? .5 : .3) * Math.exp(-x * 11) * Math.min(1, x / .004); mus[0][i] *= g; mus[1][i] *= g; }
// 1: le schermate arrivano dal fondo
T.schermi.forEach((t, i) => { soffio(t, .5, .35); pizz(fx, t + .3, [66, 69, 71, 74, 78, 81, 83, 86][i], .13, i % 2 ? .5 : -.5, 5); }); soffio(4.6, 1.5, 1.1); timbro(s1, .9); [74, 78, 81, 86].forEach((m, i) => pizz(fx, s1 + i * .05, m, .13, 0, 2.4));
[s4, s5, s7, s8, s9, sA, sB, sD].forEach(t => { soffio(t - .5, .95, .75); timbro(t, .45); }); [s2, s3, s6].forEach(t => soffio(t - .5, .9, .4));
const batti = (t, n, passo) => { for (let i = 0; i < n; i++) clic(t + i * passo + (i % 3) * .009, .07 + (i % 2) * .02, (i % 5 - 2) * .1); };
[s1 + T.assistente, s2 + T.avvia1, s3 + T.link, s4 + T.nome - .1, s4 + T.cognome - .1, s4 + T.email - .1, s4 + T.candida, s5 + T.sintesi, s5 + T.scelta, s6 + T.avvia2, s7 + T.aggiungi, s7 + T.live + 1, s7 + T.link2, s8 + .9, s8 + T.completa, s9 + T.ai, s9 + T.positivo, s9 + T.si, s9 + T.invio, sA + T.scrive, sA + T.invioLuca, sB + 5.6, sC + T.avanti, sC + T.decisione, sC + T.registra, sC + T.conferma].forEach(t => clic(t, .6, .1));
[s2 + T.voce1, s6 + T.voce2].forEach(t => { pizz(fx, t - .55, 81, .12); pizz(fx, t - .43, 88, .1); }); [s2 + T.invia1, s6 + T.invia2].forEach(t => notifica(t, 81, .16, .3));
T.ricerche.forEach((t, i) => pizz(fx, s2 + t, [74, 78, 81][i], .13, .4, 7)); pizz(fx, s2 + T.piano, 86, .14, .3); T.spunte.forEach((t, i) => pizz(fx, s2 + t, [78, 81, 86][i], .24, .3, 4)); [74, 78, 81, 86].forEach((m, i) => pizz(fx, s2 + T.esito1 + i * .06, m, .15, 0, 2.5));
batti(s4 + T.nome, 5, .09); batti(s4 + T.cognome, 4, .1); batti(s4 + T.email, 22, .045); carta(s4 + T.email + .9, .5, -.4); carta(s4 + T.cv, .7, .1); pizz(fx, s4 + T.cv + .05, 81, .15); timbro(s4 + T.candida + .15, .9); [78, 81, 86].forEach((m, i) => pizz(fx, s4 + T.candida + .2 + i * .07, m, .17, 0, 3));
soffio(s5 + T.legge, 1.8, .6); for (let i = 0; i < 14; i++) pizz(fx, s5 + T.legge + i * .13, [86, 90, 93, 88][i % 4], .035, i % 2 ? .5 : -.5, 12); [[4.4, 78], [6.8, 76], [T.voto + .2, 81]].forEach(([t, m]) => pizz(fx, s5 + t, m, .15, 0, 4)); timbro(s5 + T.scelta + .15, 1);
pizz(fx, s6 + T.piano2, 86, .14, .3); [78, 81, 86].forEach((m, i) => pizz(fx, s6 + T.esito2 + i * .07, m, .18, .2, 3)); pizz(fx, s6 + T.agenda + 1, 81, .15);
[1.6, 2.7].forEach((t, i) => pizz(fx, s7 + t, [78, 81][i], .14)); batti(s7 + T.live + 1.1, 24, .054); notifica(s7 + T.link2 + .1, 83, .16, .2);
batti(s8 + T.codice, 50, .066); [78, 83].forEach((m, i) => pizz(fx, s8 + T.completa + .1 + i * .1, m, .18, 0, 4));
[74, 78, 81, 86].forEach((m, i) => pizz(fx, s9 + T.dieci + i * .05, m, .13, -.3, 4)); batti(s9 + T.si + .4, 18, .054); notifica(s9 + T.invio + .1, 79, .15, .2);
batti(sA + T.scrive + .05, 30, .058); notifica(sA + T.invioLuca + .1, 79, .15, .2); soffio(sA + T.sblocco + .6, .8, .5); [74, 81, 86].forEach((m, i) => pizz(fx, sA + T.sblocco + 1 + i * .08, m, .19, 0, 2.8));
carta(sB + T.gira, .8, 0); [78, 83].forEach((m, i) => pizz(fx, sB + T.gira + .3 + i * .1, m, .19, 0, 3.5));
[1.3, 3].forEach((t, i) => pizz(fx, sC + t, [78, 81][i], .14)); timbro(sC + T.avanti + .1, 1.1); timbro(sC + T.assunta + .1, 1.2); [74, 78, 81, 86, 90].forEach((m, i) => pizz(fx, sC + T.assunta + .1 + i * .07, m, .18, 0, 2));
T.tappa.forEach((t, i) => { carta(sD + t - .3, .5, -.6 + i * .3); pizz(fx, sD + t, [74, 76, 78, 81, 86][i], .2, -.6 + i * .3, 4); clic(sD + t, .2, 0); }); timbro(sD + T.ritorno, .7); timbro(sD + T.principio, .6);
// chiusura: un accordo pieno che si spegne sul riepilogo
tappeto(fine - 4, 3.4, [50, 57, 62, 66], .06); basso(fine - 4, 3, 38, .34); cassa(fine - 4, .6); [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => pizz(mus, fine - 4 + i * .09, m, .17, i % 2 ? .4 : -.4, 1.5));
chiudi("giornata", [["voce1", s2 + T.voce1], ["voce2", s6 + T.voce2]], []);
