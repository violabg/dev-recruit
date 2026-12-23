// Orologio di "Dalla posizione alla decisione", in secondi. Musica a 100 battute al minuto: una misura dura 2,4 secondi.
(function (g) {
  const misure = [3, 3, 5, 11, 3, 4, 7, 6, 4, 6, 3, 5, 6, 7];
  const inizio = misure.reduce((l, m) => [...l, +(l[l.length - 1] + m * 2.4).toFixed(1)], [0]), durata = inizio.pop();
  g.TEMPI = {
    inizio, durata,
    // modalità presentazione: istante in cui ogni scena è completa e aspetta un tocco
    ferme: [6.7, ...inizio.slice(2).map(x => +(x - .5).toFixed(2)), durata - 1],
    fogli: [0.5, 1.3, 1.9, 2.4, 2.8, 3.15, 3.45, 3.72, 3.96, 4.18, 4.38, 4.56], // 1
    clic: [0.7, 1.6, 2.9, 3.8, 4.5, 4.9, 5.3, 5.8, 6.2, 6.6, 7.1, 7.6, 8.2], // 3
    voce1: 1.2, piano: 15.5, avvia: 17.3, spunte: [18.2, 19.2, 20.2], esito: 20.6, // 4
    percorso: [1.2, 1.8, 2.4], // 5
    canali: [0.4, 0.8, 1.2, 1.6], // 6
    arrivi: [0.5, 0.8, 1.1, 1.4, 1.7], sintesi: 5.2, scelta: 9.6, scarta: 11.4, // 7
    conoscitivo: 0.7, voce2: 1.5, conferma: 8.3, evento: 9.2, // 8
    voci: [2.0, 2.9, 3.8, 4.7], // 9
    tipi: [1.0, 1.35, 1.7, 2.05, 2.4], link: 4.6, codice: 5.5, corretta: 9.1, proposta: 9.8, voto: 10.8, // 10
    inviato: 3.6, // 11
    sblocco: 6.6, // 12
    avanti: 7.2, finale: 8.7, assunto: 9.9, // 13
    tappa: [0.6, 1.8, 3.0, 4.2, 6.6], ritorno: 8.4, // 14
  };
})(globalThis);
