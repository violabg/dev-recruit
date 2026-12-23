// Esporta il video: ogni fotogramma è un'immagine della pagina a un istante preciso.
// Uso: node esporta.mjs <ffmpeg> <percorso|turno|giornata> [fps] → public/presentazione/video/. Serve Google Chrome installato.
import { createRequire } from "node:module"; import { spawn, execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { chromium } = createRequire(import.meta.url)("@playwright/test");
const NOMI = { percorso: "dalla-posizione-alla-decisione", turno: "a-chi-tocca", giornata: "una-giornata" }, FF = process.argv[2], V = process.argv[3]; await import(`../public/presentazione/${V}/tempi.js`);
const FPS = +(process.argv[4] || 60), D = path.resolve(import.meta.dirname, "../public"), TOT = Math.round(TEMPI.durata * FPS), P = 5, tmp = fs.mkdtempSync(path.join(os.tmpdir(), "video-"));
const b = await chromium.launch({ channel: "chrome" }); let fatti = 0;
const pezzi = await Promise.all(Array.from({ length: P }, async (_, k) => {
  const pg = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); await pg.goto(`file://${D}/presentazione.html#esporta-${V}`); await pg.evaluate(() => window.pronto); await pg.evaluate(() => document.querySelectorAll("img").forEach(e => { e.decoding = "sync"; })); await pg.waitForTimeout(800);
  const f = path.join(tmp, `${k}.mp4`), ff = spawn(FF, ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(FPS), "-i", "-", "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", f], { stdio: ["pipe", "inherit", "inherit"] }), fine = new Promise(r => ff.on("close", r));
  for (let i = Math.floor(TOT * k / P); i < Math.floor(TOT * (k + 1) / P); i++) { await pg.evaluate(t => mostra(t), i / FPS); const im = await pg.screenshot({ type: "jpeg", quality: 96 }); if (!ff.stdin.write(im)) await new Promise(r => ff.stdin.once("drain", r)); if (++fatti % 600 == 0) console.log(`${fatti}/${TOT}`); }
  ff.stdin.end(); await fine; return f;
}));
await b.close(); fs.writeFileSync(path.join(tmp, "l.txt"), pezzi.map(f => `file '${f}'`).join("\n"));
execFileSync(FF, ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", path.join(tmp, "l.txt"), "-i", `${D}/presentazione/audio/${V}.m4a`, "-c", "copy", "-movflags", "+faststart", `${D}/presentazione/video/devrecruit-${NOMI[V]}.mp4`]); fs.rmSync(tmp, { recursive: true }); console.log("fatto", V);
