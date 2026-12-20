// Colonna sonora generata da codice: nessun campione, nessun diritto da pagare.
// Uso: node suono.mjs <ffmpeg> → public/presentazione/audio/
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import "../public/presentazione/tempi.js";
const T = globalThis.TEMPI, FF = process.argv[2], D = import.meta.dirname, USCITA = `${D}/../public/presentazione/audio`, SR = 48000, N = Math.ceil((T.durata + .6) * SR), Q = .6, BAR = 2.4, I = T.inizio;
const bus = () => [new Float32Array(N), new Float32Array(N)], mus = bus(), fx = bus(), rev = bus(), batt = bus();
let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 1073741823.5) - 1;
const hz = m => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2;
function nota(b, t, dur, f, vol, pan = 0, mand = 0) { const a = Math.round(t * SR), n = Math.round(dur * SR), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < n && a + i < N; i++) { if (a + i < 0) continue; const v = f(i / SR, i / n) * vol; b[0][a + i] += v * l; b[1][a + i] += v * r; if (mand) { rev[0][a + i] += v * l * mand; rev[1][a + i] += v * r * mand; } } }
const pizz = (b, t, m, vol, pan = 0, dec = 5) => { const f = hz(m); nota(b, t, 1.4, x => Math.min(1, x / .004) * Math.exp(-x * dec) * (Math.sin(TAU * f * x) + .45 * Math.sin(TAU * 2 * f * x) * Math.exp(-x * 6) + .2 * Math.sin(TAU * 3 * f * x) * Math.exp(-x * 11) + .07 * Math.sin(TAU * 5 * f * x) * Math.exp(-x * 18)), vol, pan, .45); };
const tappeto = (t, dur, ms, vol) => ms.forEach((m, k) => [-1, 1].forEach(s => { const f = hz(m) * (1 + s * .0022); nota(mus, t, dur + .9, x => { const e = Math.min(1, x / .7) * Math.min(1, Math.max(0, (dur + .9 - x) / .9)); let v = 0; for (let h = 1; h <= 5; h++) v += Math.sin(TAU * f * h * x + h * k) / (h ** 1.75); return e * v; }, vol, s * .6, .35); }));
const basso = (t, dur, m, vol) => { const f = hz(m); nota(mus, t, dur, x => Math.min(1, x / .012) * Math.min(1, (dur - x) / .05) * Math.exp(-x * 1.1) * (Math.sin(TAU * f * x) + .3 * Math.sin(TAU * 2 * f * x) + .1 * Math.sin(TAU * 3 * f * x)), vol); };
const cassa = (t, v) => nota(batt, t, .32, x => Math.sin(TAU * (48 * x + 5.2 * (1 - Math.exp(-x * 32)))) * Math.exp(-x * 11) * Math.min(1, x / .002), v);
const piatto = (t, v, pan) => { let z = 0; nota(batt, t, .07, x => { const w = rnd(), y = w - z; z = w; return y * Math.exp(-x * 75); }, v, pan); };
const schiocco = (t, v) => { let l = 0, z = 0; nota(batt, t, .2, x => { const w = rnd(); l += .35 * (w - l); const y = l - z; z = l; return y * Math.exp(-x * 24) * Math.min(1, x / .002); }, v, 0, .5); };
// effetti
const clic = (t, v = .5, pan = 0) => { nota(fx, t, .03, x => (rnd() * .6 + Math.sin(TAU * 2300 * x)) * Math.exp(-x * 260), v, pan); nota(fx, t + .055, .03, x => (rnd() * .5 + Math.sin(TAU * 1700 * x)) * Math.exp(-x * 300), v * .55, pan); };
const notifica = (t, m, v, pan) => { pizz(fx, t, m, v, pan, 12); pizz(fx, t + .07, m + 5, v * .8, pan, 12); };
const soffio = (t, dur, v) => { let a = 0, b = 0; nota(fx, t, dur, (x, k) => { const c = .02 + .16 * Math.sin(Math.PI * k) ** 2; a += c * (rnd() - a); b += c * (a - b); return b * Math.sin(Math.PI * k) ** 1.5; }, v * 3.2, 0, .2); };
const timbro = (t, v = 1) => { nota(fx, t, .5, x => Math.sin(TAU * (62 * x + 3 * (1 - Math.exp(-x * 40)))) * Math.exp(-x * 9), .75 * v, 0, .25); let l = 0; nota(fx, t, .09, x => { l += .3 * (rnd() - l); return l * Math.exp(-x * 45); }, 1.1 * v, 0, .4); };
const carta = (t, v, pan) => { let l = 0; nota(fx, t, .14, (x, k) => { l += .5 * (rnd() - l); return l * Math.sin(Math.PI * k) ** 2; }, v, pan); };

// --- musica: Re, La, Si minore, Sol ---
const ACC = [[50, [62, 66, 69, 74]], [49, [61, 64, 69, 73]], [47, [59, 62, 66, 71]], [43, [59, 62, 67, 71]]];
const blocchi = [ // da, a, tappeto, arpeggio, basso, batteria
  [I[1], I[2], .05, .12, .0, 0], [I[2], I[3], .045, .14, .26, 1], [I[3], I[3] + 14.4, .032, 0, 0, 0], [I[3] + 14.4, I[4], .05, .13, .24, 1],
  [I[4], I[5], .05, .16, .3, 2], [I[5], I[5] + 9.6, .048, .12, .24, 1], [I[5] + 9.6, I[6], .05, .16, .3, 2], [I[6], I[6] + 7.2, .036, .04, 0, 0], [I[6] + 7.2, I[7], .05, .14, .26, 1], [I[7], I[8], .052, .15, .28, 1], [I[8], I[9], .052, .16, .3, 2], [I[9], I[10], .048, .12, .24, 1],
  [I[10], I[10] + 7.2, .028, 0, 0, 0], [I[10] + 7.2, I[11], .05, .13, .28, 1], [I[11], I[12], .058, .18, .33, 2], [I[13], I[13] + 9.6, .052, .15, .28, 1]];
for (const [da, a, pv, av, bv, dr] of blocchi) for (let t = da; t < a - .01; t += BAR) {
  const n = Math.round((t - I[1]) / BAR), [rt, ch] = ACC[((n % 4) + 4) % 4], dur = Math.min(BAR, a - t);
  tappeto(t, dur, ch.slice(0, 3), pv);
  if (av) [0, 1, 2, 3, 1, 2, 3, 2].forEach((k, i) => { if (i * .3 < dur) pizz(mus, t + i * .3, ch[k] + (i == 6 ? 12 : 0), av * (i % 2 ? .75 : 1), i % 2 ? .45 : -.45, 4.5); });
  if (bv) [0, 1.2, 1.8].forEach(x => x < dur && basso(t + x, x == 0 ? 1.1 : .55, rt - 12 + (rt < 45 ? 12 : 0), bv));
  if (dr) for (let b = 0; b < 4; b++) { if (b * Q >= dur) break; if (dr == 2 || b % 2 == 0) cassa(t + b * Q, dr == 2 ? .5 : .36); if (dr == 2 && b % 2) schiocco(t + b * Q, .55); piatto(t + b * Q + .3, dr == 2 ? .16 : .09, .3); if (dr == 2) piatto(t + b * Q, .07, -.3); }
}
// scena 1: tensione che cresce e si spegne di colpo
nota(mus, 0, 6.7, x => (Math.sin(TAU * 55 * x) + .6 * Math.sin(TAU * 58.3 * x) + .25 * Math.sin(TAU * 110.4 * x)) * Math.min(1, x / 1.5) * (.35 + .65 * x / 6.7) * Math.min(1, (6.7 - x) / .03), .11, 0, .1);
T.fogli.forEach((t, i) => { carta(t, .5, i % 2 ? .4 : -.4); notifica(t + .04, [79, 76, 81, 74, 83, 78][i % 6], .1 + i * .008, i % 2 ? .6 : -.6); });
for (let t = 4.7, i = 0; t < 6.6; t += Math.max(.075, .22 - i * .012), i++) notifica(t, [84, 79, 88, 81, 86][i % 5], .09 + i * .004, i % 2 ? .8 : -.8);
soffio(I[1] - .25, 1.5, .9); timbro(I[1] + 1.1, .7); [74, 78, 81].forEach(m => pizz(fx, I[1] + 1.1, m, .12, 0, 2.2));
[0, 1, 2, 3, 4].forEach(i => pizz(fx, I[1] + 1.5 + i * .3, [74, 76, 78, 81, 86][i], .13, -.4 + i * .2, 5));
I.slice(2).forEach(t => soffio(t - .5, 1, .55));
T.clic.forEach((t, i) => clic(I[2] + t, .42 + i * .022, .3)); for (let i = 0; i < 12; i++) clic(I[2] + T.clic[1] + .18 + i * .066, .09, .2);
const s4 = I[3]; pizz(fx, s4 + .6, 81, .12); pizz(fx, s4 + .72, 88, .1); pizz(fx, s4 + T.piano, 76, .12); pizz(fx, s4 + T.piano + .1, 83, .12); clic(s4 + T.avvia, .65, .3);
T.spunte.forEach((t, i) => pizz(fx, s4 + t, [78, 81, 86][i], .24, .3, 4)); [74, 78, 81, 86].forEach((m, i) => pizz(fx, s4 + T.esito + i * .06, m, .14, 0, 2.5));
T.canali.forEach((t, i) => { carta(I[4] + t, .5, -.5); pizz(fx, I[4] + t, [74, 76, 78, 81][i], .12, -.4, 6); });
T.arrivi.forEach((t, i) => { carta(I[5] + t, .5, -.6 + i * .3); pizz(fx, I[5] + t, [74, 76, 78, 81, 83][i], .09, -.6 + i * .3, 8); }); soffio(I[5] + 3, .6, .4);
pizz(fx, I[5] + T.sintesi, 85, .1); pizz(fx, I[5] + T.sintesi + .1, 90, .08); clic(I[5] + T.scelta - .08, .5); timbro(I[5] + T.scelta); timbro(I[5] + T.scarta, .5);
timbro(I[6] + T.conoscitivo, .6); pizz(fx, I[6] + 1.1, 81, .1); pizz(fx, I[6] + 1.2, 88, .09); timbro(I[6] + T.evento, .7);[78, 81, 86].forEach((m, i) => pizz(fx, I[6] + T.evento + i * .07, m, .17, .3, 3.5));
T.voci.forEach((t, i) => pizz(fx, I[7] + t + .3, [78, 79, 81, 83][i], .15, .2, 6));
T.tipi.forEach((t, i) => pizz(fx, I[8] + t, [74, 76, 78, 81, 86][i], .11, -.5, 7)); pizz(fx, I[8] + 3, 85, .1, -.4); notifica(I[8] + T.link, 81, .16, 0); for (let i = 0; i < 24; i++) clic(I[8] + T.codice + i * .08 + (i % 3) * .014, .08, 0);
pizz(fx, I[8] + T.corretta + .2, 83, .15, .5, 5); pizz(fx, I[8] + T.proposta + .1, 85, .1, .5); timbro(I[8] + T.voto, .9);
T.inviati.forEach((t, i) => pizz(fx, I[9] + t, [74, 86][i], .19, i ? .5 : -.5, 3));
for (let t = 1.2; t < 6.7; t += 1.2) { cassa(I[10] + t, .42); cassa(I[10] + t + .22, .24); } // battito nel vuoto
clic(I[10] + T.avanti - .08, .7); timbro(I[10] + T.avanti, 1.15); timbro(I[10] + T.finale, .5); timbro(I[10] + T.assunto, .95);[74, 78, 81, 86, 90].forEach((m, i) => pizz(fx, I[10] + T.assunto + i * .07, m, .16, 0, 2.2));
T.frasi.forEach((t, i) => { timbro(I[11] + t, .75); [[62, 69, 78], [64, 73, 81], [66, 74, 86]][i].forEach(m => pizz(fx, I[11] + t, m, .16, 0, 2.5)); });
timbro(I[12] + T.segno, .9); tappeto(I[12], 5.6, [50, 57, 62, 66], .06); basso(I[12] + T.segno, 3.5, 38, .34);[62, 66, 69, 74, 78, 81, 86].forEach((m, i) => pizz(mus, I[12] + T.titolo + i * .12, m, .17, i % 2 ? .4 : -.4, 1.5));
T.tappa.forEach((t, i) => { pizz(fx, I[13] + t, [74, 76, 78, 81, 83, 86][i], .15, -.6 + i * .24, 5); clic(I[13] + t, .22, -.6 + i * .24); }); timbro(I[13] + T.tappa[5] + .7, .7);
soffio(I[13] + T.ritorno, 1.2, .4); timbro(I[13] + T.ritorno + .5, .6); tappeto(I[13] + 9.6, 3.6, [50, 57, 62, 66], .06); basso(I[13] + 9.6, 3.2, 38, .3); [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => pizz(mus, I[13] + 9.6 + i * .12, m, .15, i % 2 ? .4 : -.4, 1.5));

// riverbero: quattro linee di ritardo con smorzamento
const umido = bus(); [0, 1].forEach(c => [1557, 1873, 2269, 2711].forEach((d, k) => { d += c * 37; const L = new Float32Array(d); let j = 0, lp = 0; const g = .8 - k * .012; for (let i = 0; i < N; i++) { const y = L[j]; lp += .38 * (y - lp); L[j] = rev[c][i] + rev[1 - c][i] * .15 + lp * g; umido[c][i] += y * .2; j = (j + 1) % d; } }));
// voci: la musica si abbassa da sola mentre si parla
const voce = [new Float32Array(N), new Float32Array(N)], forza = new Float32Array(N);
for (const [n, t] of [["voce1", s4 + T.voce1], ["voce2", I[6] + T.voce2]]) { const b = execFileSync(FF, ["-v", "error", "-i", `${D}/audio/${n}.mp3`, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { maxBuffer: 1e8 }), a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), o = Math.round(t * SR); for (let i = 0; i < a.length; i++) { voce[0][o + i] += a[i] * 1.35; voce[1][o + i] += a[i] * 1.35; } for (let i = -0.3 * SR | 0; i < a.length + .2 * SR; i++) forza[o + i] = 1; }
const esce = new Float32Array(N * 2); let k = 0, picco = 0;
for (let i = 0; i < N; i++) { k += (forza[i] - k) * .00006; const s = i / SR, muto = s > 6.7 && s < I[1] - .25 ? 0 : 1, fine = Math.min(1, Math.max(0, (T.durata - s) / 1.4)), g = 1 - .45 * k; for (const c of [0, 1]) { const v = ((mus[c][i] * .95 + batt[c][i] * .8) * g + fx[c][i] * .8 + umido[c][i] * .75 * g * (muto || .25) + voce[c][i]) * fine; esce[i * 2 + c] = Math.tanh(v * .95); picco = Math.max(picco, Math.abs(v)); } }
console.log("picco prima del limite", picco.toFixed(2));
const codifica = (dati, nome, filtro) => { const f = `${D}/audio/grezzo.f32`; fs.writeFileSync(f, Buffer.from(dati.buffer)); execFileSync(FF, ["-y", "-v", "error", "-f", "f32le", "-ar", String(SR), "-ac", "2", "-i", f, "-af", filtro, "-ar", String(SR), "-c:a", "aac", "-b:a", "192k", "-t", String(T.durata), "-movflags", "+faststart", `${USCITA}/${nome}.m4a`]); fs.rmSync(f); };
const volume = "highpass=f=28,loudnorm=I=-16:TP=-1.5:LRA=11";
codifica(esce, "colonna-sonora", volume);
// modalità presentazione: stessa traccia, ma la musica si spegne dove la scena si ferma e riparte subito dopo
const soste = esce.slice(); for (const f of T.ferme) for (let i = Math.round((f - .9) * SR); i < (f + .25) * SR && i < N; i++) { const s = i / SR, g = s < f ? Math.max(0, (f - .12 - s) / .78) : Math.min(1, (s - f) / .25); soste[i * 2] *= g; soste[i * 2 + 1] *= g; }
codifica(soste, "colonna-presentazione", volume);
