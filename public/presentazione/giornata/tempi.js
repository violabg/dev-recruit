// Orologio di "Una giornata in DevRecruit", in secondi. Musica a 120 battute al minuto: una misura dura 2 secondi.
(function (g) {
  const misure = [3, 4, 11, 4, 5, 8, 7, 5, 4, 4, 5, 4, 8, 9];
  const inizio = misure.reduce((l, m) => [...l, l[l.length - 1] + m * 2], [0]), durata = inizio.pop();
  g.TEMPI = {
    inizio, durata,
    // modalità presentazione: istante in cui ogni scena è completa e aspetta un tocco
    ferme: [4.6, ...inizio.slice(2).map(x => x - .55), durata - 1],
    titolo: 0.5, schermi: [0, .25, .5, .75, 1, 1.25, 1.5, 1.75], // 1
    assistente: 7.0, // 2
    voce1: 1.0, invia1: 15.1, ricerche: [15.5, 15.7, 15.9], piano: 16.2, avvia1: 18.0, spunte: [18.5, 19.0, 19.5], esito1: 20.0, // 3
    link: 7.0, // 4
    nome: 1.2, cognome: 2.0, email: 2.8, cv: 4.4, candida: 7.0, // 5
    sintesi: 1.5, legge: 2.0, voto: 9.0, scelta: 12.0, // 6
    voce2: 0.8, invia2: 5.9, piano2: 6.4, avvia2: 8.0, esito2: 8.5, agenda: 10.5, // 7
    aggiungi: 4.0, live: 4.5, link2: 8.0, // 8
    codice: 1.0, completa: 6.0, // 9
    ai: 2.0, dieci: 2.6, positivo: 3.4, si: 4.6, invio: 6.7, // 10
    scrive: 1.0, invioLuca: 5.5, sblocco: 6.0, // 11
    gira: 3.5, // 12
    avanti: 5.0, decisione: 6.5, registra: 9.5, conferma: 11.5, assunta: 12.0, // 13
    tappa: [.5, 1.5, 2.5, 3.5, 4.5], ritorno: 6.5, principio: 8.0, // 14
  };
})(globalThis);
