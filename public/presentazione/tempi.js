// Orologio unico del video, in secondi: lo leggono sia l'animazione sia la colonna sonora.
// Musica a 100 battute al minuto: una misura dura 2,4 secondi e ogni scena parte su una misura.
(function (g) {
  const misure = [3, 3, 5, 11, 4, 7, 5, 4, 6, 3, 6, 4, 3]; // durata delle prime 13 scene, in misure
  const inizio = misure.reduce((l, m) => [...l, +(l[l.length - 1] + m * 2.4).toFixed(1)], [0]);
  const durata = +(inizio[13] + 14.4).toFixed(1);
  const T = {
    inizio, durata,
    // modalità presentazione: istante in cui ogni scena è completa e aspetta un tocco
    ferme: [6.7, ...inizio.slice(2).map(x => +(x - 0.5).toFixed(1)), +(durata - 1).toFixed(1)],
    fogli: [0.5, 1.3, 1.9, 2.4, 2.8, 3.15, 3.45, 3.72, 3.96, 4.18, 4.38, 4.56], // scena 1
    clic: [0.7, 1.6, 2.9, 3.8, 4.5, 4.9, 5.3, 5.8, 6.2, 6.6, 7.1, 7.6, 8.2], // scena 3: i 13 clic reali
    voce1: 1.2, piano: 15.5, avvia: 17.3, spunte: [18.2, 19.2, 20.2], esito: 20.6, // scena 4
    canali: [0.4, 0.8, 1.2, 1.6], // scena 5
    arrivi: [0.5, 0.8, 1.1, 1.4, 1.7], sintesi: 5.2, scelta: 9.6, scarta: 11.4, // scena 6, triage
    conoscitivo: 0.7, voce2: 1.5, evento: 6.8, // scena 7
    voci: [2.0, 2.9, 3.8, 4.7], // scena 8
    tipi: [1.0, 1.35, 1.7, 2.05, 2.4], link: 4.6, codice: 5.5, corretta: 9.1, proposta: 9.8, voto: 10.8, // scena 9, esercizio
    inviati: [3.6, 4.2], // scena 10
    avanti: 7.2, finale: 8.7, assunto: 9.9, // scena 11
    frasi: [3.6, 4.8, 6.0], // scena 12
    segno: 1.6, titolo: 2.2, // scena 13
    tappa: [0.6, 1.8, 3.0, 4.2, 5.4, 7.2], ritorno: 8.4, // scena 14, schema finale
  };
  g.TEMPI = T;
})(globalThis);
