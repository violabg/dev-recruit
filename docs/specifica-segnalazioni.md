# Segnalazioni dall'assistente: specifica tecnica

**Stato:** proposta, da valutare solo se il POC viene accettato. Nessuna parte è sviluppata, salvo dove è scritto "esiste già".
**Data:** 24 dicembre 2026.
**Livello di dettaglio:** definisce funzioni, regole e componenti. Hosting, modello AI e tempi sono ancora da decidere (sezione 11).

## 1. Obiettivo

Chi usa DevRecruit segnala un problema o chiede una nuova funzione direttamente dall'assistente dell'app. Lo sviluppo riceve una issue completa sul repository GitHub aziendale.

- Chi segnala non ha bisogno di un account GitHub né di termini tecnici.
- Chi sviluppa trova contesto, comportamento atteso, comportamento reale e dettagli tecnici.
- Problemi e richieste arrivano in un solo posto, con lo stesso formato.

**Fuori ambito:** assistenza ai candidati, chat con un operatore, correzione automatica senza revisione umana.

## 2. Regole

1. **GitHub è la destinazione.** Il repository passa all'organizzazione aziendale su GitHub e le segnalazioni diventano issue.
2. **Nessuna issue parte senza la conferma di una persona.**
3. **Il modello AI non accede a GitHub.** Scrive solo la bozza: la issue la crea il server.
4. **I dati dei candidati restano fuori dalle issue.**
5. **La funzione non dipende dall'AI.** Un modulo semplice raccoglie gli stessi dati.
6. **Nessuna segnalazione si perde.** L'app la salva prima di inviarla a GitHub.

## 3. Percorso della segnalazione

1. **Aiuto.** L'assistente cerca prima la risposta nella guida `/guida`.
2. **Domande.** Se il problema resta, chiede solo ciò che manca, al massimo due o tre domande.
3. **Bozza.** Mostra una scheda modificabile con testo e dettagli tecnici allegati.
4. **Conferma.** La persona corregge, toglie ciò che non vuole inviare e conferma.
5. **Salvataggio e invio.** Il server salva la segnalazione e crea la issue. Se GitHub non risponde, la segnalazione resta in coda e l'app riprova.
6. **Stato.** La persona segue l'avanzamento in "Le mie segnalazioni" (fase 2).

Punti di ingresso: assistente, pagine di errore e modulo semplice. Il modulo serve anche nell'area `/admin`, dove l'assistente non è disponibile.

## 4. Componenti

| Componente | Compito | Situazione |
|---|---|---|
| Assistente (`/api/assistant`) | Conversazione, pagina corrente, utente e ruolo | Esiste già |
| Dettatura | Segnalazione a voce | Esiste già |
| Ricerca nella guida | Risposte prima del ticket | Da creare |
| Strumento `propose_ticket` | Produce la bozza, non scrive nulla | Da creare, sul modello di `propose_plan` |
| Scheda della bozza | Modifica e conferma | Da creare, sul modello della scheda dei piani |
| Modulo semplice | Stessi campi, senza AI | Da creare |
| Archivio delle segnalazioni | Bozza confermata, stato dell'invio, numero della issue | Da creare |
| Raccolta degli errori | Dettagli tecnici da browser e server | Da creare; i file `instrumentation` esistono già |
| Collegamento a GitHub | Crea le issue e, in fase 2, ne riceve lo stato | Da creare |

## 5. Contenuto del ticket

Un solo modello, versionato nel repository, vale per l'assistente, per il modulo e per la skill interna.

| Campo | Problema | Nuova funzione |
|---|---|---|
| Titolo | Sì | Sì |
| Descrizione | Cosa stavi facendo | Quale bisogno risolve e per chi |
| Dettaglio | Comportamento atteso e reale, passi per riprodurlo | Risultato atteso e criteri di accettazione |
| Impatto | Blocca il lavoro, lo rallenta, è un fastidio | Frequenza e persone coinvolte |
| Contesto | Pagina, ruolo, versione dell'app | Pagina e ruolo |
| Dettagli tecnici | Sì, se presenti | No |

L'etichetta della issue distingue `bug` ed `enhancement`. Un'altra etichetta indica che la segnalazione arriva dall'app ed è da smistare. La issue riporta un codice della segnalazione, non il nome di chi l'ha inviata: l'associazione resta nell'app.

### Riuso della skill `manage-work-item`

La skill è scritta per gli agenti di sviluppo e non diventa il prompt dell'assistente così com'è. L'assistente ne riprende le regole:

- distingue tra problema e nuova funzione;
- chiede chiarimenti finché la proposta è verificabile;
- mostra la proposta completa e aspetta un'approvazione esplicita.

Con lo stesso formato, `plan-bug-from-id` e `plan-user-story-from-id` leggono le segnalazioni senza conversioni. Dopo il trasferimento, i collegamenti delle skill vanno aggiornati al nuovo repository.

## 6. Dettagli tecnici degli errori

L'app non può leggere la console del browser a posteriori. Registra quindi gli errori mentre accadono, tiene in memoria solo gli ultimi e li allega quando la persona segnala.

| Origine | Cosa raccoglie | Dove |
|---|---|---|
| Browser | Errori JavaScript, promesse non gestite, `console.error`, richieste fallite (percorso e stato), ultime pagine visitate, tipo di browser | `instrumentation-client.ts` |
| Server | Errore originale, percorso, operazione | `onRequestError` in `instrumentation.ts` e logger dell'app |
| Collegamento | Lo stesso codice a schermo, nel log e nel ticket | Pagine di errore e azioni del server |

**Dove finiscono**

- **Nella issue:** sintesi, pagina, operazione, versione, browser e codice errore.
- **Nell'app, solo per chi amministra:** il dettaglio completo, con una durata di conservazione definita.
- **Mai raccolti:** testi scritti nei campi, CV, riscontri, email, password, cookie e contenuto delle richieste.

I messaggi di errore possono contenere dati personali: passano da un filtro e la persona li vede prima dell'invio.

### Codice errore nelle azioni del server (già presente)

- `runAction` (`lib/actions/run-action.ts`) genera un codice per ogni errore imprevisto e lo scrive nel log con l'operazione (`errorCode`).
- Il messaggio mostrato alla persona termina con "Codice errore: …".
- Gli errori previsti (dati non validi, sessione scaduta, servizio AI non disponibile, regole dell'app) restano senza codice.

L'errore è gestito, quindi `onRequestError` non scatta: per questi casi la fonte è il log di `runAction`.

### L'assistente conosce gli ultimi errori

La persona non deve copiare il codice prima che la notifica si chiuda: scrive "ho avuto un errore, puoi controllare?" e l'assistente sa già di quale errore si tratta.

- L'app tiene nel browser gli ultimi errori mostrati: codice, pagina, operazione e ora. Li conserva per la durata della scheda, così resistono a un ricaricamento.
- Gli errori arrivano all'assistente insieme alla domanda. Se sono più di uno, l'assistente chiede a quale ci si riferisce.
- Con questi dati l'assistente dice quale operazione è fallita e prepara la segnalazione.
- Per spiegare la causa servono i dettagli del server: vanno salvati nel database e ritrovati con il codice. L'assistente non mostra alla persona il dettaglio tecnico completo, riservato a chi amministra.

## 7. Collegamento a GitHub

- **Accesso:** una GitHub App dell'organizzazione, installata solo su quel repository, con il permesso di scrittura sulle sole issue. Il server usa token temporanei, che scadono dopo un'ora.
- **Credenziali:** solo nelle variabili d'ambiente del server, mai nel browser o nel prompt.
- **Invio:** un identificativo unico per segnalazione evita issue doppie quando l'app riprova.
- **Ritorno dello stato (fase 2):** un webhook firmato, verificato dal server, aggiorna "Le mie segnalazioni".
- **Isolamento:** tutto il codice che parla con GitHub sta in un solo modulo.

## 8. Sicurezza e privacy

| Rischio | Misura |
|---|---|
| Dati dei candidati in una issue | Codici al posto dei nomi, filtro automatico, avviso nella bozza, controllo umano |
| Troppe persone leggono le issue | Chi legge il repository legge tutte le issue: valutare un repository separato per l'assistenza |
| Dati reali inviati al modello AI | Fornitore con garanzie contrattuali su conservazione e addestramento |
| Istruzioni malevole nel testo | Il testo è un dato, mai un'istruzione; una persona lo approva prima che un agente di sviluppo lo legga |
| Invii ripetuti o abusi | Accesso obbligatorio e limite di segnalazioni per persona |
| Segreti nella cronologia Git | Controllo della cronologia prima del trasferimento del repository |

Ognuno vede solo le proprie segnalazioni. Chi amministra le vede tutte.

## 9. Fasi

| Fase | Contenuto | Dimensione | Dipende da GitHub |
|---|---|---|---|
| 0 | L'assistente risponde dalla guida | Piccola | No |
| 1 | Bozza, modulo semplice, dettagli tecnici, ultimi errori noti all'assistente, salvataggio, creazione della issue | Media | Sì |
| 2 | "Le mie segnalazioni", stato aggiornato, segnalazioni simili | Media | Sì |
| 3 | Dalla issue approvata al piano di sviluppo con gli agenti, con revisione umana | Piccola nel codice, delicata nel processo | Sì |

La proposta iniziale comprende le fasi 0 e 1. Le dimensioni sono relative: la stima si fa dopo le decisioni aperte.

## 10. Criteri di accettazione della prima versione

- Una domanda coperta dalla guida riceve una risposta, senza creare un ticket.
- Nessuna issue nasce senza una conferma esplicita.
- Con GitHub non raggiungibile, la segnalazione resta salvata e parte in seguito una sola volta.
- Con l'AI non disponibile, il modulo semplice crea la stessa issue.
- Un errore imprevisto mostra un codice che si ritrova nel log e nella issue.
- La persona vede tutti i dettagli tecnici prima dell'invio e può toglierli.
- I dati di prova riconoscibili inseriti nei campi non compaiono nei dettagli raccolti.

## 11. Decisioni aperte

1. Chi amministra l'organizzazione GitHub e autorizza la GitHub App?
2. Le issue stanno nel repository del codice o in uno separato per l'assistenza?
3. Chi smista le segnalazioni e con quali tempi di risposta?
4. Dove sarà ospitata l'app dopo il POC?
5. Quale modello AI è ammesso con dati reali?
6. Per quanto tempo si conservano i dettagli tecnici completi?
