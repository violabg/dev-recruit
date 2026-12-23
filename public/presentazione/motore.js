// Motore comune ai tre video: mattoni delle scene, figure e montaggio sul tempo.
window.Motore = (() => {
const { curva, posa } = Linea, B = 800, PAN = 0.95;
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

// mattoni ripresi dalle schermate dell'app
const tocca = t => `<span class="tocca">Tocca a te</span><small>${t}</small>`;
const carta = (nome, stato, turno, punto = "#197BB8", x = "") => `<div class="carta" ${x}><b><i style="background:${punto}"></i>${nome}</b><p>${stato}</p><p>${turno}</p></div>`;
const colonna = (nome, n, carte) => `<div class="colonna"><h4>${nome} <span>${n}</span></h4>${carte}</div>`;
const pianoSessione = (t0, tc) => `<div class="pianino"><b>Pianifica sessione Tecnico: Sofia Riva</b><p>Giovedì alle 10:00, con Marco Rossi e Luca Ferri</p><div style="position:relative;height:52px"><span class="avvia" data-a="out:${tc + .25}:.15">Avvia piano</span><span class="fine" data-a="in:${tc + .4}:.2">${spunta} Tutti i passaggi completati</span></div><svg class="l" style="width:640px;height:200px" viewBox="0 0 640 200">${anello(110, 142, tc)}</svg></div>`;
// parti animate di una scena
function parti(el, i) {
  const id = {}; el.querySelectorAll("[data-id]").forEach(e => id[e.dataset.id] = e);
  return { el, i, id, dentro: el.firstChild, fissi: [...el.querySelectorAll(".logo,.strip")],
    anim: [...el.querySelectorAll("[data-a]")].map(e => ({ e, l: e.dataset.a.split(";").map(s => { const [k, a, d, z] = s.split(":"); return { k, a: +a, d: +d, z }; }) })),
    tratti: [...el.querySelectorAll("[data-tratti]")].map(e => { const [a, d, x, y] = e.dataset.tratti.split(":").map(Number); return { e, a, d, x, y }; }),
    anelli: [...el.querySelectorAll("[data-anello]")].map(e => ({ e, t: +e.dataset.anello })), parole: [...el.querySelectorAll("[data-w]")].map(e => ({ e, t: +e.dataset.w })),
    fogli: [...el.querySelectorAll("[data-foglio]")], corre: [...el.querySelectorAll("[data-corre]")] };
}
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
// porta una scena al secondo l
function aggiorna(s, l) {
  s.anim.forEach(q => anima(q, l)); s.tratti.forEach(q => { const k = out(p(l, q.a, q.d)); q.e.setAttribute("x", q.x); q.e.setAttribute("width", (q.y - q.x) * k); });
  s.anelli.forEach(q => { const k = p(l, q.t, .55); q.e.setAttribute("r", 8 + 46 * out(k)); q.e.style.opacity = k > 0 && k < 1 ? 1 - k : 0; }); s.parole.forEach(q => q.e.classList.toggle("e", l >= q.t));
}
// monta le scene sul palco e restituisce le loro parti; speciali[i](scena, secondiNellaScena, secondiTotali)
function monta(T, SCENE, speciali) {
const FINE = [...T.inizio.slice(1), T.durata];
const palco = document.getElementById("palco");
palco.innerHTML = SCENE.map(([c, f], i) => `<section class="scena ${c}" data-s="${i}"><div class="dentro">${f()}</div></section>`).join("");
const S = [...palco.children].map(parti);
function mostra(t) {
  t = cl(t, 0, T.durata - .001);
  S.forEach((s, i) => {
    const a = T.inizio[i], z = FINE[i], pan = i > 1, entra = pan ? io(p(t, a - PAN / 2, PAN)) : t >= a ? 1 : 0, esce = i == 0 ? (t >= z ? 1 : 0) : i < S.length - 1 ? io(p(t, z - PAN / 2, PAN)) : 0;
    const vis = entra > 0 && esce < 1; s.el.style.display = vis ? "" : "none"; if (!vis) return;
    const x = (1 - entra) * 2010 - (i == 0 ? 0 : esce * 2010); s.el.style.transform = `translateX(${x.toFixed(2)}px)`; s.el.style.zIndex = i;
    s.fissi.forEach(e => e.style.transform = `translateX(${(-x).toFixed(2)}px)`);
    const l = t - a; aggiorna(s, l);
    speciali[i]?.(s, l, t);
  });
}
window.mostra = mostra;
return S;
}
return { B, curva, posa, cl, p, out, io, back, mix, svg, path, tratti, tappe, strip, logo, box, h1, segno, mic, spunta, anello, detta, groviglio, nodo, teso, fogli, foglio, onda, tocca, carta, colonna, pianoSessione, parti, aggiorna, monta };
})();
