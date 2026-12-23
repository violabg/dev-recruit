// Orologio di "A chi tocca?", in secondi. Musica a 100 battute al minuto: una misura dura 2,4 secondi.
(function (g) {
  const misure = [4, 3, 11, 4, 6, 6, 8, 5, 6, 9];
  const inizio = misure.reduce((l, m) => [...l, +(l[l.length - 1] + m * 2.4).toFixed(1)], [0]), durata = inizio.pop();
  g.TEMPI = {
    inizio, durata,
    // modalità presentazione: istante in cui ogni scena è completa e aspetta un tocco
    ferme: [inizio[1] - .6, ...inizio.slice(2).map(x => +(x - .8).toFixed(2)), durata - 1],
    messaggi: [0.4, 1.3, 2.1, 2.8, 3.4, 3.9, 4.3, 4.6, 4.85, 5.05, 5.2, 5.32], buio: 5.7, domanda: 6.4, // 1
    accende: 0.35, salti: [2.4, 3.3, 4.2, 5.1], // 2
    voce1: 1.2, piano: 15.5, avvia: 17.3, spunte: [18.2, 19.2, 20.2], esito: 20.6, fasi: [21.2, 21.8, 22.4], // 3
    candida: 3.4, arriva: 4.4, altri: [5.2, 5.6, 6.0], // 4
    sintesi: 3.2, scelta: 8.2, scarta: 10.2, // 5
    conoscitivo: 0.8, voce2: 1.5, conferma: 8.3, evento: 9.2, // 6
    carte: [0.9, 5.0, 9.2, 13.8], proposta: 14.6, voto: 16.2, // 7
    dubbio: 2.6, invia: 6.0, // 8
    avanti: 6.0, finale: 7.5, assunta: 8.7, // 9
    noi: 11.2, tappe: [3.4, 4.2, 5.0, 5.8, 7.4], // 10
  };
})(globalThis);
