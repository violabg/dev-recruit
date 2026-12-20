// Lettore della pagina: video continuo, oppure presentazione che si ferma a ogni scena e aspetta un tocco.
(() => {
  const T = TEMPI, $ = id => document.getElementById(id), palco = $("palco"), avvio = $("avvio"), barra = $("barra"), audio = $("audio");
  const misura = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); palco.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`; };
  addEventListener("resize", misura); misura();
  if (location.hash === "#esporta") { avvio.remove(); barra.remove(); return; }

  const MODI = { presenta: "presentazione/audio/colonna-presentazione.m4a", video: "presentazione/audio/colonna-sonora.m4a" }, F = T.ferme, ultima = F.length - 1;
  let modo = null, t = 0, scena = 0, fermo = false, prima = 0, avanzato = false, blocco = null;
  const tieniAcceso = async () => { try { blocco = await navigator.wakeLock?.request("screen"); } catch { /* schermo non bloccabile: si va avanti */ } };
  const disegna = () => {
    mostra(t); barra.hidden = !modo; if (!modo) return;
    const inPausa = fermo || audio.paused;
    barra.className = inPausa ? "ferma" : ""; barra.dataset.modo = modo;
    $("conto").textContent = `${scena + 1} / ${F.length}`;
    $("suggerimento").textContent = modo == "presenta" && fermo && !avanzato ? "Tocca per continuare" : "";
    $("indietro").disabled = scena == 0; $("avanti").disabled = fermo && scena == ultima;
  };
  const fermati = k => { scena = k; t = F[k]; fermo = true; audio.pause(); disegna(); };
  // l'orologio dell'audio avanza a scatti su alcuni browser: lo si insegue con quello dello schermo
  const giro = ora => {
    if (!modo) return;
    const dt = Math.min(.1, (ora - prima) / 1000); prima = ora;
    if (!audio.paused && !fermo) {
      const vero = audio.currentTime; t += audio.readyState > 2 ? dt : 0; t = Math.abs(vero - t) > .12 ? vero : t + (vero - t) * .08;
      if (modo == "presenta" && t >= F[scena]) fermati(scena);
      else { if (modo == "video") { scena = F.findIndex(f => t < f); if (scena < 0) scena = ultima; } disegna(); }
    }
    requestAnimationFrame(giro);
  };
  const suona = () => { const p = audio.play(); p?.catch(e => { if (e.name != "AbortError") chiudi(); }); };
  function parti(m) {
    modo = m; avvio.hidden = true; scena = 0; t = 0; fermo = false; audio.src = MODI[m]; audio.currentTime = 0; suona(); tieniAcceso(); disegna();
    prima = performance.now(); requestAnimationFrame(giro);
  }
  function chiudi() { modo = null; audio.pause(); blocco?.release?.(); blocco = null; avvio.hidden = false; t = T.durata - 1.2; disegna(); }
  const vai = k => { audio.currentTime = F[k]; fermati(k); };
  const prossima = () => {
    if (modo == "video") { if (scena < ultima) audio.currentTime = t = F[scena] + .01; return; }
    if (!fermo) return vai(scena); // a metà scena: la mostra subito completa
    if (scena == ultima) return;
    avanzato = true; scena++; fermo = false; t = audio.currentTime; suona(); disegna();
  };
  const precedente = () => { if (scena == 0) return; if (modo == "video") { audio.currentTime = t = scena > 1 ? F[scena - 2] + .01 : 0; scena--; if (fermo) { fermo = false; suona(); } disegna(); } else vai(scena - 1); };
  const tocco = () => { if (fermo) prossima(); else { audio.paused ? suona() : audio.pause(); disegna(); } };
  const schermo = () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e); };

  $("durata").textContent = `${Math.floor(T.durata / 60)}:${String(Math.round(T.durata % 60)).padStart(2, "0")}`;
  $("presenta").onclick = () => parti("presenta"); $("guarda").onclick = () => parti("video");
  palco.onclick = () => modo && tocco(); $("fondo").onclick = palco.onclick;
  $("indietro").onclick = precedente; $("avanti").onclick = prossima; $("pieno").onclick = schermo; $("chiudi").onclick = chiudi;
  if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) $("pieno").hidden = true;
  audio.addEventListener("pause", () => modo && disegna());
  audio.addEventListener("ended", () => { if (modo) { scena = ultima; t = T.durata; fermo = true; disegna(); } }); // lo schema finale resta a schermo
  addEventListener("keydown", e => {
    if (!modo || e.metaKey || e.ctrlKey) return;
    const f = { Space: tocco, Enter: tocco, ArrowRight: prossima, PageDown: prossima, ArrowLeft: precedente, PageUp: precedente, KeyF: schermo }[e.code];
    if (f) { e.preventDefault(); f(); }
  });
  document.addEventListener("visibilitychange", () => { if (!modo) return; if (document.hidden) audio.pause(); else tieniAcceso(); });
  document.fonts.ready.then(() => { if (!modo) chiudi(); }); chiudi();
})();
