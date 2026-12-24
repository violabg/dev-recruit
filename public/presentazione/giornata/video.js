// "Una giornata in DevRecruit": l'app è sempre in scena. Una finestra con le schermate vere, una telecamera che si avvicina,
// un puntatore che clicca. Ogni persona ha il suo colore: quando cambia chi lavora, cambia il fondo.
(() => {
const { B, curva, posa, cl, p, out, io, back, mix, svg, path, tratti, h1, segno, mic, spunta, detta, onda, box, logo, parti, aggiorna } = Motore, T = TEMPI, I = T.inizio;
const APP = "presentazione/risorse/app/", GIU = 240, PIENA = [96, 48, 1728, 800], FINE = [...I.slice(1), T.durata];

// --- mattoni: le coordinate dentro la finestra sono i pixel dell'app, larga 1440 ---
const q = (x, y, w, h, st = "") => `left:${x}px;top:${y}px;width:${w}px;height:${h}px;${st}`;
const copri = (x, y, w, h, c, t, d = .25) => `<div class="copri" style="${q(x, y, w, h, `background:${c}`)}" data-a="out:${t}:${d}"></div>`;
const vela = (x, y, w, h, c, t, d, n) => `<div class="vela" style="${q(x, y, w, h, `background:${c}`)}" data-vela="${t}:${d}:${n}"></div>`;
const fuoco = (x, y, w, h, a, z) => `<div class="fuoco" style="${q(x, y, w, h)}" data-a="in:${a}:.3;out:${z}:.3"></div>`;
const vuoto = (x, y, w, h, testo, t) => `<div class="copri" style="${q(x, y, w, h, `box-sizing:border-box;background:#fff;border:1px solid #9aa19e;border-radius:6px;font:600 14px/${h - 2}px RedHat;text-align:center;color:#101010`)}" data-a="out:${t}:.1">${testo}</div>`;
const strato = (img, da, dentro = "", rivela = "") => ({ img, da, dentro, rivela });
const fatta = (x, y, t) => `<div class="fatta" style="left:${x - 10}px;top:${y - 10}px" data-a="pop:${t}:.3">${spunta}</div>`;
const frase = (a, z, t, s = "") => h1(t, `up:${a}:.45;out:${z - .25}:.25`, 96, 880, 58) + (s ? `<div class="sotto" style="left:98px;top:962px" data-a="up:${a + .25}:.45;out:${z - .25}:.25">${s}</div>` : "");
const grande = (a, z, t, s = "") => h1(t, `up:${a}:.45;out:${z - .25}:.25`, 96, 270, 84) + (s ? `<div class="sotto" style="left:98px;top:${270 + 92 * t.split("<br>").length + 34}px;font-size:36px;line-height:1.45" data-a="up:${a + .3}:.45;out:${z - .25}:.25">${s}</div>` : "");
const timbro = (t, w, testo, x = 960, y = 448) => segno(x - w / 2, y - 80, w, 160, testo, `stamp:${t}:.3;out:${t + 1.25}:.25`, "background:#00331E;color:#fff;font-size:84px");

const V1 = [["Crea una posizione Backend Engineer,", 0, 2.48], ["assunzione interna,", 2.7, 3.88], ["percorso standard.", 4.08, 5.38], ["Al colloquio tecnico metti Marco Rossi e Luca Ferri.", 5.67, 8.9], ["In checklist:", 9.3, 10.05], ["API,", 10.46, 11.12], ["database e test.", 11.25, 12.59], ["Poi pubblica.", 13.03, 13.93]];
const V2 = [["Pianifica il colloquio tecnico di Sofia giovedì alle 10,", 0, 3.45], ["con Marco e Luca.", 3.67, 4.94]];
const parla = (v, t, a, z, chi = "Anna lo dice all’assistente") => `<div data-a="in:${a}:.3;out:${z - .25}:.25"><div class="detta" style="left:96px;top:210px;width:900px;font-size:58px">${detta(v, t)}</div>` + `<div class="sotto" style="left:96px;top:130px;display:flex;gap:14px;align-items:center;font-size:32px">${mic}${chi}</div></div>`;
const campo = (v, t, z) => `<div class="campo" style="${q(1007, 1077, 419, 53)}" data-a="out:${z}:.15">${detta(v, t).replace(/[«»]/g, "")}</div>` + copri(1330, 1134, 104, 34, "#fff", z)
  + `<div class="tocco" style="${q(1003, 1138, 32, 32, "border:3px solid #C62828")}" data-pulsa="${t}:${z}"></div>`;

// --- gli atti: [persona, colore, da, a, finestra, frasi] ---
const [, s1, s2, s3, s4, s5, s6, s7, s8, s9, sA, sB, sC, sD] = I;
const DESTRA = [1080, 300, 744, 420], ALTA = [1080, 48, 744, 820];
const ATTI = [
{ chi: "anna", nome: "Anna", ruolo: "responsabile", tinta: "verde", da: s1, a: s4,
  strati: [strato("azioni", 0, fuoco(288, 196, 1134, 58, s1 + 1.6, s1 + 3.6) + fuoco(332, 339, 1076, 76, s1 + 4.1, s1 + 5.6)),
    strato("ass1", s2 - .3, campo(V1, s2 + T.voce1, s2 + T.invia1) + copri(1036, 64, 398, 78, "#fff", s2 + T.invia1 + .1) + copri(1003, 143, 428, 24, "#fff", s2 + T.ricerche[0] - .1)
      + T.ricerche.map((t, i) => copri(1003, [168, 193, 219][i], 428, [25, 26, 27][i], "#fff", s2 + t)).join("") + `<div class="copri" data-id="conta3" style="${q(1361, 282, 34, 20, "background:#DBEFE6;border-radius:11px;font:500 11px/20px RedHat;text-align:center")}">0/3</div>` + copri(1003, 246, 428, 312, "#fff", s2 + T.piano)
      + [408, 445, 481].map((y, i) => fatta(1037, y, s2 + T.spunte[i])).join("")
      + `<div class="copri" style="${q(1018, 508, 385, 36, "background:#fff;color:#466a17;font:600 13px/36px RedHat;padding-left:4px")}" data-a="in:${s2 + T.esito1}:.2">Tutti i passaggi completati</div>`),
    strato("percorso", s3 - .1, fuoco(300, 548, 1096, 86, s3 + 2.2, s3 + 5))],
  cam: [[0, 720, 334, 1440], [s1 + 1.3, 850, 300, 1180], [s1 + 3.8, 860, 440, 1140], [s1 + 5.4, 1010, 190, 860], [s2 - .5, 1187, 1042, 506], [s2 + T.invia1, 1187, 278, 506], [s3 - .5, 850, 340, 1180], [s3 + 1.7, 850, 580, 1130], [s3 + 5, 990, 270, 900]],
  rett: [[0, ...PIENA], [s2 - .5, ...DESTRA], [s2 + T.invia1, ...ALTA], [s3 - .5, ...PIENA]],
  cur: [[s1 + 4.2, 1340, 377], [s1 + T.assistente, 1290, 23, 1], [s2 + T.avvia1, 1070, 526, 1], [s3 + 1, 900, 500], [s3 + T.link, 1218, 98, 1]],
  frasi: frase(s1 + .4, s1 + 5.2, "Anna apre DevRecruit e sa da dove partire.", "Tutto quello che tocca a lei, nell’ordine della selezione.") + frase(s1 + 5.2, s2 - .2, "Le serve una posizione nuova.", "Può farla a mano, o chiederla all’assistente.")
    + parla(V1, s2 + T.voce1, s2 + .1, s2 + T.invia1 + .3) + grande(s2 + T.invia1 + .3, s2 + T.avvia1, "L’assistente<br>prepara il piano.", "Tre passaggi, scritti in chiaro.") + grande(s2 + T.avvia1, s2 + T.esito1 + .2, "Anna controlla<br>e dà il via.") + grande(s2 + T.esito1 + .2, s3 - .2, "Creata, preparata,<br>pubblicata.")
    + frase(s3 + .3, s3 + 5.2, "Ogni fase è pronta prima di cominciare.", "Checklist, domande, intervistatori ed esercizio, uguali per tutti.") + frase(s3 + 5.2, s4, "Resta solo da condividere il link."),
  onda: ["voce1", s2 + T.voce1] },
{ chi: "sofia", nome: "Sofia", ruolo: "candidata", tinta: "crema", da: s4, a: s5,
  strati: [strato("modulo", 0, vela(862, 430, 168, 26, "#fbfcfc", s4 + T.nome, .45, 5) + vela(1063, 430, 168, 26, "#fbfcfc", s4 + T.cognome, .4, 4) + vela(862, 509, 168, 26, "#fbfcfc", s4 + T.email, 1, 22) + `<div class="copri" data-id="fcv" style="${q(860, 826, 373, 62, "background:#f8f9f8;color:#5c5c5c;font:400 14px/62px RedHat;text-align:center")}" data-a="out:${s4 + T.cv}:.15">Clicca per caricare o trascina qui il file</div>`)],
  cam: [[0, 720, 400, 1300], [s4 + .5, 1046, 450, 800], [s4 + 3.3, 1046, 760, 800], [s4 + 5.6, 1046, 860, 800]], rett: [[0, ...PIENA]],
  cur: [[s4 + T.nome - .1, 960, 452, 1], [s4 + T.cognome - .1, 1150, 452, 1], [s4 + T.email - .1, 960, 532, 1], [s4 + T.cv - .8, 640, 700], [s4 + T.cv, 1040, 858, 1], [s4 + T.candida, 1046, 967, 1]], cv: [s4 + T.email + .9, s4 + T.cv],
  frasi: frase(s4 + .3, s4 + T.candida, "Sofia si candida dal sito.", "Nome, email e curriculum. Senza creare un account.") + frase(s4 + T.candida + .2, s5, "Inviata: è già sulla scrivania di Anna."), timbri: timbro(s4 + T.candida + .15, 440, "Inviata") },
{ chi: "anna", nome: "Anna", ruolo: "responsabile", tinta: "verde", da: s5, a: s7,
  strati: [strato("sofia0", 0), strato("sofia1", s5 + T.sintesi + .3, `<div class="scan" data-id="scan"></div>` + fuoco(364, 648, 690, 208, s5 + 4.4, s5 + 6.5) + fuoco(364, 860, 690, 124, s5 + 6.8, s5 + 8.8) + fuoco(364, 990, 690, 46, s5 + T.voto + .2, s5 + 11.1), "sintesi"), strato("sofia2", s5 + T.scelta + .3),
    strato("ass2", s6 - .3, campo(V2, s6 + T.voce2, s6 + T.invia2) + copri(1036, 64, 398, 60, "#fff", s6 + T.invia2 + .05) + copri(1003, 126, 428, 174, "#fff", s6 + T.invia2 + .3) + copri(1003, 300, 428, 200, "#fff", s6 + T.piano2)),
    strato("ass3", s6 + T.esito2, `<div class="copri" style="${q(1003, 512, 428, 320, "background:#fff")}"></div>`), strato("agenda", s6 + T.agenda - .1, fuoco(287, 644, 1122, 158, s6 + T.agenda + 1, s7 - .4))],
  cam: [[0, 700, 334, 1440], [s5 + .3, 700, 330, 880], [s5 + 2.2, 710, 560, 780], [s5 + 4, 710, 740, 780], [s5 + 6.5, 710, 900, 780], [s5 + 8.8, 710, 1010, 700], [s5 + T.scelta + .1, 740, 420, 1100], [s6 - .5, 1187, 1042, 506], [s6 + T.invia2, 1187, 278, 506], [s6 + T.agenda - .5, 850, 400, 1180], [s6 + T.agenda + .6, 850, 640, 1160]],
  rett: [[0, ...PIENA], [s6 - .5, ...DESTRA], [s6 + T.invia2, ...ALTA], [s6 + T.agenda - .5, ...PIENA]],
  cur: [[s5 + T.sintesi, 710, 390, 1], [s5 + 3, 1080, 560], [s5 + T.voto, 1070, 1050], [s5 + T.scelta, 404, 1082, 1], [s6 + T.avvia2, 1070, 470, 1]],
  frasi: frase(s5 + .3, s5 + 4, "Un clic, e l’AI riassume il curriculum.") + frase(s5 + 4, s5 + 6.6, "Che cosa sa fare bene.", "Ogni punto viene dal suo CV.") + frase(s5 + 6.6, s5 + T.voto, "Che cosa conviene verificare.", "Diventerà materia per il colloquio.") + frase(s5 + T.voto, s5 + T.scelta, "Quanto è vicina al ruolo.", "Un’indicazione, non un verdetto.") + frase(s5 + T.scelta, s6 - .2, "Chi va avanti lo sceglie Anna.")
    + parla(V2, s6 + T.voce2, s6 + .1, s6 + T.invia2 + .2, "Primo colloquio superato. Anna organizza il secondo") + grande(s6 + T.invia2 + .2, s6 + T.esito2, "Giorno, ora<br>e persone giuste.", "Anna controlla e conferma.") + grande(s6 + T.esito2, s6 + T.agenda - .2, "Sessione<br>pianificata.") + frase(s6 + T.agenda, s7, "Il colloquio è nell’agenda di tutti.", "Prova tecnica con Marco Rossi e Luca Ferri."),
  timbri: timbro(s5 + T.scelta + .15, 620, "In selezione"), onda: ["voce2", s6 + T.voce2] },
{ chi: "marco", nome: "Marco", ruolo: "intervistatore", tinta: "blu", da: s7, a: s8,
  strati: [strato("domande", 0, fuoco(396, 273, 648, 104, s7 + 1.6, s7 + 2.5) + fuoco(396, 405, 648, 104, s7 + 2.7, s7 + 3.6)), strato("live3", s7 + T.live - .1, vela(332, 742, 700, 24, "#fbfcfc", s7 + T.live + 1.1, 1.3, 40) + fuoco(296, 480, 1118, 122, s7 + 7.1, s7 + 9.6))],
  cam: [[0, 720, 500, 1300], [s7 + .6, 720, 400, 780], [s7 + 2.5, 720, 560, 780], [s7 + 3.3, 740, 850, 760], [s7 + T.live - .2, 850, 420, 1180], [s7 + T.live + .7, 850, 730, 1130], [s7 + 6.7, 850, 560, 1130]], rett: [[0, ...PIENA]],
  cur: [[s7 + 1.2, 1010, 330], [s7 + T.aggiungi, 946, 990, 1], [s7 + T.live + 1, 520, 760, 1], [s7 + T.link2, 1264, 567, 1]],
  frasi: frase(s7 + .3, s7 + T.live, "Marco ha già domande su misura.", "L’AI le propone dal CV di Sofia, lui sceglie quali tenere.") + frase(s7 + T.live, s7 + 6.9, "Durante la call ha tutto davanti.", "Checklist, domande e note, salvate da sole.") + frase(s7 + 6.9, s8, "E un esercizio da mandare in chat.", "Un link valido solo per questa sessione.") },
{ chi: "sofia", nome: "Sofia", ruolo: "candidata", tinta: "crema", da: s8, a: s9,
  strati: [strato("eser0", 0), strato("eser1", s8 + .7, [[553, 420], [574, 520], [595, 240], [615, 30], [657, 410], [678, 510]].map(([y, w], i) => vela(204, y, w, 21, "#fffffe", s8 + T.codice + [0, .8, 1.8, 2.4, 2.7, 3.4][i], [.7, .9, .5, .1, .6, .9][i], 26)).join("") + copri(200, 697, 520, 6, "#fffffe", s8 + T.codice + 4.3) + copri(714, 676, 588, 27, "#fffffe", s8 + T.codice + 4.3))],
  cam: [[0, 720, 334, 1440], [s8 + .4, 560, 600, 900], [s8 + 4.7, 760, 700, 1240]], rett: [[0, ...PIENA]],
  cur: [[s8 + .9, 560, 640, 1], [s8 + T.completa, 1265, 881, 1]],
  frasi: frase(s8 + .3, s8 + 4.6, "Sofia risolve un problema vero, in diretta.", "Apre il link e scrive il codice nel browser.") + frase(s8 + 4.6, s9, "Le risposte arrivano subito a chi la valuta.") },
{ chi: "marco", nome: "Marco", ruolo: "intervistatore", tinta: "blu", da: s9, a: sA,
  strati: [strato("risc0", 0), strato("risc1", s9 + T.dieci, fuoco(316, 944, 1066, 236, s9 + T.dieci + .1, s9 + T.positivo - .1)),
    strato("risc2", s9 + T.positivo + .1, vuoto(312, 1485, 334, 36, "Sì", s9 + T.si + .1) + vela(320, 1571, 480, 26, "#fafcfb", s9 + T.si + .4, 1, 40))],
  cam: [[0, 720, 420, 1440], [s9 + .4, 850, 830, 1130], [s9 + T.dieci, 850, 1130, 1130], [s9 + T.positivo + .3, 850, 1535, 1130]], rett: [[0, ...PIENA]],
  cur: [[s9 + T.ai, 1183, 640, 1], [s9 + T.positivo, 441, 1338, 1], [s9 + T.si, 479, 1503, 1], [s9 + T.invio, 1366, 1767, 1]],
  frasi: frase(s9 + .3, s9 + 3.8, "L’AI propone il punteggio.", "Marco lo conferma o lo corregge.") + frase(s9 + 3.8, sA, "Il giudizio, però, lo scrive lui.") },
{ chi: "luca", nome: "Luca", ruolo: "intervistatore", tinta: "petrolio", da: sA, a: sB,
  strati: [strato("luca1", 0, vela(320, 1571, 560, 26, "#fafcfb", sA + T.scrive, 1.8, 54)), strato("luca2", sA + T.sblocco - .2, copri(1024, 640, 372, 850, "#fff", sA + T.sblocco + .9, .5) + fuoco(1026, 646, 370, 242, sA + T.sblocco + 1.5, sB - .3))],
  cam: [[0, 850, 1420, 1130], [sA + 3.6, 850, 1535, 1130], [sA + T.sblocco - .5, 850, 640, 1160], [sA + T.sblocco + .7, 850, 790, 1160]], rett: [[0, ...PIENA]],
  cur: [[sA + T.scrive, 700, 1597, 1], [sA + T.invioLuca, 1366, 1767, 1]],
  frasi: frase(sA + .3, sA + T.sblocco - .1, "Luca scrive senza leggere quello di Marco.", "I riscontri degli altri restano nascosti finché non invia il suo.") + frase(sA + T.sblocco, sB, "Inviato. Ora si leggono entrambi.") },
{ chi: "anna", nome: "Anna", ruolo: "responsabile", tinta: "verde", da: sB, a: sD,
  strati: [strato("board2", 0), strato("board3", sB + T.gira + .2), strato("sofia3", sC - .1, fuoco(596, 706, 226, 240, sC + 1.3, sC + 2.8) + fuoco(826, 706, 232, 240, sC + 3, sC + 4.3)), strato("sofia4", sC + T.avanti + .4), strato("dec1", sC + T.decisione + .3), strato("dec2", sC + T.registra + .3), strato("sofia5", sC + T.conferma + .3, fuoco(286, 266, 804, 66, sC + 13.6, sD - .4))],
  volta: true, alto: 2100,
  cam: [[0, 850, 770, 1180], [sB + 1.8, 860, 680, 640], [sB + 5.6, 850, 720, 1000], [sC - .5, 760, 430, 1000], [sC + .8, 720, 780, 800], [sC + 3.9, 760, 600, 900], [sC + T.avanti + .3, 740, 560, 960], [sC + T.decisione + .1, 850, 500, 1140], [sC + 8.1, 850, 1830, 1140], [sC + T.registra + .32, 740, 600, 900, .001], [sC + T.registra + .4, 740, 600, 760], [sC + T.conferma + .1, 760, 450, 1040]], rett: [[0, ...PIENA]],
  cur: [[sB + 5.6, 800, 592, 1], [sC + 2, 1080, 820], [sC + T.avanti, 1016, 496, 1], [sC + T.decisione, 700, 716, 1], [sC + T.registra, 1293, 2067, 1], [sC + T.conferma, 823, 652, 1]],
  frasi: frase(sB + .3, sB + T.gira + .3, "Nessuno deve chiedere a che punto siamo.", "Ogni candidato dice a chi tocca.") + frase(sB + T.gira + .3, sC - .1, "E ora tocca ad Anna.")
    + frase(sC + .2, sC + T.avanti, "Anna legge i pareri di tutti, insieme.") + frase(sC + T.avanti, sC + T.decisione + .3, "Avanti, fino all’ultima fase.") + frase(sC + T.decisione + .3, sC + T.conferma + .2, "La decisione finale è sua.", "La registra con tutti i riscontri sotto gli occhi.") + frase(sC + T.assunta, sD, "Sofia è dei nostri.", "L’app ricorda ad Anna di avvisarla."),
  timbri: timbro(sC + T.avanti + .1, 440, "Avanti", 960, 448) + timbro(sC + T.assunta + .1, 480, "Assunta") },
];

// --- 1: titolo ---
const VOLI = [["azioni", 520, -330, -300, -14], ["posizione", 760, 40, -120, -18], ["triage", 200, -400, -900, -8], ["board", 760, 350, -350, -12], ["decisione", 980, -260, -700, -22], ["fasi", 330, 470, -1000, -6], ["agenda", 1180, 420, -900, -20], ["riscontri", -380, -430, -1300, 8]];
const TITOLO = `<section class="atto verde" data-t><div class="piano"></div><div class="vetrina">${VOLI.map(([n]) => `<img class="volo" src="${APP}mini/${n}.webp" alt="">`).join("")}</div>${h1("Una giornata", `up:${T.titolo}:.6;out:5.4:.3`, 96, 380, 150)}${h1("in DevRecruit.", `up:${T.titolo + .5}:.6;out:5.4:.3`, 96, 535, 150)}${box(102, 730, 0, "Una selezione, dalla posizione alla decisione.", `up:${T.titolo + 1.5}:.5;out:5.4:.3`, "font-size:38px;color:var(--tenue)")}<div data-a="out:5.4:.3">${logo}</div></section>`;

// --- 14: riepilogo. Le schermate viste si ricompongono nel percorso ---
const XR = [96, 446, 796, 1146, 1506], YR = 480, ai = t => `<span class="e">${t}</span>`;
const PR = [["Posizione", "posizione", "Anna", `La crea ${ai("a voce")}<br>o a mano, con<br>il suo percorso.`], ["Candidature", "candidature", "Sofia", "Si candida dal sito:<br>tutto arriva<br>in un solo posto."], ["Triage", "triage", "Anna", `Legge la ${ai("sintesi AI")}<br>del CV e sceglie<br>chi passa.`], ["Fasi", "fasi", "Marco e Luca", `Domande ${ai("dal CV")}, esercizio,<br>pareri indipendenti. A ogni<br>fase, Anna: avanti o stop.`], ["Decisione finale", "decisione", "Anna", "Legge tutti<br>i riscontri<br>e decide."]];
const RIEPILOGO = `<section class="atto verde" data-t><div class="piano"></div>` + svg(path([[-140, YR], [600, YR], [1300, YR], [2060, YR]], `draw:${sD}:5.4:lin`)) + h1("Dalla posizione alla decisione.", `up:${sD + .1}:.6`, 96, 64, 84)
  + PR.map(([t, m, c, d], i) => `<img class="mini" data-mini="${i}" src="${APP}mini/${m}.webp" alt="" style="left:${XR[i]}px;top:214px">` + segno(XR[i], YR - 13, 68, 26, "", `pop:${sD + T.tappa[i]}:.35`, "background:#fff") + h1(t, `up:${sD + T.tappa[i] + .1}:.45`, XR[i], YR + 32, 42) + box(XR[i], YR + 96, 340, `<b>${c}</b><br>${d}`, `up:${sD + T.tappa[i] + .25}:.45`, "font-size:26px;line-height:1.45;white-space:nowrap")).join("")
  + segno(96, 812, 290, 60, "Scarta o Stop", `stamp:${sD + T.ritorno}:.3`, "background:#fff;color:#00331E;font-size:29px") + box(416, 822, 0, "Sempre con un motivo. La persona resta disponibile per altre posizioni.", `up:${sD + T.ritorno + .25}:.45`, "font-size:28px;color:var(--tenue);white-space:nowrap")
  + h1("L’AI propone. Decidono le persone.", `up:${sD + T.principio}:.6`, 96, 920, 66) + `</section>`;

// --- montaggio ---
const palco = document.getElementById("palco");
palco.innerHTML = `<div id="atti">${TITOLO + ATTI.map(a => `<section class="atto ${a.tinta}" data-t>${a.tinta == "verde" ? '<div class="piano"></div>' : ""}<svg class="l" viewBox="0 0 1920 1080"><g transform="translate(0 ${GIU})"><path data-id="base" d="M-140 ${B}L1484 ${B}"/>${path([[1480, B], ...posa(a.chi, 1490, B, .43), [1660, B], [1920, B], [2060, B]], `draw:${a.da - .1}:1.3`)}</g></svg>${box(1640, 940, 0, `<b>${a.nome}</b><br><span class="t">${a.ruolo}</span>`, `up:${a.da + .5}:.4`, "font-size:30px;line-height:1.25")}${a.frasi}</section>`).join("") + RIEPILOGO}</div>
<div class="vetrina">${ATTI.map(a => `<div class="finestra" data-t><div class="mondo">${a.strati.map((s, i) => `<div class="strato"><img src="${APP}${s.img}.webp" alt="" decoding="async">${s.dentro}</div>`).join("")}${a.volta ? `<div class="a" style="${q(750, 568, 196, 94, "perspective:700px")}" data-id="volta"><div class="copri" style="inset:-1px;background:#e9edeb"></div><div class="ritaglio" data-id="fronte" style="inset:0;background-image:url(${APP}board2.webp);background-position:-750px -568px"></div><div class="ritaglio" data-id="retro" style="inset:0;background-image:url(${APP}board3.webp);background-position:-750px -568px"></div></div>` : ""}</div></div>`).join("")}</div>
<div id="sopra">${ATTI.map(a => `<div data-t>${a.timbri || ""}</div>`).join("")}<div class="tocco" id="tocco"></div><div class="cvmini" id="cvmini">CV<i></i><i></i><i style="width:60%"></i></div><svg class="puntatore" id="puntatore" viewBox="0 0 23 29"><path d="M2 1.5v21l5.2-4.7 3.6 8.4 4-1.7-3.6-8.2 7-.6z" fill="#fff" stroke="#00331E" stroke-width="1.8" stroke-linejoin="round"/></svg></div>`;
const $ = id => document.getElementById(id), sez = [...$("atti").children].map(parti), fin = [...palco.querySelectorAll(".finestra")].map(e => ({ ...parti(e), mondo: e.firstChild, strati: [...e.querySelectorAll(".strato")], imm: [...e.querySelectorAll(".strato>img")], vele: [...e.querySelectorAll("[data-vela]")].map(v => { const [t, d, n] = v.dataset.vela.split(":").map(Number); return { e: v, t, d, n }; }), pulsa: [...e.querySelectorAll("[data-pulsa]")].map(v => { const [a, z] = v.dataset.pulsa.split(":").map(Number); return { e: v, a, z }; }) })), sopra = [...$("sopra").querySelectorAll("[data-t]")].map(parti);
const voli = [...palco.querySelectorAll(".volo")], mini = [...palco.querySelectorAll(".mini")], LIM = [{ da: 0, a: s1 }, ...ATTI, { da: sD, a: T.durata + 9 }];

// valore di una pista a chiavi [istante, ...valori]: ogni chiave si raggiunge in "dur" secondi
// una chiave può chiudere con una durata sua: quasi zero è uno stacco
const pista = (k, t, dur = 1.1) => { let v = k[0].slice(1), da = 0; for (const [a, ...n] of k.slice(1)) { if (t < a) break; const x = io(p(t, a, n[v.length] ?? dur)); v = v.map((z, i) => mix(z, n[i], x)); da = a; } return [v, da]; };
const vai = (e, k) => { e.style.opacity = k; e.style.display = k > 0 ? "" : "none"; };

function mostra(t) {
  t = cl(t, 0, T.durata - .001);
  let cursore = null;
  LIM.forEach((L, i) => {
    const s = sez[i], A = i ? io(p(t, L.da - .45, .85)) : 1, Z = io(p(t, L.a - .45, .85)), vis = A > 0 && Z < 1; s.el.style.display = vis ? "" : "none";
    const w = fin[i - 1], a = ATTI[i - 1]; if (w) w.el.style.display = vis ? "" : "none"; if (sopra[i - 1]) sopra[i - 1].el.style.display = vis ? "" : "none";
    if (!vis) { if (w && t > L.da - 3 && t < L.da && !w.pronta) { w.pronta = true; w.imm[0].decode?.().catch(() => {}); } return; }
    // il fondo del nuovo atto entra in diagonale
    const x = mix(2130, -210, A); s.el.style.clipPath = A < 1 ? `polygon(${x + 210}px 0,2400px 0,2400px 1080px,${x}px 1080px)` : "";
    aggiorna(s, t);
    if (!w) return;
    if (a.onda) { const [v, da] = a.onda, su = t > da - .2 && t < da + (v == "voce1" ? 14.6 : 5.6); s.id.base.setAttribute("d", su ? onda(v, t - da, 60, 1400, 78).replace(/L2060 800$/, `L1484 ${B}`) : `M-140 ${B}L1484 ${B}`); }
    aggiorna(w, t); if (a.timbri) aggiorna(sopra[i - 1], t);
    w.vele.forEach(v => { const k = p(t, v.t, v.d); v.e.style.transform = `scaleX(${1 - Math.floor(k * v.n) / v.n})`; });
    w.pulsa.forEach(v => { const on = t > v.a - .4 && t < v.z; v.e.style.opacity = on ? .9 - .6 * ((t * 1.6) % 1) : 0; v.e.style.transform = `scale(${1 + .5 * ((t * 1.6) % 1)})`; });
    a.strati.forEach((q, j) => { const su = j ? p(t, q.da, .22) : 1, via = a.strati[j + 1] && !a.strati[j + 1].rivela ? t > a.strati[j + 1].da + .25 : a.strati[j + 2] && t > a.strati[j + 2].da + .25; vai(w.strati[j], via ? 0 : su); if (j && t > q.da - 2 && t < q.da && !q.pronta) { q.pronta = true; w.imm[j].decode?.().catch(() => {}); }
      if (q.rivela) { const k = io(p(t, s5 + T.legge, 1.9)), y = mix(368, 1500, k); w.strati[j].style.clipPath = k < 1 ? `inset(0 0 ${Math.max(0, 1500 - y)}px 0)` : ""; w.id.scan.style.top = y - 44 + "px"; w.id.scan.style.opacity = k > 0 && y < 1040 ? 1 : 0; } });
    if (i == 1) w.id.conta3.textContent = T.spunte.filter(x => t >= s2 + x).length + "/3";
    if (a.volta) { const k = io(p(t, sB + T.gira, .55)); w.id.volta.style.display = t < sC - .1 && k > 0 && k < 1 ? "" : "none"; w.id.fronte.style.transform = `rotateX(${k * 180}deg)`; w.id.retro.style.transform = `rotateX(${(k - 1) * 180}deg)`; w.id.fronte.style.opacity = k < .5 ? 1 : 0; w.id.retro.style.opacity = k < .5 ? 0 : 1; }
    // telecamera
    const [[rx, ry, rw, rh]] = pista(a.rett, t), [[cx, cy, cw], ck] = pista(a.cam, t), alt = a.alto || w.imm[0].naturalHeight / 2 || 1180;
    const vw = cw * (1 - .0035 * cl(t - Math.max(ck, a.da), 0, 8)), k = rw / vw, vh = rh / k, ax = cl(cx - vw / 2, 0, 1440 - vw), ay = cl(cy - vh / 2, 0, Math.max(0, alt - vh));
    w.mondo.style.transform = `translate(${(-ax * k).toFixed(2)}px,${(-ay * k).toFixed(2)}px) scale(${k.toFixed(5)})`;
    w.el.style.width = rw.toFixed(1) + "px"; w.el.style.height = rh.toFixed(1) + "px";
    const nasce = i == 1 ? out(p(t, L.da - .5, 1.1)) : 1, en = i == 1 ? 1 : A, onde = Math.sin((t - a.da) * .55) * 1.1;
    w.el.style.opacity = i == 1 ? cl(nasce * 2) : 1; w.el.style.zIndex = i;
    w.el.style.transform = `translate3d(${(rx + (1 - en) * 2150 - Z * 2150).toFixed(2)}px,${ry.toFixed(2)}px,${(i == 1 ? -1600 * (1 - nasce) : 0) - 500 * Math.sin(Math.PI * Math.max(1 - en, Z) / 2)}px) rotateY(${(-(1 - en) * 38 + Z * 38 + onde).toFixed(3)}deg) rotateX(${(i == 1 ? 24 * (1 - nasce) : 0).toFixed(3)}deg)`;
    // puntatore: arriva sulla chiave, poi clicca
    if (en > .97 && Z < .03) { const c = a.cur; let j = c.findLastIndex(z => t >= z[0]); const n = c[j + 1], u = c[j];
      const g = z => [rx + (z[1] - ax) * k, ry + (z[2] - ay) * k], d = n ? Math.min(.85, u ? n[0] - u[0] - .05 : .85) : 1, m = n ? io(p(t, n[0] - d, d)) : 0;
      const da = u ? g(u) : n && [g(n)[0] + 420, g(n)[1] + 380], v = n && da ? [mix(da[0], g(n)[0], m), mix(da[1], g(n)[1], m)] : da;
      const op = Math.max(u ? 1 - p(t, u[0] + .9, .3) : 0, n ? p(t, n[0] - d, .25) : 0), cl0 = u && u[3] ? p(t, u[0], .5) : 1;
      cursore = { v, op, giu: u && u[3] ? 1 - .22 * Math.sin(Math.PI * p(t, u[0] - .02, .22)) : 1, cl0, dove: u && g(u), dentro: v && v[0] > rx - 10 && v[0] < rx + rw && v[1] > ry - 10 && v[1] < ry + rh, cv: a.cv && t > a.cv[0] && t < a.cv[1] ? p(t, a.cv[0], .25) : 0 }; }
  });
  const C = cursore, P = $("puntatore"), R = $("tocco"), F = $("cvmini"); P.style.opacity = C && C.v && C.dentro ? C.op : 0; R.style.opacity = C && C.cl0 > 0 && C.cl0 < 1 ? 1 - C.cl0 : 0; F.style.opacity = C ? C.cv : 0;
  if (C?.v) { P.style.transform = `translate(${C.v[0] - 4}px,${C.v[1] - 3}px) scale(${C.giu})`; F.style.transform = `translate(${C.v[0] + 22}px,${C.v[1] + 18}px) rotate(5deg)`; }
  if (C?.dove) R.style.transform = `translate(${C.dove[0] - 60}px,${C.dove[1] - 60}px) scale(${.2 + .9 * out(C.cl0)})`;
  // titolo: le schermate arrivano dal fondo, poi superano la telecamera
  if (t < s1 + .5) voli.forEach((e, i) => { const [, x, y, z, r] = VOLI[i], a = out(p(t, T.schermi[i], 1.3)), via = Math.pow(p(t, 4.75 + i * .06, .9), 2); e.style.opacity = cl(a * 1.6) * (1 - p(via, .55, .45)); e.style.transform = `translate3d(${x - 30 * t + via * x * .8}px,${y + via * y * .8}px,${mix(-3200, z, a) + 26 * t + via * 2300}px) rotateY(${r - (1 - a) * 40}deg)`; });
  // riepilogo: ogni schermata arriva grande e si posa al suo posto
  if (t > sD - .6) mini.forEach((e, i) => { const k = io(p(t, sD + T.tappa[i] - .55, .75)); e.style.opacity = cl(k * 4); e.style.transform = `translate(${(1 - k) * (640 - XR[i])}px,${(1 - k) * 260}px) scale(${mix(2.6, 1, k)}) rotate(${(1 - k) * (i % 2 ? 5 : -5)}deg)`; });
}
window.mostra = mostra;
})();
