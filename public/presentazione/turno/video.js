// "A chi tocca?": un'unica ripresa. Un mondo continuo, una sola linea, una telecamera che segue il turno.
// Ogni tappa è uno spazio di 1920x1080 nel mondo; il segno col nome (il turno) vola da una tappa all'altra.
(() => {
const { B, curva, posa, cl, p, out, io, back, mix, svg, path, tratti, logo, box, h1, segno, mic, spunta, anello, detta, onda, tocca, carta, colonna, pianoSessione, parti, aggiorna } = Motore, T = TEMPI, I = T.inizio;
const PASSO = 2700, ALTO = [260, -260, 330, -330, 260, -260, 330, -160]; // la tappa 0 presenta le persone, 1..7 raccontano
const X = i => (i - 1) * PASSO, Y = i => ALTO[i];

// --- 1: messaggi in profondità ---
const MSG = [["Novità su Sofia?", -560, -250, 0], ["Pensavo la sentissi tu.", 420, -90, 1], ["Chi ha il suo CV?", -380, 90, 0], ["Luca ha dato il parere?", 520, 230, 1], ["Quale Sofia?", -620, 330, 0], ["Ma il colloquio c’è stato?", 160, -340, 1], ["Aspettavo te.", -120, -130, 0], ["Te l’avevo scritto.", 640, -290, 1], ["Dove sono gli appunti?", -640, -60, 0], ["Chi decide?", 60, 370, 1], ["Novità?", 330, 90, 0], ["Allora?", -150, 230, 1]];
const caos = `<div class="a" style="inset:0;perspective:1100px" data-id="caos">${MSG.map(([t, x, y, d], i) => `<div class="msg ${d ? "d" : ""}" data-msg="${i}" style="left:${960 + x}px;top:${540 + y}px">${t}</div>`).join("")}</div><h1 data-id="domanda" style="left:0;width:1920px;text-align:center;top:360px;font-size:250px;line-height:1.2">A chi tocca<span data-id="punto" style="display:inline-block;clip-path:inset(0 0 33% 0)">?</span></h1>`;

// --- tappe ---
const titolo = (prep, sotto, t = .5) => h1(prep, "up:.1:.5", 96, 84, 92) + (sotto ? box(98, 206, 0, sotto, `up:${t}:.5`, "font-size:36px;color:var(--tenue)") : "");
const mazzo = (i, capo, corpo) => `<div class="mazzo" data-carta="${i}"><h5>${capo}</h5>${corpo}</div>`;
const TAPPE = [
["verde", () => h1("DevRecruit sa sempre a chi tocca.", "up:.5:.7", 96, 110, 104)
 + [["Anna", "responsabile", 150], ["Sofia", "candidata", 610], ["Marco", "intervistatore", 1070], ["Luca", "intervistatore", 1500]].map(([n, r, x], i) => box(x, B + 32, 0, `<b>${n}</b>, <span class="t">${r}</span>`, `up:${1 + i * .35}:.4`, "font-size:32px")).join("") + logo],

["piano1", () => titolo("Tocca ad", "")
 + `<div data-id="onde"><svg class="l" viewBox="0 0 1920 1080"><path data-id="o3" opacity=".22" stroke-width="3"/><path data-id="o2" opacity=".45" stroke-width="3"/><path data-id="o1"/></svg></div>`
 + `<div class="detta" style="left:96px;top:236px;width:960px">${detta([["Crea una posizione Backend Engineer,", 0, 2.48], ["assunzione interna,", 2.7, 3.88], ["percorso standard.", 4.08, 5.38], ["Al colloquio tecnico metti Marco Rossi e Luca Ferri.", 5.67, 8.9], ["In checklist:", 9.3, 10.05], ["API,", 10.46, 11.12], ["database e test.", 11.25, 12.59], ["Poi pubblica.", 13.03, 13.93]], T.voce1)}</div>`
 + box(96, 622, 0, `${mic}Lo dice all’assistente`, "in:.6:.4;out:15.3:.3", "display:flex;gap:14px;align-items:center;font-size:32px")
 + `<div class="a" style="left:1150px;top:176px;perspective:1400px"><div data-id="scheda" class="scheda" style="left:0;top:0;position:relative"><img src="presentazione/risorse/app-piano.png" style="width:674px;display:block">
   ${[240, 312, 386].map((y, i) => `<div class="ok" style="left:35px;top:${y * .8446 - 15}px" data-a="pop:${T.spunte[i]}:.35">${spunta}</div>`).join("")}<div class="tre" data-id="tre">0/3</div>
   <div class="fatto" data-a="in:${T.spunte[2] + .1}:.3">Tutti i passaggi completati</div>
   <svg class="a" style="left:0;top:0;overflow:visible;stroke:#2C9CE2;--linea:#2C9CE2" width="674" height="440">${anello(110, 400, T.avvia)}</svg></div></div>`
 + box(96, 640, 1000, "Posizione aperta. Percorso pronto.", `up:${T.esito}:.6`, "font:400 50px/1.2 Caslon;letter-spacing:-.03em")
 + [["Conoscitivo", "Motivazioni e aspettative", 96], ["Tecnico", "Marco e Luca · API, database, test", 640], ["Finale", "L’ultimo confronto", 1330]].map(([n, d, x], i) => segno(x, B - 33, 290, 66, n, `stamp:${T.fasi[i]}:.3`, "background:#fff;color:#00331E;font-size:32px") + box(x, B + 52, 0, d, `up:${T.fasi[i] + .2}:.4`, "font-size:28px;color:var(--tenue);white-space:nowrap")).join("") + logo],

["crema", () => titolo("Tocca a", "Si candida dal telefono.")
 + `<div class="a" style="left:560px;top:250px;perspective:1500px"><div class="telefono" data-id="telefono"><div class="testa"><img src="presentazione/risorse/spindox-logo.png" alt=""><b>Lavora con noi</b></div><div class="corpo"><div class="voce"><b>Backend Engineer</b>Tempo indeterminato</div><div class="campo">Sofia Riva</div><div class="campo">CV-Sofia-Riva.pdf ${spunta}</div><div class="invia">Invia candidatura</div></div><svg class="l" style="width:360px;height:660px" viewBox="0 0 360 660">${anello(170, 452, T.candida)}</svg></div></div>`
 + `<div class="board" style="left:1130px;top:250px;width:640px;height:520px" data-a="up:1:.6"><div class="colonna"><h4>Backend Engineer · Triage <span data-id="quanti">0</span></h4><div style="height:112px"></div><div data-a="up:${T.altri[0]}:.35">${carta("Tommaso Villa", "Dal link dell’annuncio", "", "#197BB8")}</div><div data-a="up:${T.altri[1]}:.35">${carta("Irene Costa", "Inserita a mano", "", "#197BB8")}</div><div data-a="up:${T.altri[2]}:.35">${carta("Nadia Serra", "Da un’altra posizione", "", "#197BB8")}</div></div></div>`
 + `<div class="a" data-id="vola" style="left:1156px;top:322px;width:588px">${carta("Sofia Riva", "Dal modulo pubblico", "", "#197BB8")}</div>`
 + box(1130, B + 32, 0, "Tutte le candidature in un solo posto.", `up:${T.altri[2] + .3}:.5`, "font-size:34px;font-weight:600") + logo],

["crema", () => titolo("Tocca ad", "L’AI riassume. Lei sceglie.")
 + `<div class="a" style="left:0;top:0;perspective:1500px"><div class="cv" data-id="cv" style="top:320px;width:320px;height:390px"><b>Sofia Riva</b><div class="t">Curriculum Vitae</div>${Array.from({ length: 9 }, (_, k) => `<i style="width:${[100, 86, 94, 62, 100][k % 5]}%"></i>`).join("")}<u data-id="scan"></u></div></div>`
 + ["Node.js", "TypeScript", "PostgreSQL", "API REST"].map((t, i) => `<div class="parola" data-parola="${i}" style="left:0;top:0">${t}</div>`).join("")
 + box(480, 322, 800, `<span class="e">Sintesi AI del CV</span>`, `wipe:${T.sintesi}:.4`, "font-size:28px") + box(980, 314, 300, "Affinità CV &nbsp;<b>8/10</b>", `up:${T.sintesi + .4}:.5`, "text-align:right;font-size:32px")
 + box(480, 384, 800, `<b>Punti di forza</b><br>API REST con Node.js e TypeScript, query PostgreSQL.`, `up:${T.sintesi + .9}:.5`, "border-top:1.5px solid var(--filo);padding:18px 0;font-size:30px")
 + box(480, 528, 800, `<b>Aspetti da verificare</b><br>Conduzione di un team e progetti su larga scala.`, `up:${T.sintesi + 1.6}:.5`, "border-top:1.5px solid var(--filo);padding:18px 0;font-size:30px")
 + segno(640, B - 62, 430, 112, "In selezione", `stamp:${T.scelta}:.3`, "background:#00331E;color:#fff;font-size:44px")
 + svg(tratti([[400, B], [460, 815], [515, 880], [572, 902]], `${T.scarta - .5}:.5`, "n5")) + segno(580, 880, 150, 48, "Scarta", `stamp:${T.scarta}:.3`, "background:#5c5c5c;color:#fff;font-size:26px")
 + box(756, 876, 0, `<b>Tommaso Villa</b>. <span class="t">Con un motivo, e resta disponibile per altre posizioni.</span>`, `up:${T.scarta + .3}:.5`, "font-size:28px;white-space:nowrap") + logo],

["crema", () => { const g = ["lun 11", "mar 12", "mer 13", "gio 14", "ven 15"], x = 1010, w = 128, L = i => x + i * w + (i > 3 ? 174 : 0);
 return titolo("Tocca ancora ad", "") + `<svg class="l" viewBox="0 0 1920 1080"><path data-id="o3" opacity=".22"/><path data-id="o2" opacity=".45"/><path data-id="o1"/></svg>`
 + `<div class="detta" style="left:96px;top:250px;width:800px">${detta([["Pianifica il colloquio tecnico di Sofia giovedì alle 10,", 0, 3.45], ["con Marco e Luca.", 3.67, 4.94]], T.voce2)}</div>` + box(96, 505, 0, `${mic}All’assistente`, "in:.8:.4;out:6.7:.3", "display:flex;gap:14px;align-items:center;font-size:32px")
 + `<div class="a" style="left:96px;top:510px" data-a="up:7:.5">${pianoSessione(7, T.conferma)}</div>`
 + g.map((d, i) => `<div class="a" style="left:${L(i)}px;top:270px;width:${i == 3 ? 302 : w}px;height:450px;border-left:1.5px solid #BFBFBF;padding:0 14px;font-size:27px;${i == 3 ? "font-weight:700" : "color:#5c5c5c"}" data-a="up:${.5 + i * .08}:.4">${d}</div>`).join("")
 + `<div class="evento" style="left:${x + 3 * w + 1}px;top:370px;font-size:27px" data-a="stamp:${T.evento}:.3"><b style="font-size:46px;line-height:1.1">10:00</b><br><b>Tecnico, Sofia Riva</b><br>Marco Rossi<br>Luca Ferri</div>`
 + segno(96, B - 34, 340, 68, "Conoscitivo: avanti", `stamp:${T.conoscitivo}:.3`, "background:#00331E;color:#fff;font-size:29px") + box(96, B + 52, 0, "Sofia ha superato la prima fase", `up:${T.conoscitivo + .3}:.4`, "font-size:28px;color:var(--tenue)") + logo; }],

["piano1", () => titolo("Tocca a", "")
 + [["Marco", 90, "intervistatore"], ["Luca", 400, "intervistatore"], ["Sofia", 1560, "candidata"]].map(([n, x, r], i) => box(x, B + 30, 0, `<b>${n}</b>, <span class="t">${r}</span>`, `up:${.5 + i * .25}:.4`, "font-size:30px")).join("")
 + `<div class="a" style="left:700px;top:238px;width:800px;height:500px;perspective:1600px">`
 + mazzo(0, "Stessi criteri per tutti", ["API", "Database", "Test"].map((t, i) => `<div class="riga" data-a="up:${T.carte[0] + .7 + i * .4}:.35">${t}<span data-a="pop:${T.carte[0] + 1.1 + i * .4}:.3">${spunta}</span></div>`).join(""))
 + mazzo(1, "Domande su misura", `<p class="grande">«Due ordini uguali arrivano insieme. Cosa succede?»</p><p><span class="e" data-a="in:${T.carte[1] + 1.2}:.3">Preparata dall’AI sul CV di Sofia</span></p>`)
 + mazzo(2, "Un esercizio vero, durante la call", `<pre data-id="codice"></pre><p class="t">Sofia risponde online, anche a voce</p>`)
 + mazzo(3, "L’AI propone, chi valuta corregge", `<div class="voti"><div><span class="e">L’AI propone</span><b>7</b></div><div data-a="stamp:${T.voto}:.3" class="scuro"><span>Marco</span><b>8</b></div></div>`)
 + `</div>` + logo],

["verde", () => titolo("Tocca a", "Marco ha inviato il suo parere. Luca non ancora, e non può leggerlo prima di scrivere il suo.")
 + svg(tratti([[-300, B], [2300, B]], "-1:.1", "n8").replace("<path", '<path data-id="ferma"')) + `<div data-id="zoom" class="a" style="left:96px;top:300px;width:1728px;height:430px;transform-origin:50% 0"><div class="board" style="inset:0">`
 + colonna("Triage", 1, carta("Irene Costa", "", tocca("triage"), "transparent")) + colonna("Conoscitivo", 1, carta("Pietro Villa", "Da pianificare", tocca("pianificare"), "#E08A1E"))
 + colonna("Tecnico", 2, `<div style="position:relative"><div data-id="prima">${carta("Sofia Riva", "In attesa dei riscontri", `<strong style="color:#8a4b00">Tocca a Luca Ferri · riscontro</strong>`)}</div><div class="a" style="left:0;right:0;top:0" data-id="dopo">${carta("Sofia Riva", "In attesa", tocca("avanti o stop"))}</div></div>` + carta("Marta Neri", "Sessione pianificata", "Tocca a Marco Rossi · sessione"))
 + colonna("Finale", 1, carta("Elisa Fontana", "Decisione finale", tocca("decisione finale"), "#598122")) + `</div></div>`
 + `<div class="msg d" style="left:1330px;top:905px;font-size:36px" data-a="pop:${T.dubbio}:.35;out:${T.invia + .3}:.3">Luca ha dato il parere?</div>`
 + segno(690, B - 48, 540, 96, "Luca invia il parere", `stamp:${T.invia}:.3`, "background:#fff;color:#00331E;font-size:42px") + box(96, 890, 1728, "Senza rincorrere nessuno.", `up:${T.invia + 1.4}:.5`, "font:400 56px/1.2 Caslon;letter-spacing:-.03em;text-align:center") + logo],

["piano1", () => titolo("Tocca ad", "Legge tutti i pareri. Poi decide lei.")
 + box(96, 330, 380, `<b>Marco</b><br><span class="t">Ha individuato il rischio di ordini duplicati.</span>`, "up:1.2:.5", "border-top:1.5px solid var(--filo);padding:18px 0;font-size:30px") + box(96, 510, 380, `<b>Luca</b><br><span class="t">Ha descritto test con richieste concorrenti.</span>`, "up:1.8:.5", "border-top:1.5px solid var(--filo);padding:18px 0;font-size:30px")
 + box(1000, 400, 860, "L’AI propone.<br>Decidono le persone.", "up:3:.6", "font:400 76px/1.18 Caslon;letter-spacing:-.035em")
 + segno(1000, B - 64, 330, 114, "Avanti", `stamp:${T.avanti}:.3`, "background:#fff;color:#00331E;font-size:54px") + segno(1375, B - 36, 220, 64, "Finale: avanti", `stamp:${T.finale}:.25`, "background:#fff;color:#00331E;font-size:27px") + segno(1635, B - 60, 250, 106, "Assunta", `stamp:${T.assunta}:.3`, "background:#2C9CE2;color:#fff;font-size:48px")
 + Array.from({ length: 46 }, (_, i) => `<div class="corianolo" data-cor="${i}" style="background:${["#2C9CE2", "#90D7E7", "#fff", "#598122"][i % 4]}"></div>`).join("") + logo],
];

// --- finale, fermo sullo schermo sopra il mondo ---
const FX = [99, 342, 585, 828, 1557], ai = t => `<span class="e">${t}</span>`;
const FIN = [["Posizione", `Anna la crea ${ai("a voce")},<br>con il suo percorso.`], ["Candidature", "Sofia si candida.<br>Tutto in un posto."], ["Triage", `${ai("L’AI riassume")} il CV,<br>Anna sceglie.`], ["Fasi", `Marco e Luca: stessi criteri per tutti, domande su misura ${ai("dal CV")},<br>esercizio dal vivo e pareri indipendenti.<br>A ogni fase Anna decide: avanti o stop.`], ["Decisione", "Anna legge tutto<br>e decide."]];
const ALTRI = ["Marta", "Diego", "Alice", "Pietro", "Elisa", "Irene", "Giorgio", "Nadia"];
const finale = `<div data-id="folla"><svg class="l" viewBox="0 0 1920 1080">${ALTRI.map((_, i) => `<path data-via="${i}" stroke-width="3"/>`).join("")}</svg>${ALTRI.map((n, i) => `<div class="viaggia" data-nome="${i}">${n}</div>`).join("")}</div>`;
const sopra = h1("Non una selezione. Tutte.", `up:2:.6;out:${T.noi - .7}:.4`, 96, 84, 104) + `<h1 data-a="up:${T.noi - .2}:.5" style="left:96px;top:84px;font-size:104px">Adesso tocca a</h1>`
 + FIN.map(([t, d], i) => box(FX[i], 636, i == 3 ? 700 : 225, `<div style="font:400 38px/1.2 Caslon;letter-spacing:-.03em;margin-bottom:10px">${t}</div>${d}`, `up:${T.tappe[i]}:.5`, "font-size:24px;line-height:1.5;white-space:nowrap;border-top:3px solid #2C9CE2;padding-top:16px")).join("")
 + box(560, 958, 1264, "A ogni passo, si sa a chi tocca.", `up:${T.tappe[4] + 1.2}:.5`, "font-size:34px;text-align:right") + `<img class="logo" src="presentazione/risorse/spindox-logo.png" alt="Spindox" data-a="in:2:.5">`;

// --- montaggio del mondo ---
const palco = document.getElementById("palco");
const PARALL = [[-900, -900, 1500, .35], [1600, 700, 1900, .5], [4300, -1100, 1700, .4], [6900, 800, 2100, .55], [9700, -900, 1600, .35], [12400, 700, 2000, .5], [15300, -900, 1900, .4]];
palco.innerHTML = `<style>
.msg{position:absolute;white-space:nowrap;background:#0d4a33;color:#fff;font-size:40px;padding:16px 30px;border-radius:26px 26px 26px 4px;box-shadow:0 20px 50px rgba(0,0,0,.35)}.msg.d{background:#197BB8;border-radius:26px 26px 4px 26px}
.staz{position:absolute;width:1920px;height:1080px}.pannello{position:absolute;left:-330px;top:-200px;width:2580px;height:1480px;clip-path:polygon(3.6% 0,100% 0,97% 93%,0 100%)}
.staz.crema{background:none}.staz.crema .pannello{background:#FDFCFB}.staz.piano1{color:#fff;--linea:#2C9CE2;--filo:rgba(255,255,255,.35);--tenue:rgba(255,255,255,.78)}.staz.piano1 .pannello{background:linear-gradient(200deg,#0a7562 0%,#04503f 45%,#013d27 80%)}.staz.piano1 .logo,.quadro .logo{filter:brightness(0) invert(1)}.staz.verde{background:none}
.velo{position:absolute;height:520px;clip-path:polygon(3.6% 0,100% 0,97% 77%,0 100%);background:linear-gradient(200deg,rgba(18,130,108,.5),rgba(5,88,74,.12))}
.turno{position:absolute;left:0;top:0;height:104px;clip-path:polygon(3.6% 0,100% 0,97% 86%,0 100%);background:#2C9CE2;color:#fff;font:700 62px/98px RedHat;text-align:center;white-space:nowrap;overflow:hidden;transform-origin:0 0}
.telefono{position:relative;width:360px;height:660px;border-radius:44px;background:#EDF1F0;border:10px solid #101f18;overflow:hidden;box-shadow:0 50px 90px rgba(0,51,30,.32);color:#262626}.telefono .testa{background:#00331E;color:#fff;padding:32px 26px 24px}.telefono .testa img{width:112px;filter:brightness(0) invert(1);display:block;margin-bottom:16px}.telefono .testa b{font:400 36px/1.1 Caslon}.telefono .corpo{padding:22px}.telefono .voce,.telefono .campo{background:#fff;border:1.5px solid #d4d4d2;border-radius:10px;padding:12px 16px;font-size:21px;margin-bottom:14px}.telefono .voce b{display:block;font:400 28px/1.3 Caslon}.telefono .campo{display:flex;justify-content:space-between;align-items:center;font-size:23px}.telefono .invia{background:#197BB8;color:#fff;border-radius:10px;text-align:center;font-weight:600;padding:15px;margin-top:22px;font-size:25px}
.parola{position:absolute;background:#90D7E7;color:#262626;font-weight:600;font-size:26px;padding:4px 16px}
.mazzo{position:absolute;inset:0;background:#fff;color:#262626;border-radius:20px;padding:36px 46px;box-shadow:0 40px 90px rgba(0,0,0,.35);font-size:30px;--tenue:#5c5c5c;--filo:#d4d4d2}.mazzo h5{white-space:nowrap;font:400 46px/1.2 Caslon;letter-spacing:-.03em;margin-bottom:24px}.mazzo .riga{display:flex;justify-content:space-between;border-top:1.5px solid #d4d4d2;padding:21px 0;font-size:40px}.mazzo .riga svg{width:46px;height:46px;color:#598122}.mazzo .grande{font:400 56px/1.3 Caslon;letter-spacing:-.03em;margin:10px 0 40px}.mazzo pre{background:#00331E;color:#fff;border-radius:14px;padding:22px 28px;font:400 29px/42px ui-monospace,Menlo,monospace;height:256px;margin-bottom:20px}
.voti{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:10px}.voti>div{height:290px;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1.5px solid #d4d4d2;border-radius:16px}.voti b{font:700 170px/1.05 RedHat}.voti .scuro{background:#00331E;color:#fff;border:0;border-radius:0;clip-path:polygon(3.6% 0,100% 0,97% 90%,0 100%)}
.corianolo{position:absolute;left:1760px;top:790px;width:44px;height:18px;clip-path:polygon(4% 0,100% 0,97% 77%,0 100%);opacity:0}
.viaggia{position:absolute;left:0;top:0;background:#2C9CE2;color:#fff;font-weight:700;font-size:26px;padding:3px 20px 7px;clip-path:polygon(4% 0,100% 0,97% 86%,0 100%)}
.quadro{position:absolute;inset:0;color:#fff;--tenue:rgba(255,255,255,.78)}
</style><div class="a" style="inset:0;background:radial-gradient(1300px 900px at 65% 30%,#024a30,#00331E 75%)"></div><div class="a" data-id="veli" style="left:0;top:0;transform-origin:0 0">${PARALL.map(([x, y, w]) => `<div class="velo" style="left:${x}px;top:${y}px;width:${w}px"></div>`).join("")}</div>
<div class="quadro verde" style="background:none" data-id="dietro">${finale}</div>
<div class="a" data-id="mondo" style="left:0;top:0;transform-origin:0 0"><div data-id="pannelli">${TAPPE.map(([c], i) => c == "verde" ? "" : `<div class="staz ${c}" style="left:${X(i)}px;top:${Y(i)}px"><div class="pannello"></div></div>`).join("")}</div>
<svg data-id="svgmondo" style="position:absolute;left:0;top:0;width:10px;height:10px;overflow:visible;fill:none;stroke:#2C9CE2;stroke-linecap:round;stroke-linejoin:round"><path data-id="linea"/><path data-id="scia" stroke="#90D7E7"/></svg>
${TAPPE.map(([c, f], i) => `<div class="staz ${c}" data-staz="${i}" style="left:${X(i)}px;top:${Y(i)}px">${f()}</div>`).join("")}</div>
<div class="verde" style="background:none;position:absolute;inset:0" data-id="inizio">${caos}</div>
<div class="quadro verde" style="background:none" data-id="sopra">${sopra}</div>
${[4, 3, 2, 1].map(i => `<div class="turno" data-ombra="${i}"></div>`).join("")}<div class="turno" data-id="turno"><span data-id="nome" style="display:block"></span></div><div class="a" data-id="goccia" style="left:0;top:0;width:34px;height:34px;border-radius:50%;background:#fff"></div>`;
const id = {}; palco.querySelectorAll("[data-id]").forEach(e => { if (!e.closest("[data-staz]")) id[e.dataset.id] = e; });
const staz = [...palco.querySelectorAll("[data-staz]")].map(parti), inizio = parti(id.inizio, 0), sopraS = parti(id.sopra, 9);
const msg = [...id.caos.children], ombre = [...palco.querySelectorAll("[data-ombra]")], vie = [...palco.querySelectorAll("[data-via]")], nomi = [...palco.querySelectorAll("[data-nome]")];
const carte = [...palco.querySelectorAll("[data-carta]")], parole = [...palco.querySelectorAll("[data-parola]")], cori = [...palco.querySelectorAll("[data-cor]")];

// --- la linea unica: attraversa tutte le tappe e disegna le persone ---
const FIG = [[["anna", 150, .95], ["sofia", 610, .95], ["marco", 1070, .95], ["luca", 1500, .95]], [], [["sofia", 130, 1.2]], [["anna", 1440, 1.12]], [], [["marco", 90, .82], ["luca", 400, .82], ["sofia", 1560, .9, true]], [], [["anna", 540, 1.15]]];
const punti = [], segni = []; // segni[i] = [indice d'entrata, indice d'uscita]
FIG.forEach((f, i) => { const g = (x, y = B) => punti.push([X(i) + x, Y(i) + y]); if (i == 0) g(-900); g(-330); const a = punti.length - 1; g(-60);
  f.forEach(([n, x, s, sp]) => posa(n, x, B, s, sp).forEach(q => punti.push([X(i) + q[0], Y(i) + q[1], q[2]])));
  g(1980); g(2230); segni.push([a, punti.length - 1]); });
id.linea.setAttribute("d", curva(punti)); id.scia.setAttribute("d", curva(punti));
const LUNGO = id.linea.getTotalLength(), prova = document.createElementNS("http://www.w3.org/2000/svg", "path");
const lungo = k => { prova.setAttribute("d", curva(punti.slice(0, k + 1))); return prova.getTotalLength(); };
const E = segni.map(([a, b]) => [lungo(a), lungo(b)]);
const FERMO8 = E[6][0] + 330 + 640; // qui la linea si interrompe finché Luca non invia
// a che lunghezza è arrivata la linea al secondo t
const V = 1.5; // durata del volo tra due tappe
const chiavi = [[I[1] + .1, 860, 0], [I[1] + 2.6, E[0][1] * .92, 1], [I[2] - .7, E[0][1] * .95, 0]];
for (let i = 1; i < 8; i++) { const a = I[i + 1], z = I[i + 2];
  if (i == 1) chiavi.push([a + .6, E[1][0] + 200, 1], [a + 14.9, E[1][0] + 200, 0], [a + 15.6, E[1][0] + 2350, 1]);
  else if (i == 4) chiavi.push([a + .6, E[4][0] + 240, 1], [a + 6.6, E[4][0] + 240, 0], [a + 7.2, E[4][0] + 2350, 1]);
  else if (i == 6) chiavi.push([a + .7, FERMO8, 1], [a + T.invia, FERMO8, 0], [a + T.invia + .8, E[6][1] - 100, 1]);
  else if (i == 7) chiavi.push([a + 2.6, E[7][1] - 1250, 1], [a + T.avanti, E[7][1] - 1250, 0], [a + T.assunta + .3, E[7][1], 1]);
  else chiavi.push([a + 2.6, E[i][1] - 200, 1]);
  if (i < 7) chiavi.push([z - .7, E[i][1] - 60, 0]); }
const tra = (K, t, f) => { if (t <= K[0][0]) return f(K[0], K[0], 0); for (let i = 1; i < K.length; i++) if (t < K[i][0]) return f(K[i - 1], K[i], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); const u = K[K.length - 1]; return f(u, u, 0); };
const arrivo = t => tra(chiavi, t, (a, b, k) => mix(a[1], b[1], io(k)));

// --- telecamera: [t, x, y, scala, rotazione, volo] ---
const cam = []; const C = (t, i, x = 960, y = 540, s = 1, r = 0, volo = 0) => cam.push([t, X(i) + x, Y(i) + y, s, r, volo]);
C(0, 0); C(I[1], 0); C(I[2] - V / 2, 0, 1000, 540, 1.03);
const DENTRO = { 1: [[3, 930, 530, 1.04], [15.3, 900, 530, 1.05], [16.6, 1130, 480, 1.18], [20.4, 1130, 480, 1.18], [21.6, 960, 545, 1]], 2: [[2.6, 860, 540, 1.12], [4, 860, 540, 1.12], [5.4, 975, 540, 1.02]], 3: [[2.4, 850, 530, 1.1], [7.4, 900, 530, 1.06], [8.6, 930, 560, 1.03]], 4: [[6.6, 900, 540, 1.04], [8.2, 840, 540, 1.1], [9.6, 965, 540, 1.02]], 5: [[1, 960, 540, 1], [13, 965, 535, 1.04], [16.6, 965, 532, 1.04]], 6: [[4.6, 975, 545, 1.05], [6.4, 960, 545, 1]], 7: [[5.4, 940, 540, 1.04], [6.3, 970, 550, 1.04], [8.4, 970, 550, 1.04], [9.1, 980, 556, 1.06], [12, 970, 548, 1.03]] };
for (let i = 1; i < 8; i++) { const a = I[i + 1]; C(a + V / 2, i, 960, 540, 1, 0, 1); (DENTRO[i] || []).forEach(([t, ...q]) => C(a + t, i, ...q)); if (i < 7) { const u = cam[cam.length - 1]; cam.push([I[i + 2] - V / 2, u[1] + 14, u[2], u[3], 0, 0]); } }
const LARGO = .09, YM = 200 + 540; // vista d'insieme
cam.push([I[9] - .5, cam[cam.length - 1][1], cam[cam.length - 1][2], cam[cam.length - 1][3], 0, 0], [I[9] + 2.6, X(4) + 1138, YM + (540 - 440) / LARGO, LARGO, 0, 2]);
const colpi = [[I[2] + T.fasi[0], 5], [I[2] + T.fasi[1], 5], [I[2] + T.fasi[2], 5], [I[4] + T.scelta, 10], [I[5] + T.evento, 9], [I[6] + T.voto, 11], [I[7] + T.invia, 12], [I[8] + T.avanti, 16], [I[8] + T.finale, 7], [I[8] + T.assunta, 18]];
const ripresa = t => tra(cam, t, (a, b, k) => { const v = b[5], e = io(k), l = Math.sin(Math.PI * e), s = v == 2 ? Math.exp(mix(Math.log(a[3]), Math.log(b[3]), e)) : mix(a[3], b[3], e) * (v ? 1 - .5 * l : 1);
  // nello zoom finale il punto fisso resta la parola "Assunta" finché c'è spazio
  const q = v == 2 && a !== b ? (1 / s - 1 / a[3]) / (1 / b[3] - 1 / a[3]) : e; let x = mix(a[1], b[1], q), y = mix(a[2], b[2], q), r = v == 1 ? -5 * Math.sin(2 * Math.PI * e) : v == 2 ? 4 * l : 0;
  for (const [c, f] of colpi) { const d = t - c - .22; if (d > 0 && d < .5) { const z = f * Math.pow(1 - d / .5, 2); x += z * Math.sin(d * 95); y += z * Math.cos(d * 80); } }
  return { x, y, s, r: r * Math.PI / 180 }; });
const proietta = (c, x, y) => { const a = (x - c.x) * c.s, b = (y - c.y) * c.s, k = Math.cos(c.r), h = Math.sin(c.r); return [960 + a * k - b * h, 540 + a * h + b * k]; };

// --- il turno: [t, tappa, x, y, larghezza, nome, scala] ---
const LN = { Anna: 210, Sofia: 210, Marco: 230, Luca: 190, "Marco e Luca": 470, noi: 150 }, TX = [0, 492, 440, 492, 800, 440, 440, 492];
const giri = [[I[1] + T.accende, 0, 200, 700, "Anna", .9]];
[["Anna", 185], ["Sofia", 660], ["Marco", 1105], ["Luca", 1545]].forEach(([n, x], i) => { if (i) giri.push([I[1] + T.salti[i] - .55, 0, giri[giri.length - 1][2], 330, giri[giri.length - 1][4], .9]); giri.push([I[1] + T.salti[i], 0, x, 330, n, .9]); });
["Anna", "Sofia", "Anna", "Anna", "Marco e Luca", "Luca", "Anna"].forEach((n, k) => { const i = k + 1, u = giri[giri.length - 1]; giri.push([I[i + 1] - V / 2, u[1], u[2], u[3], u[4], u[5]], [I[i + 1] + V / 2 + .1, i, TX[i], 88, n, 1]); });
{ const u = giri[giri.length - 1]; giri.push([I[8] + 14, ...u.slice(1)]); }
const turno = t => tra(giri, t, (a, b, k) => { const e = io(k), x = mix(X(a[1]) + a[2], X(b[1]) + b[2], e), y = mix(Y(a[1]) + a[3], Y(b[1]) + b[3], e), d = Math.abs(X(b[1]) + b[2] - X(a[1]) - a[2]), arco = (a[1] == b[1] ? -Math.min(150, d * .3) : 560) * Math.sin(Math.PI * e);
  return { x, y: y + arco, w: mix(LN[a[4]], LN[b[4]], e), nome: k < .5 ? a[4] : b[4], gira: a[4] == b[4] ? 0 : k < .5 ? k * 2 : (k - 1) * 2, s: mix(a[5], b[5], e), vel: d > 1 ? Math.sin(Math.PI * k) : 0 }; });
const NOI = { x: 802, y: 92 }; // accanto ad "Adesso tocca a"
const doveTurno = t => { const q = turno(t), c = ripresa(t), k = io(p(t, I[9] + T.noi - .9, 1.1)); let [x, y] = proietta(c, q.x, q.y), s = q.s * c.s, w = q.w, nome = q.nome, gira = q.gira, vel = q.vel;
  if (t > I[9] - .4) { const z = io(p(t, I[9] - .4, 1.6)); x = mix(x, 1500, z); y = mix(y, -140, z); s = mix(s, 1, z); if (k > 0) { x = mix(1500, NOI.x, k); y = mix(-140, NOI.y, out(p(t, I[9] + T.noi - .9, 1.1))); w = LN.noi; nome = "noi"; s = 1.12; gira = 0; vel = Math.sin(Math.PI * k); } }
  return { x, y, s, w, nome, gira, vel, r: c.r }; };

// --- momenti speciali di ogni tappa ---
const COD = "async function creaOrdine(o) {\n  const gia = await trova(o.id)\n  if (gia) return gia\n  return salva(o)\n}";
const onde = (s, voce, t, amp) => { const pari = d => d.replace(/^M-140/, "M-330").replace(/L2060 800$/, "L2230 800"); [[s.id.o1, 0, 1], [s.id.o2, .09, -.8], [s.id.o3, .18, .62]].forEach(([e, r, k]) => e.setAttribute("d", pari(onda(voce, t - r, 0, 1800, amp * k)))); };
const gira3 = (e, x, y, z = 0) => e.style.transform = `translateZ(${z}px) rotateY(${x}deg) rotateX(${y}deg)`;
const speciali = {
  1(s, t) { const vivo = t > .4 && t < 15.4; s.id.onde.style.display = vivo ? "" : "none"; if (vivo) onde(s, "voce1", t - T.voce1, 120); s.id.tre.textContent = T.spunte.filter(x => t >= x).length + "/3";
    const k = back(p(t, T.piano, .8)); s.id.scheda.style.opacity = p(t, T.piano, .25); gira3(s.id.scheda, mix(-65, -7 * (1 - io(p(t, 19.6, 1.4))), k), mix(12, 0, k), mix(-500, 0, k)); },
  2(s, t) { const k = back(p(t, .4, .9)); gira3(s.id.telefono, mix(70, 16 - 10 * p(t, 1, 7), k), mix(10, 3, k), mix(-600, 0, k)); s.id.telefono.style.opacity = p(t, .4, .3);
    const v = p(t, T.candida + .3, T.arriva - T.candida - .1), e = io(v); s.id.vola.style.opacity = p(t, T.candida + .25, .15); s.id.vola.style.transform = `translate(${mix(-640, 0, e)}px,${mix(120, 0, e) - 190 * Math.sin(Math.PI * e)}px) rotate(${-14 * Math.sin(Math.PI * e)}deg) scale(${mix(.5, 1, e)})`;
    s.id.quanti.textContent = [T.arriva, ...T.altri].filter(x => t >= x).length; },
  3(s, t) { const k = back(p(t, .5, .8)); gira3(s.id.cv, mix(-70, 14, k), 4, mix(-400, 0, k)); s.id.cv.style.opacity = p(t, .5, .25); const x = p(t, 1.6, 1.4); s.id.scan.style.top = 100 * x + "%"; s.id.scan.style.opacity = x > 0 && x < 1 ? 1 : 0;
    parole.forEach((e, i) => { const v = p(t, 2.1 + i * .2, 1.3), z = io(v); e.style.opacity = v > 0 && v < 1 ? cl(v * 6) * cl((1 - v) * 5) : 0; e.style.transform = `translate(${mix(170, 620 + i * 130, z)}px,${mix(430 + i * 62, 440, z) - (90 + i * 25) * Math.sin(Math.PI * z)}px) rotate(${(i % 2 ? 9 : -9) * Math.sin(Math.PI * z)}deg)`; }); },
  4(s, t) { const vivo = t > .4 && t < 7; [s.id.o1, s.id.o2, s.id.o3].forEach(e => e.style.display = vivo ? "" : "none"); if (vivo) onde(s, "voce2", t - T.voce2, 95); },
  5(s, t) { carte.forEach((e, i) => { const a = back(p(t, T.carte[i], .75)), d = T.carte[i + 1] ? io(p(t, T.carte[i + 1] - .1, .7)) : 0; e.style.opacity = p(t, T.carte[i], .2) * (1 - d); e.style.transform = `translate3d(${mix(700, 0, a) - 420 * d}px,${-60 * d}px,${-700 * d}px) rotateY(${mix(-70, 0, a) + 38 * d}deg)`; });
    s.id.codice.textContent = COD.slice(0, Math.round(COD.length * p(t, T.carte[2] + .8, 2.6))) + (t % .6 < .3 && t < T.carte[3] ? "▌" : ""); },
  6(s, t) { const k = io(p(t, T.invia - 1.6, 1.5)), v = io(p(t, T.invia + .25, .55)); s.id.zoom.style.transform = `translate(${mix(-290, 0, k)}px,0) scale(${mix(1.4, 1, k)})`; s.id.prima.style.transform = `perspective(900px) rotateX(${v * 90}deg)`; s.id.dopo.style.transform = `perspective(900px) rotateX(${(v - 1) * 90}deg)`; s.id.prima.style.visibility = v < .5 ? "" : "hidden"; s.id.dopo.style.visibility = v < .5 ? "hidden" : "";
    s.id.ferma.style.opacity = t < T.invia ? .5 : 0; },
  7(s, t) { cori.forEach((e, i) => { const d = t - T.assunta - .2, a = i * 2.4, f = 380 + (i * 137 % 420); if (d < 0 || d > 2.6) { e.style.opacity = 0; return; } e.style.opacity = cl((2.6 - d) * 1.2); const q = 1 - Math.exp(-d * 2.6); e.style.transform = `translate(${Math.cos(a) * f * q}px,${Math.sin(a) * f * q * .8 - 160 * q + 190 * d * d}px) rotate(${i * 40 + d * 260}deg)`; }); },
};

const zona = (c, x, y, w, h) => { const [a, b] = proietta(c, x + w / 2, y + h / 2); return Math.abs(a - 960) < 960 + w * c.s * .62 && Math.abs(b - 540) < 540 + h * c.s * .7; };
let punto = null;
function mostra(t) {
  t = cl(t, 0, T.durata - .001); const c = ripresa(t), matrice = `translate(960px,540px) rotate(${c.r}rad) scale(${c.s}) translate(${-c.x}px,${-c.y}px)`, inizia = t < I[1] + .6, fine = t - I[9];
  id.mondo.style.display = t < I[1] ? "none" : ""; id.mondo.style.transform = matrice;
  const cv = { ...c, x: c.x * .45, y: c.y * .45, s: Math.pow(c.s, .55) }; id.veli.style.opacity = 1 - .8 * p(fine, 2.4, 1.2); id.veli.style.transform = `translate(960px,540px) rotate(${c.r * .6}rad) scale(${cv.s}) translate(${-cv.x}px,${-cv.y}px)`;
  // linea e scia
  const l = arrivo(t), sp = c.s > .5 ? 4.5 : 4.5 * Math.pow(.5 / c.s, .82); id.linea.style.strokeWidth = sp; id.linea.style.strokeDasharray = `${Math.max(.01, l)} ${LUNGO * 2}`;
  const vel = cl((arrivo(t) - arrivo(t - .12)) / 260), coda = 520 * vel; id.scia.style.opacity = vel; id.scia.style.strokeWidth = sp * 2.2; id.scia.style.strokeDasharray = `${coda} ${LUNGO * 2}`; id.scia.style.strokeDashoffset = -(l - coda);
  // tappe
  [...id.pannelli.children].forEach(e => { const x = parseFloat(e.style.left), y = parseFloat(e.style.top); e.style.display = zona(c, x - 330, y - 200, 2580, 1480) ? "" : "none"; });
  staz.forEach((s, i) => { const ok = t >= I[1] && zona(c, X(i), Y(i), 1920, 1080) && (i > 0 || fine < 0); s.el.style.display = ok ? "" : "none"; if (!ok) return; const q = t - I[i + 1]; aggiorna(s, q); speciali[i]?.(s, q); });
  // 1: i messaggi arrivano dal fondo, poi vengono risucchiati in un punto
  id.inizio.style.display = inizia ? "" : "none";
  if (inizia) { const via = p(t, T.buio, .55); id.caos.style.transform = `scale(${1 + .012 * t})`; msg.forEach((e, i) => { const [, x, y] = MSG[i], a = p(t, T.messaggi[i], .45), z = mix(-2600, 0, out(a)) + 34 * (t - T.messaggi[i]), v = via * via * via; e.style.opacity = cl(a * 3) * (1 - p(t, T.buio + .35, .2)); e.style.transform = `translate(-50%,-50%) translate3d(${-x * v}px,${-y * v}px,${z}px) rotateY(${(x > 0 ? -1 : 1) * 14}deg) rotate(${via * via * 200 * (i % 2 ? 1 : -1)}deg) scale(${1 - v * .95})`; });
    const d = p(t, T.domanda, .5), u = p(t, I[1] - .05, .45); id.domanda.style.opacity = cl(d * 3) * (1 - u); id.domanda.style.transform = `scale(${mix(1.5, 1, out(d)) + .012 * Math.max(0, t - T.domanda) + u * .25})`; }
  // il punto della domanda cade, tocca la linea e diventa il turno
  const cade = p(t, I[1] - .55, .55 + T.accende); id.goccia.style.display = t > T.domanda && t < I[1] + T.accende ? "" : "none";
  if (id.goccia.style.display == "") { punto ||= { x: 1558, y: 577 }; const e = cade * cade, q = proietta(c, X(0) + 200 + 95, Y(0) + B), d = p(t, T.domanda, .5), k = mix(1.5, 1, out(d)) + .012 * Math.max(0, t - T.domanda); const px = 960 + (punto.x - 960) * k, py = 510 + (punto.y - 510) * k; id.goccia.style.opacity = cl(d * 3); id.goccia.style.background = cade > 0 ? "#2C9CE2" : "#fff"; id.goccia.style.transform = `translate(${mix(px, q[0], io(cade)) - 17}px,${mix(py, q[1], e) - 220 * Math.sin(Math.PI * cade) - 17}px) scale(${k},${k * (1 + .5 * Math.sin(Math.PI * cade))})`; }
  // il turno, con le ombre quando corre
  const acceso = t >= I[1] + T.accende; id.turno.style.display = acceso ? "" : "none";
  const metti = (e, q, x = 1) => { e.style.width = q.w + "px"; e.style.transform = `translate(${q.x}px,${q.y}px) rotate(${q.r}rad) scale(${q.s}) scale(${1 + q.vel * .25},${x}) skewX(${-q.vel * 12}deg)`; };
  if (acceso) { const q = doveTurno(t), n = back(p(t, I[1] + T.accende, .4)); id.nome.textContent = q.nome; id.nome.style.transform = `perspective(400px) rotateX(${q.gira * 90}deg)`; metti(id.turno, { ...q, s: q.s * n }); ombre.forEach((e, i) => { const r = (4 - i) * .035, o = doveTurno(t - r); e.style.display = q.vel > .08 ? "" : "none"; e.style.opacity = .1 + i * .06; metti(e, o); }); } else ombre.forEach(e => e.style.display = "none");
  // finale: tante selezioni insieme, poi il quadro generale
  id.dietro.style.display = id.sopra.style.display = fine > 0 ? "" : "none";
  if (fine > 0) { aggiorna(sopraS, fine); const forza = p(fine, .8, 1.2) * mix(1, .16, io(p(fine, 3, 1.4))); id.dietro.style.opacity = forza;
    vie.forEach((e, i) => { const y0 = 230 + i * 92, f = x => y0 + Math.sin(x * .0032 + i * 1.3 + fine * .22) * 46; const q = []; for (let x = -40; x <= 1960; x += 40) q.push(`${x} ${f(x).toFixed(1)}`); e.setAttribute("d", "M" + q.join("L")); e.style.opacity = i > 3 ? .55 * (1 - p(fine, 2.6, .9)) : .55; nomi[i].style.opacity = i > 3 ? 1 - p(fine, 2.6, .9) : 1; const x = (fine * (190 + i * 23) + i * 283) % 2200 - 160; nomi[i].style.transform = `translate(${x}px,${f(x + 50) - 24}px)`; }); }
}
window.mostra = mostra;
})();
