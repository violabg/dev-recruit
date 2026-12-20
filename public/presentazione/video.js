(() => {
const { curva, posa } = Linea, T = TEMPI, B = 800, FINE = [...T.inizio.slice(1), T.durata], PAN = 0.95;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const p = (t, a, d) => cl((t - a) / d);
const out = x => 1 - Math.pow(1 - x, 3), io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const mix = (a, b, k) => a + (b - a) * k;

// --- mattoni ---
const svg = (...x) => `<svg class="l" viewBox="0 0 1920 1080">${x.join("")}</svg>`;
const path = (pts, a, x = "") => `<path pathLength="1" d="${curva(pts)}" data-a="${a}" ${x}/>`;
const tratti = (pts, a, id) => `<clipPath id="${id}"><rect x="0" y="0" width="0" height="1080" data-tratti="${a}:${Math.min(...pts.map(q => q[0])) - 8}:${Math.max(...pts.map(q => q[0])) + 8}"/></clipPath><path d="${curva(pts)}" clip-path="url(#${id})" stroke-dasharray="2 15"/>`;
const tappe = ["Posizione", "Candidature", "Triage", "Fasi", "Decisione finale"];
const strip = i => `<div class="strip">${tappe.map((t, k) => `<span class="${k < i ? "f" : k == i ? "o" : ""}">${t}</span>`).join("")}</div>`;
const logo = `<img class="logo" src="presentazione/risorse/spindox-logo.png" alt="Spindox">`;
const box = (x, y, w, html, a = "", st = "") => `<div class="a" style="left:${x}px;top:${y}px;${w ? `width:${w}px;` : ""}${st}" ${a ? `data-a="${a}"` : ""}>${html}</div>`;
const h1 = (html, a, x = 96, y = 84, fs = 88) => `<h1 style="left:${x}px;top:${y}px;font-size:${fs}px" data-a="${a}">${html}</h1>`;
const segno = (x, y, w, h, t, a, st = "") => `<div class="segno" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${st}" data-a="${a}">${t}</div>`;
const mic = `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`;
const spunta = `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>`;
const anello = (x, y, t) => `<g transform="translate(${x} ${y})"><circle r="10" data-anello="${t}" stroke-width="3" fill="none"/><circle r="7" data-a="in:${t}:.05;out:${t + .7}:.4" fill="var(--linea)" stroke="none"/></g>`;
// frase detta: ogni parola si evidenzia quando viene pronunciata
const detta = (gruppi, t0) => { const parole = gruppi.flatMap(([txt, a, b]) => { let c = 0; return txt.split(" ").map(x => { const t = t0 + mix(a, b, c / txt.length); c += x.length + 1; return [x, t]; }); });
  return parole.map(([x, t], i) => `<span class="w" data-w="${t.toFixed(2)}">${i ? "" : "«"}${x}${i == parole.length - 1 ? "»" : " "}</span>`).join(""); };
let seme = 7; const r = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
const groviglio = (x, y, w, h, n) => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + r() * .9, q = .35 + r() * .65; return [x + w / 2 + Math.cos(a) * w / 2 * q, y + h / 2 + Math.sin(a) * h / 2 * q]; });
const nodo = [[-140, B], [0, B], [180, 790], ...groviglio(330, 350, 1330, 530, 44), [1740, 790], [1920, B], [2060, B]];
const teso = nodo.map((_, i) => [mix(-140, 2060, i / (nodo.length - 1)), B]);
const fogli = [[400, 500, 220, 250, "CV", 5], [800, 420, 300, 160, "Email", 3], [1250, 620, 280, 180, "Calendario", 4], [1400, 360, 220, 160, "Appunti", 3], [840, 700, 240, 130, "Chat", 2], [620, 380, 200, 130, "Email", 2], [1130, 400, 200, 220, "CV", 4], [560, 700, 240, 130, "Appunti", 2], [1080, 720, 220, 130, "Email", 2], [1560, 560, 200, 220, "CV", 4], [250, 640, 240, 130, "Chat", 2], [720, 560, 260, 150, "Calendario", 3]];
const foglio = ([x, y, w, h, t, n], i) => `<div class="foglio" data-foglio="${i}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${t}${Array.from({ length: n }, (_, k) => `<i style="width:${[100, 78, 90, 60][k % 4]}%"></i>`).join("")}</div>`;

// onda della voce: il volume reale scorre lungo la linea
const onda = (voce, t, x0, x1, amp) => { const e = VOCI[voce], q = []; for (let x = x0; x <= x1; x += 6) { const k = (x - x0) / (x1 - x0), tt = t - k * .9, v = e[Math.round(tt * 50)] || 0, v2 = e[Math.round(tt * 50) + 2] || 0; q.push(`${x} ${(B + Math.sin(x * .085 - t * 16) * amp * (v + v2) / 2 * Math.sin(Math.PI * k)).toFixed(1)}`); } return `M-140 ${B}L` + q.join("L") + `L2060 ${B}`; };

const X2 = [860, 1075, 1290, 1505, 1720];
// scena 3: due schermate in colonna, la linea passa da un clic all'altro
const A3 = { x: 752, y: 96, k: 1072 / 1185 }, B3 = { x: 864, y: 1010, k: 960 / 1185 };
const q3 = (o, x, y) => [o.x + x * o.k, o.y + y * o.k], C3 = [[420, 800], q3(A3, 409, 388), q3(A3, 960, 373), [1180, 935],
  q3(B3, 110, 286), q3(B3, 150, 290), q3(B3, 190, 284), q3(B3, 330, 450), q3(B3, 150, 500), q3(B3, 150, 543), q3(B3, 770, 537), q3(B3, 555, 537), [1560, 1700]];
const L3 = (() => { const v = [[-140, B], [200, B]], idx = []; C3.forEach((c, i) => { const a = v[v.length - 1], d = Math.hypot(c[0] - a[0], c[1] - a[1]); if (i && d > 90) v.push([(a[0] + c[0]) / 2 + (i % 2 ? 46 : -46), (a[1] + c[1]) / 2 + (i % 2 ? 34 : -20)]); idx.push(v.length); v.push(c); }); v.push([1800, 1700], [2060, 1700]); return { v, idx }; })();

const SCENE = [
["verde", () => svg(`<path data-id="nodo" pathLength="1"/>`) + fogli.map(foglio).join("") + h1("Una selezione.", "up:.3:.7;out:6.75:.3") + h1("Decine di passaggi sparsi.", "up:2.2:.7;out:6.75:.3", 96, 181) + logo],
["verde", () => svg(`<path data-id="tesa" pathLength="1"/>`) + X2.map((x, i) => segno(x - 34, B - 13, 68, 26, "", `pop:${1.5 + i * .3}:.4`, "background:#fff") + box(x - 110, B + 34, 220, tappe[i], `up:${1.6 + i * .3}:.5`, "text-align:center")).join("") + h1("DevRecruit<br>li mette in fila.", "up:.5:.7", 96, 84, 104) + logo],
["crema", () => `<div data-id="rullo" class="a" style="left:0;top:0;width:1920px;height:1800px"><img class="app" style="left:${A3.x}px;top:${A3.y}px;width:1072px" src="presentazione/risorse/app-nuova-posizione.png"><div class="scritto" data-id="scritto" style="left:${A3.x + 76 * A3.k}px;top:${A3.y + 376 * A3.k}px"></div>
 <img class="app" data-id="seconda" style="left:${B3.x}px;top:${B3.y}px;width:960px" src="presentazione/risorse/app-fase.png">
 <div class="menu" style="left:${B3.x + 57 * B3.k}px;top:${B3.y + 478 * B3.k}px;width:380px" data-a="in:5.75:.1;out:6.75:.2"><div>Marco Rossi</div><div>Luca Ferri</div></div>
 <svg class="l" style="height:1900px" viewBox="0 0 1920 1900"><path data-id="clic" pathLength="1" d="${curva(L3.v)}"/>${C3.map((c, i) => anello(c[0], c[1], T.clic[i])).join("")}</svg><div class="chip" style="left:${C3[0][0] - 130}px;top:${C3[0][1] - 33}px">Nuova posizione</div><div class="chip" style="left:${C3[3][0] - 125}px;top:${C3[3][1] - 33}px">Prepara la fase</div><div class="chip" style="left:${C3[12][0] - 80}px;top:${C3[12][1] - 33}px">Pubblica</div></div>`
 + h1("Puoi farlo<br>a mano…", "up:.1:.6") + `<div class="conta" style="left:96px;top:340px"><b data-id="nclic">0</b><span>clic</span></div><div class="conta" style="left:330px;top:340px"><b data-id="npag">1</b><span>pagine</span></div>` + box(96, 540, 480, "e tutto da scrivere", "up:6.4:.5", "font-size:34px") + logo + strip(0)],
["verde", () => `<div class="piano"></div>` + svg(`<path data-id="onda1"/>`) + h1("…oppure dirlo.", "up:.2:.6")
 + `<div class="detta" style="left:96px;top:250px;width:960px">${detta([["Crea una posizione Backend Engineer,", 0, 2.48], ["assunzione interna,", 2.7, 3.88], ["percorso standard.", 4.08, 5.38], ["Al colloquio tecnico metti Marco Rossi e Luca Ferri.", 5.67, 8.9], ["In checklist:", 9.3, 10.05], ["API,", 10.46, 11.12], ["database e test.", 11.25, 12.59], ["Poi pubblica.", 13.03, 13.93]], T.voce1)}</div>`
 + box(96, 632, 0, `${mic}Anna, la responsabile, parla all’assistente`, `in:.6:.4;out:15.3:.3`, "display:flex;gap:14px;align-items:center")
 + `<div class="scheda" style="left:1150px;top:210px" data-a="up:${T.piano}:.7"><img src="presentazione/risorse/app-piano.png" style="width:674px;display:block">
   ${[240, 312, 386].map((y, i) => `<div class="ok" style="left:${35}px;top:${y * .8446 - 15}px" data-a="pop:${T.spunte[i]}:.35">${spunta}</div>`).join("")}<div class="tre" data-id="tre">0/3</div>
   <div class="fatto" data-a="in:${T.spunte[2] + .1}:.3">Tutti i passaggi completati</div>
   <svg class="a" style="left:0;top:0;overflow:visible;--linea:#2C9CE2;stroke:#2C9CE2" width="674" height="440">${anello(110, 400, T.avvia)}</svg></div>`
 + `<div class="conta riga" style="left:1150px;top:672px" data-a="up:${T.esito}:.6"><b>1</b><span>frase</span></div>` + box(96, 640, 900, "Posizione creata, fase preparata, annuncio aperto.", `up:${T.esito + .3}:.6`, "font-size:34px") + logo + strip(0)],
["crema", () => { const Y = [370, 500, 630, B], can = ["Modulo pubblico", "Link dell’annuncio", "Inserimento a mano", "Altre posizioni"];
  const c = Y.map(y => y == B ? [[-140, B], [1120, B]] : [[-140, y], [0, y], [420, y], [640, y], [900, (y + B) / 2], [1120, B]]);
  return svg(...c.map((v, i) => path(v, `draw:${i == 3 ? -.9 : T.canali[i]}:1.5`, i < 3 ? `opacity=".6" data-id="can${i}"` : `data-id="can3"`)), path([[1118, B], [1290, B], ...posa("sofia", 1290, B, 1.3).slice(1), [1800, B], [1920, B], [2060, B]], "draw:2.5:2.4"))
  + [0, 1, 2, 3, 4, 5, 6, 7].map(i => `<div class="corre" data-corre="${i}"></div>`).join("")
  + can.map((t, i) => box(96, Y[i] - 54, 0, t, `up:${T.canali[i]}:.5`, "font-size:32px;font-weight:600")).join("") + h1("Da ogni canale, un solo posto.", "up:.1:.6")
  + box(1290, B + 30, 0, `<b>Sofia Riva</b> <span class="t">&nbsp;Backend Engineer</span>`, "up:4.4:.5") + logo + strip(1); }],
["crema", () => svg(path([[-140, B], [300, B], [1200, B]], "draw:-.2:1.6"), path([[1198, B], [1330, B], ...posa("anna", 1440, B, 1.12), [1860, B], [1920, B], [2060, B]], "draw:3.3:1.7"), tratti([[400, B], [460, 815], [515, 880], [572, 898]], `${T.scarta - .5}:.5`, "t6")) + h1("Triage: chi passa ai colloqui?", "up:.1:.6") + h1("L’AI riassume, Anna sceglie.", "up:4:.6", 96, 190, 60)
 + ["Sofia Riva", "Tommaso Villa", "Irene Costa", "Giorgio Neri", "Nadia Serra"].map((n, i) => `<div class="cv" style="left:${96 + i * 345}px" data-a="up:${T.arrivi[i]}:.45${i ? `;out:${3.1 + (4 - i) * .09}:.3` : ""}"><b>${n}</b><div class="t">Curriculum Vitae</div>${Array.from({ length: 8 }, (_, k) => `<i style="width:${[100, 86, 94, 62, 100][(k + i) % 5]}%"></i>`).join("")}${i ? "" : '<u data-id="scan"></u>'}</div>`).join("")
 + box(460, 330, 800, `<span class="e">Sintesi AI del CV</span>`, `wipe:${T.sintesi}:.4`, "font-size:26px") + box(960, 322, 300, "Affinità CV &nbsp;<b>8/10</b>", `up:${T.sintesi + .4}:.5`, "text-align:right;font-size:30px")
 + box(460, 388, 800, `<b>Punti di forza</b><br>API REST con Node.js e TypeScript, gestione dei duplicati, query PostgreSQL.`, `up:${T.sintesi + .9}:.5`, "border-top:1.5px solid var(--filo);padding:18px 0")
 + box(460, 548, 800, `<b>Aspetti da verificare</b><br>Conduzione di un team e progetti su larga scala.`, `up:${T.sintesi + 1.9}:.5`, "border-top:1.5px solid var(--filo);padding:18px 0")
 + box(1440, B + 28, 0, `<b>Anna</b>, <span class="t">responsabile</span>`, "up:4.6:.5")
 + segno(640, B - 58, 400, 104, "In selezione", `stamp:${T.scelta}:.3`, "background:#00331E;color:#fff;font-size:40px")
 + segno(580, 874, 150, 48, "Scarta", `stamp:${T.scarta}:.3`, "background:#5c5c5c;color:#fff;font-size:26px")
 + box(756, 872, 0, `<b>Tommaso Villa</b>, manca esperienza backend.<br><span class="t">Serve sempre un motivo. Resta disponibile per altre posizioni.</span>`, `up:${T.scarta + .3}:.5`, "font-size:26px;line-height:1.5;white-space:nowrap") + logo + strip(2)],
["crema", () => { const g = ["lun 11", "mar 12", "mer 13", "gio 14", "ven 15"], x = 1010, w = 128, L = i => x + i * w + (i > 3 ? 174 : 0);
 return svg(`<path data-id="onda2"/>`, path([[1300, B], [1400, B], [1490, 785], [1540, 710], [1545, 562]], `draw:${T.evento - .35}:.45`), tratti([[1530, B], [1920, B]], `${T.evento + .2}:.7`, "t7")) + h1("Una frase, sessione pianificata.", "up:.1:.6")
 + `<div class="detta" style="left:96px;top:290px;width:800px">${detta([["Pianifica il colloquio tecnico di Sofia giovedì alle 10,", 0, 3.45], ["con Marco e Luca.", 3.67, 4.94]], T.voce2)}</div>` + box(96, 560, 0, `${mic}Anna all’assistente`, "in:.8:.4", "display:flex;gap:14px;align-items:center")
 + g.map((d, i) => `<div class="a" style="left:${L(i)}px;top:270px;width:${i == 3 ? 302 : w}px;height:450px;border-left:1.5px solid #BFBFBF;padding:0 14px;font-size:25px;${i == 3 ? "font-weight:700" : "color:#5c5c5c"}" data-a="in:${.5 + i * .08}:.4">${d}</div>`).join("")
 + `<div class="evento" style="left:${x + 3 * w + 1}px;top:380px" data-a="stamp:${T.evento}:.3"><b style="font-size:40px;line-height:1.1">10:00</b><br><b>Tecnico, Sofia Riva</b><br>Marco Rossi<br>Luca Ferri</div>`
 + segno(420, B - 34, 330, 64, "Conoscitivo: avanti", `stamp:${T.conoscitivo}:.3`, "background:#00331E;color:#fff;font-size:27px") + logo + strip(3); }],
["verde", () => `<div class="piano"></div>` + svg(path([[-140, B], [40, B], ...posa("marco", 90, B, 1), [420, B], ...posa("luca", 470, B, 1), [830, B], [1300, B], ...posa("sofia", 1490, B, 1.06, true), [1860, B], [1920, B], [2060, B]], "draw:-.5:3.6"))
 + h1("Stessa preparazione per tutti.", "up:.3:.6") + box(96, 200, 0, "Marco e Luca entrano nel colloquio con tutto pronto.", "up:1:.6", "font-size:34px")
 + ["Checklist della fase", "Domande dal CV di Sofia", "Note dettate a voce", "Esercizio dal vivo"].map((t, i) => box(880, 392 + i * 80, 500, `${t}<span data-a="pop:${T.voci[i] + .3}:.3">${i == 2 ? mic : spunta}</span>`, `up:${T.voci[i]}:.45`, "border-top:1.5px solid var(--filo);padding:17px 0;font-size:30px;display:flex;justify-content:space-between")).join("")
 + [["Marco", 90, "intervistatore"], ["Luca", 470, "intervistatore"], ["Sofia", 1490, "candidata"]].map(([n, x, r], i) => box(x, B + 28, 0, `<b>${n}</b>, <span class="t">${r}</span>`, `up:${1.4 + i * .5}:.5`)).join("") + logo + strip(3)],
["crema", () => { const X = [96, 700, 1304], W = 520, riga = "border-top:1.5px solid var(--filo);padding:11px 0;display:flex;justify-content:space-between;font-size:27px", capo = (i, t, a) => box(X[i], 226, W, t, `up:${a}:.5`, "font:400 44px/1.2 Caslon;letter-spacing:-.03em");
 return svg(path([[-140, B], [40, B], ...posa("marco", X[0], B, .5), [290, B], [600, B], ...posa("sofia", X[1], B, .5), [900, B], [1200, B], ...posa("marco", X[2], B, .5), [1500, B], [1920, B], [2060, B]], "draw:-.4:10.6:lin")) + h1("Un esercizio vero, durante la call.", "up:.1:.6")
 + capo(0, "Marco lo prepara", .6) + ["Scelta multipla", "Domande aperte", "Codice", "Scenari", "Un progetto reale"].map((t, i) => box(X[0], 300 + i * 60, W, `${t}<span class="t">${i == 4 ? "scelto a mano" : ""}</span>`, `up:${T.tipi[i]}:.4`, riga)).join("") + `<div class="a e" style="left:${X[0] + W - 10}px;top:312px;width:10px;height:216px" data-a="in:3:.4"></div>` + box(X[0] + 190, 676, 330, `<span class="e">Le domande può<br>scriverle l’AI</span>`, "wipe:3:.5", "text-align:right;line-height:1.5")
 + capo(1, "Sofia risponde", 4.2) + box(X[1], 306, W, `<span class="t">Marco, nella chat della call:</span><br><b style="color:#197BB8">Apri l’esercizio</b>`, `pop:${T.link}:.35`, "background:#fff;border:1.5px solid #d4d4d2;border-radius:14px 14px 14px 0;padding:13px 22px;font-size:25px")
 + box(X[1], 426, W, ["async function creaOrdine(o) {", "  const gia = await trova(o.id)", "  if (gia) return gia", "  return salva(o)", "}"].map((r, i) => `<div data-a="wipe:${T.codice + i * .5}:.5">${r}</div>`).join(""), `up:${T.codice - .3}:.4`, "background:#00331E;color:#fff;border-radius:14px;padding:16px 22px;font:400 21px/29px ui-monospace,Menlo,monospace;white-space:pre")
 + box(X[1] + 190, 690, 0, `${mic}<span>anche a voce</span>`, "up:7.4:.5", "display:flex;gap:12px;align-items:center")
 + capo(2, "Marco valuta", 8.5) + box(X[2], 300, W, `Scelta multipla<span style="display:flex;gap:10px;align-items:center">si corregge da sola ${spunta}</span>`, `up:${T.corretta}:.45`, riga + ";padding:22px 0") + box(X[2], 382, W, `Codice<span class="e" style="padding:0 .4em">l’AI propone 7</span>`, `up:${T.proposta}:.45`, riga + ";padding:22px 0") + box(X[2], 476, 300, "Marco conferma<br>o corregge", `up:${T.voto - .3}:.45`, "font-size:27px")
 + segno(X[2] + W - 170, 466, 170, 96, "8", `stamp:${T.voto}:.3`, "background:#00331E;color:#fff;font-size:60px")
 + [["Marco", "intervistatore", .9], ["Sofia", "candidata", 4.5], ["Marco", "intervistatore", 8.8]].map(([n, r, t], i) => box(X[i], B + 28, 0, `<b>${n}</b>, <span class="t">${r}</span>`, `up:${t}:.5`)).join("") + logo + strip(3); }],
["verde", () => `<div class="piano"></div>` + svg(path([[-140, B], [40, B], ...posa("marco", 96, B, 1), [420, B], [900, B], ...posa("luca", 1010, B, 1), [1340, B], [1920, B], [2060, B]], "draw:-.5:2.6")) + h1("Pareri indipendenti.", "up:.2:.6") + box(96, 200, 0, "Finché non invii il tuo, non vedi quello degli altri.", "up:.8:.6", "font-size:34px")
 + [["Marco", 96, "Ha individuato il rischio di ordini duplicati."], ["Luca", 1010, "Ha descritto test con richieste concorrenti."]].map(([n, x, f], i) => box(x, B + 28, 0, `<b>${n}</b>`, `up:${1 + i * .4}:.5`) + box(x + 330, 440, 440, f, `wipe:${1.6 + i * .5}:1.2`, "border-top:1.5px solid var(--filo);padding:20px 0;font-size:32px") + box(x + 330, 570, 440, `${spunta}<span>riscontro inviato</span>`, `pop:${T.inviati[i]}:.35`, "display:flex;gap:12px;align-items:center;font-weight:700;transform-origin:0 50%")).join("") + logo + strip(3)],
["verde", () => svg(path([[-140, B], [300, B], ...posa("anna", 520, B, 1.25), [900, B], [1000, B]], "draw:-.4:2.6"), path([[1000, B], [1920, B], [2060, B]], `draw:${T.avanti + .2}:2.9:lin`), tratti([[930, B], [980, 830], [1010, 890], [1060, 915]], `${T.avanti + .5}:.5`, "t9"))
 + h1("L’AI propone.", "up:.3:.6", 96, 84, 104) + h1("Decidi tu.", "up:3.6:.6", 752, 84, 104)
 + box(96, 340, 370, `<b>Marco</b><br><span class="t">Ha individuato il rischio di ordini duplicati.</span>`, "up:1.4:.5", "border-top:1.5px solid var(--filo);padding:18px 0;font-size:27px") + box(96, 490, 370, `<b>Luca</b><br><span class="t">Ha descritto test con richieste concorrenti.</span>`, "up:1.9:.5", "border-top:1.5px solid var(--filo);padding:18px 0;font-size:27px")
 + box(1000, 420, 820, "Anna legge i riscontri di tutti.<br>Nessun piano automatico decide al posto suo.", "up:3.6:.6", "font-size:34px;line-height:1.45")
 + segno(1000, B - 64, 330, 114, "Avanti", `stamp:${T.avanti}:.3`, "background:#fff;color:#00331E;font-size:54px") + segno(1390, B - 34, 200, 60, "Finale: avanti", `stamp:${T.finale}:.25`, "background:#fff;color:#00331E;font-size:25px") + segno(1640, B - 52, 230, 92, "Assunta", `stamp:${T.assunto}:.3`, "background:#fff;color:#00331E;font-size:42px")
 + box(1080, 894, 0, "Stop, sempre con un motivo", `in:${T.avanti + .8}:.4`, "color:var(--tenue);font-size:27px") + logo + strip(4)],
["verde", () => { const y = 560; return `<div data-id="mappa" class="a" style="inset:0;transform-origin:100% 52%">` + svg(path([[-140, y], [30, y], ...groviglio(40, y - 90, 90, 90, 9), [160, y], ...posa("anna", 200, y, .62), [430, y], ...posa("sofia", 560, y, .62), [780, y], ...posa("anna", 900, y, .62), [1100, y], ...posa("marco", 1180, y, .62), [1370, y], ...posa("luca", 1385, y, .62), [1580, y], ...posa("sofia", 1660, y, .62), [1920, y], [2060, y]], "in:0:.01", 'style="stroke-width:3.8"'))
 + [[200, 0], [560, 1], [900, 2], [1180, 3], [1660, 4]].map(([x, i]) => box(x, y + 22, 0, tappe[i], "", "font-size:27px;font-weight:600")).join("") + `</div>` + h1("Un’unica linea, dall’inizio alla fine.", "up:1.9:.6")
 + ["Tutto in un percorso", "Lo fai a voce", "Decidono le persone"].map((t, i) => box(96 + i * 590, 740, 560, i == 1 ? `<span class="e">${t}</span>` : t, `up:${T.frasi[i]}:.4`, "border-left:1.5px solid rgba(255,255,255,.6);padding:2px 0 22px 22px;font:400 50px/1.2 Caslon;letter-spacing:-.03em")).join("") + logo; }],
["verde", () => `<div class="piano"></div>` + svg(path([[-140, B], [300, B], [560, 770], [700, 600], [740, 400], [800, 300], [860, 314, 1]], "draw:-.3:1.9")) + segno(860, 250, 330, 64, "", `cresce:${T.segno}:.45`, "background:#2C9CE2")
 + h1("DevRecruit", `up:${T.titolo}:.7`, 856, 370, 132) + box(862, 540, 0, "Dalla posizione alla decisione.", `up:${T.titolo + .5}:.6`, "font-size:46px") + `<img class="a" style="left:862px;top:690px;width:330px;filter:brightness(0) invert(1)" src="presentazione/risorse/spindox-logo.png" data-a="in:${T.titolo + 1.2}:.7">` + box(862, 990, 0, "Copyright© 2026 Spindox. &nbsp; All rights reserved", `in:${T.titolo + 1.6}:.6`, "font-size:22px;color:var(--tenue)")],
["verde", () => { const X = [96, 392, 688, 984, 1280, 1570], y = 430, z = 790, ai = t => `<span class="e">${t}</span>`;
 const P = [["Posizione", "Anna", `La crea ${ai("a voce")}<br>o a mano.`], ["Fasi", "Marco e Luca", `Checklist, domande<br>ed esercizio,<br>${ai("anche con l’AI")}.`], ["Candidature", "Sofia", "Da ogni canale,<br>in un solo posto."], ["Triage", "Anna", `Legge la ${ai("sintesi AI")}<br>e sceglie chi passa.`], ["Colloqui", "Marco e Luca", "Esercizio dal vivo<br>e pareri indipendenti.<br>A ogni fase Anna decide<br>avanti o stop."], ["Decisione finale", "Anna", "Legge tutti i riscontri<br>e decide."]];
 const giro = Array.from({ length: 13 }, (_, i) => { const a = Math.PI / 2 - i * Math.PI / 6; return [1508 + Math.cos(a) * 46 + i * .8, y - 46 + Math.sin(a) * 46]; });
 return `<div class="piano"></div>` + svg(path([[-140, y], [400, y], [900, y], [1400, y], ...giro, [1640, y], [1920, y], [2060, y]], "draw:-.2:8.2:lin"), tratti([[1240, y], [1252, 520], [1250, 700], [1220, 775], [1130, z]], `${T.ritorno}:.5`, "ta"), tratti([[1545, y], [1556, 520], [1552, 700], [1500, 780], [1400, z], [1130, z]], `${T.ritorno}:.5`, "tb"), tratti([[780, z], [720, 775], [664, 700], [660, 520], [670, y]], `${T.ritorno + 1}:.5`, "tc"))
 + h1("Dalla posizione alla decisione.", "up:.1:.6")
 + P.map(([t, c, d], i) => h1(t, `up:${T.tappa[i]}:.5`, X[i], y - 94, 44) + segno(X[i], y - 13, 68, 26, "", `pop:${T.tappa[i]}:.4`, "background:#fff") + box(X[i], y + 34, 290, `<b>${c}</b><br>${d}`, `up:${T.tappa[i] + .2}:.5`, "font-size:25px;line-height:1.5")).join("")
 + segno(780, z - 34, 350, 68, "Scarta o Stop", `stamp:${T.ritorno + .5}:.3`, "background:#fff;color:#00331E;font-size:30px") + box(780, z + 50, 700, "Sempre con un motivo. La persona resta disponibile per altre posizioni.", `up:${T.ritorno + 1.3}:.5`, "font-size:25px;color:var(--tenue);white-space:nowrap") + segno(1690, y + 180, 170, 64, "Assunta", `stamp:${T.tappa[5] + .7}:.3`, "background:#fff;color:#00331E;font-size:32px")
 + logo; }],
];

// --- montaggio ---
const palco = document.getElementById("palco");
palco.innerHTML = SCENE.map(([c, f], i) => `<section class="scena ${c}" data-s="${i}"><div class="dentro">${f()}</div></section>`).join("");
const S = [...palco.children].map((el, i) => {
  const id = {}; el.querySelectorAll("[data-id]").forEach(e => id[e.dataset.id] = e);
  return { el, i, id, dentro: el.firstChild, fissi: [...el.querySelectorAll(".logo,.strip")],
    anim: [...el.querySelectorAll("[data-a]")].map(e => ({ e, l: e.dataset.a.split(";").map(s => { const [k, a, d, z] = s.split(":"); return { k, a: +a, d: +d, z }; }) })),
    tratti: [...el.querySelectorAll("[data-tratti]")].map(e => { const [a, d, x, y] = e.dataset.tratti.split(":").map(Number); return { e, a, d, x, y }; }),
    anelli: [...el.querySelectorAll("[data-anello]")].map(e => ({ e, t: +e.dataset.anello })), parole: [...el.querySelectorAll("[data-w]")].map(e => ({ e, t: +e.dataset.w })),
    fogli: [...el.querySelectorAll("[data-foglio]")], corre: [...el.querySelectorAll("[data-corre]")] };
});
// frazione della linea della scena 3 a cui si trova ogni clic
const F3 = (() => { const c = S[2].id.clic, L = c.getTotalLength(); return L3.idx.map(i => { const q = L3.v[i]; let m = 1e9, b = 0; for (let k = 0; k <= 1500; k++) { const z = c.getPointAtLength(L * k / 1500), d = Math.hypot(z.x - q[0], z.y - q[1]) + Math.abs(k / 1500 - i / L3.v.length) * 60; if (d < m) { m = d; b = k / 1500; } } return b; }); })();

function anima({ e, l }, t) {
  let op = 1, y = 0, sc = 1, tr = "", clip = "";
  for (const { k, a, d, z } of l) {
    const x = p(t, a, d);
    if (k == "draw") { const v = z == "lin" ? x : io(x); e.style.strokeDasharray = `${v} 2`; e.style.visibility = v > 0 ? "" : "hidden"; return; }
    if (k == "up") { op *= x; y = 44 * (1 - out(x)); } else if (k == "in") op *= x; else if (k == "out") op *= 1 - x;
    else if (k == "pop") { op *= cl(x * 3); sc = x ? back(x) : 0; } else if (k == "stamp") { op *= cl(x * 4); sc = 1 + 1.1 * Math.pow(1 - x, 3); tr = `rotate(${-5 * (1 - out(x))}deg)`; }
    else if (k == "wipe") clip = `inset(0 ${100 * (1 - out(x))}% 0 0)`; else if (k == "cresce") { op *= x > 0 ? 1 : 0; tr = `scaleX(${out(x)})`; e.style.transformOrigin = "0 50%"; }
  }
  e.style.opacity = op; e.style.transform = `translateY(${y.toFixed(2)}px) scale(${sc.toFixed(4)}) ${tr}`; if (clip) e.style.clipPath = clip;
}
const speciali = {
  0(s, t) { s.id.nodo.setAttribute("d", curva(nodo)); const x = p(t, 0, 5.6); s.id.nodo.style.strokeDasharray = `${.06 + .94 * Math.pow(x, 1.7)} 2`;
    s.fogli.forEach((e, i) => { const x = p(t, T.fogli[i], .3); e.style.opacity = x; e.style.transform = `scale(${x ? .7 + .3 * back(x) : 0}) rotate(${(i % 2 ? 1 : -1) * (1.5 + i % 3)}deg)`; }); },
  1(s, t) { const k = io(p(t, 0, 1.1)), a = p(t, 1.1, 1.3), v = out(a);
    if (k < 1) s.id.tesa.setAttribute("d", curva(nodo.map((q, i) => [mix(q[0], teso[i][0], k), mix(q[1], B, k)])));
    else { const f = posa("anna", 340, B, 1.05); s.id.tesa.setAttribute("d", curva([[-140, B], [200, B], ...f.map((q, i) => [mix(340 + 294 * i / (f.length - 1), q[0], out(p(t, 1.1, .5))), mix(B, q[1], v), q[2]]), [720, B], [860, B], [2060, B]])); } },
  2(s, t) { const c = T.clic, n = c.filter(x => t >= x).length; s.id.nclic.textContent = n; s.id.npag.textContent = t < c[0] ? 1 : t < c[2] ? 2 : t < c[3] ? 3 : 4;
    const su = p(t, c[2] + .15, .5); s.id.seconda.style.opacity = su; s.id.scritto.textContent = "Backend Engineer".slice(0, Math.round(16 * p(t, c[1] + .15, .8))); s.id.rullo.style.transform = `translateY(${-900 * io(p(t, c[2] + .15, 1.25))}px)`;
    let f; if (t < c[0]) f = mix(.02, F3[0], io(p(t, -.5, c[0] + .5))); else if (n >= 13) f = mix(F3[12], 1, out(p(t, c[12], .8))); else f = mix(F3[n - 1], F3[n], io(p(t, c[n - 1] + .08, c[n] - c[n - 1] - .12)));
    const da = F3[2] * .96 * io(p(t, c[2] + .05, .9)); s.id.clic.style.strokeDasharray = `${Math.max(.0001, f - da)} 2`; s.id.clic.style.strokeDashoffset = -da; },
  3(s, t) { s.id.onda1.setAttribute("d", onda("voce1", t - T.voce1, 0, 1600, 105)); s.id.tre.textContent = T.spunte.filter(x => t >= x).length + "/3"; },
  4(s, t) { s.corre.forEach((e, i) => { const c = s.id["can" + i % 4], L = c.getTotalLength(), x = p(t, T.canali[i % 4] + .9 + (i > 3 ? 1.1 : 0), 1.7), q = c.getPointAtLength(L * (.1 + .9 * io(x))); e.style.opacity = x > 0 && x < 1 ? 1 : 0; e.style.transform = `translate(${q.x - 26}px,${q.y - 12}px)`; }); },
  5(s, t) { const x = p(t, 4.1, 1.1); s.id.scan.style.top = 100 * x + "%"; s.id.scan.style.opacity = x > 0 && x < 1 ? 1 : 0; },
  6(s, t) { const fine = p(t, T.evento - .4, .05); const d = onda("voce2", t - T.voce2, 0, 1400, 80); s.id.onda2.setAttribute("d", fine ? `M-140 ${B}L1402 ${B}` : d.replace(/L2060 800$/, "L1402 800")); },
  11(s, t) { const k = io(p(t, -.2, 2.4)); s.id.mappa.style.transform = `translateY(${mix(B - 560, 0, k)}px) scale(${mix(1.9, 1, k)})`; },
};
function mostra(t) {
  t = cl(t, 0, T.durata - .001);
  S.forEach((s, i) => {
    const a = T.inizio[i], z = FINE[i], pan = i > 1, entra = pan ? io(p(t, a - PAN / 2, PAN)) : t >= a ? 1 : 0, esce = i == 0 ? (t >= z ? 1 : 0) : i < S.length - 1 ? io(p(t, z - PAN / 2, PAN)) : 0;
    const vis = entra > 0 && esce < 1; s.el.style.display = vis ? "" : "none"; if (!vis) return;
    const x = (1 - entra) * 2010 - (i == 0 ? 0 : esce * 2010); s.el.style.transform = `translateX(${x.toFixed(2)}px)`; s.el.style.zIndex = i;
    s.fissi.forEach(e => e.style.transform = `translateX(${(-x).toFixed(2)}px)`);
    const l = t - a; s.anim.forEach(q => anima(q, l)); s.tratti.forEach(q => { const k = out(p(l, q.a, q.d)); q.e.setAttribute("x", q.x); q.e.setAttribute("width", (q.y - q.x) * k); });
    s.anelli.forEach(q => { const k = p(l, q.t, .55); q.e.setAttribute("r", 8 + 46 * out(k)); q.e.style.opacity = k > 0 && k < 1 ? 1 - k : 0; }); s.parole.forEach(q => q.e.classList.toggle("e", l >= q.t));
    speciali[i]?.(s, l);
  });
}
window.mostra = mostra;
})();
