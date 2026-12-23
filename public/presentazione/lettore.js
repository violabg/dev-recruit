// Lettore della pagina: tre racconti, ognuno come video continuo o come presentazione che si ferma a ogni scena e aspetta un tocco.
(() => {
  const $ = id => document.getElementById(id), palco = $("palco"), avvio = $("avvio"), barra = $("barra"), audio = $("audio");
  const misura = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); palco.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`; };
  addEventListener("resize", misura); misura();
  const script = src => new Promise((si, no) => { const s = document.createElement("script"); s.src = src; s.onload = si; s.onerror = no; document.body.append(s); });
  // orologio, scene e immagini di un racconto
  const carica = async v => {
    await Promise.all(["400 88px Caslon", "400 28px RedHat", "700 28px RedHat"].map(f => document.fonts.load(f)));
    await script(`presentazione/${v}/tempi.js`); await script(`presentazione/${v}/video.js`);
    await Promise.all([...palco.querySelectorAll("img")].map(e => e.complete || new Promise(si => { e.onload = e.onerror = si; })));
  };
  // #esporta-giornata e così via: solo il palco, per produrre immagini e video
  const esporta = location.hash.match(/^#esporta-(percorso|turno|giornata)$/);
  if (esporta) { avvio.remove(); barra.remove(); window.pronto = carica(esporta[1]); return; }

  let modo = null, attivo = false, F = [], t = 0, scena = 0, fermo = false, prima = 0, avanzato = false, blocco = null;
  const tieniAcceso = async () => { try { blocco = await navigator.wakeLock?.request("screen"); } catch { /* schermo non bloccabile: si va avanti */ } };
  const disegna = () => {
    mostra(t); barra.className = fermo || audio.paused ? "ferma" : "";
    $("conto").textContent = `${scena + 1} / ${F.length}`;
    $("suggerimento").textContent = modo == "presenta" && fermo && !avanzato ? "Tocca per continuare" : "";
    $("indietro").disabled = scena == 0; $("avanti").disabled = scena == F.length - 1 && (fermo || modo == "video");
  };
  const fermati = k => { scena = k; t = F[k]; fermo = true; audio.pause(); disegna(); };
  // l'orologio dell'audio avanza a scatti su alcuni browser: lo si insegue con quello dello schermo
  const giro = ora => {
    const dt = Math.min(.1, (ora - prima) / 1000); prima = ora;
    if (!audio.paused && !fermo) {
      const vero = audio.currentTime; t += audio.readyState > 2 ? dt : 0; t = Math.abs(vero - t) > .12 ? vero : t + (vero - t) * .08;
      if (modo == "presenta" && t >= F[scena]) fermati(scena);
      else { if (modo == "video") scena = Math.max(0, TEMPI.inizio.findLastIndex(x => t >= x - .01)); disegna(); }
    }
    requestAnimationFrame(giro);
  };
  const suona = () => audio.play().catch(e => { if (e.name != "AbortError") disegna(); });
  const parti = async (v, m) => {
    audio.src = `presentazione/audio/${v}${m == "presenta" ? "-presentazione" : ""}.m4a`;
    audio.play().then(() => attivo || audio.pause(), () => {}); // subito, dentro il clic: Safari lo richiede. Poi aspetta le immagini
    avvio.hidden = true; await carica(v); modo = m; F = TEMPI.ferme; attivo = true; audio.currentTime = 0;
    barra.hidden = false; barra.dataset.modo = m; suona(); tieniAcceso(); disegna(); prima = performance.now(); requestAnimationFrame(giro);
  };
  const vaiVideo = k => { scena = k; t = audio.currentTime = TEMPI.inizio[k]; if (fermo) { fermo = false; suona(); } disegna(); };
  const prossima = () => {
    if (modo == "video") { if (scena < F.length - 1) vaiVideo(scena + 1); return; }
    if (!fermo) { audio.currentTime = F[scena]; return fermati(scena); } // a metà scena: la mostra subito completa
    if (scena == F.length - 1) return;
    avanzato = true; scena++; fermo = false; t = audio.currentTime; suona(); disegna();
  };
  const precedente = () => { if (scena == 0) return; if (modo == "video") return vaiVideo(scena - 1); audio.currentTime = F[scena - 1]; fermati(scena - 1); };
  const tocco = () => { if (!attivo) return; if (fermo) { if (modo == "video") vaiVideo(0); else prossima(); } else if (audio.paused) suona(); else audio.pause(); };
  const schermo = () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e); };

  avvio.querySelectorAll("[data-modo]").forEach(b => b.onclick = () => parti(b.closest("[data-video]").dataset.video, b.dataset.modo));
  palco.onclick = $("fondo").onclick = tocco; $("indietro").onclick = precedente; $("avanti").onclick = prossima; $("pieno").onclick = schermo;
  $("chiudi").onclick = () => { blocco?.release?.(); location.reload(); };
  if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) $("pieno").hidden = true;
  ["pause", "play"].forEach(e => audio.addEventListener(e, () => attivo && disegna()));
  audio.addEventListener("ended", () => { if (attivo) { scena = F.length - 1; t = TEMPI.durata; fermo = true; disegna(); } }); // il riepilogo finale resta a schermo
  addEventListener("keydown", e => {
    if (!attivo || e.metaKey || e.ctrlKey || e.target.closest?.("button")) return;
    const f = { Space: tocco, Enter: tocco, ArrowRight: prossima, PageDown: prossima, ArrowLeft: precedente, PageUp: precedente, KeyF: schermo }[e.code];
    if (f) { e.preventDefault(); f(); }
  });
  document.addEventListener("visibilitychange", () => { if (!attivo) return; if (document.hidden) audio.pause(); else tieniAcceso(); });
})();
