# DevRecruit — Note interne del POC

Materiale di lavoro per chi presenta, verifica e sviluppa il POC. **Non è collegato dall'applicazione:** la guida per chi usa l'app è dentro il prodotto, alla pagina `/guida` (`app/guida` + `components/guide`).

---

## 1. Primo amministratore e deploy

`pnpm user:make-admin <email>` promuove ad amministratore un account già esistente: imposta ruolo `admin`, email verificata e account attivo (sbloccato se era bloccato); non crea mai account. Serve solo al primo amministratore: le altre registrazioni le verifica un amministratore dall'app, perché l'applicazione non invia email.

In produzione la procedura, nell'ordine, è:

1. `pnpm db:migrate:deploy` sul database di produzione;
2. `pnpm user:make-admin <email>` con il `DATABASE_URL` di produzione;
3. il deploy dell'applicazione.

Gli altri amministratori si nominano dall'app, in Impostazioni → Utenti.

---

## 2. Demo HR in dieci minuti

In modalità POC (`POC_MODE=true`), usa il pulsante **Guida Demo HR** in basso nella sidebar (sopra il menu utente) per aprire la guida interattiva `/demo` in una finestra affiancata: controlla automaticamente se i dati dimostrativi sono puliti o rimasti modificati da una prova precedente, offre i CV sintetici scaricabili, guida la finestra principale dell’app sui singoli passaggi cambiando profilo POC quando serve e include il pulsante **Ripristina demo** per riportare allo stato iniziale solo lo scenario Demo HR (senza toccare gli altri dati).

Usa solo dati di fantasia. Le due posizioni **Demo HR** sono aperte e visibili anche in /recruiting. Apri direttamente la [posizione pubblica](/recruiting/positions/hr-demo-backend) per evitare di mostrare altri annunci. Gli esempi sono candidature distinte, predisposte in momenti diversi. Le modifiche confermate restano nel database finché non usi **Ripristina demo** dalla finestra `/demo`.

1. **Ingresso, 2 minuti.** Mostra il form pubblico. Aggiungi una seconda posizione e torna al form mantenendo dati e allegato. Nell’area team seleziona Anna Conti e mostra Nuovo candidato per i CV ricevuti via email. Il selettore simula le persone del POC.
2. **Triage, 2 minuti.** Apri [Backend Engineer](/dashboard/positions/hr-demo-backend) da Le mie azioni o Posizioni. [Sofia Riva](/dashboard/applications/hr-demo-app-sofia) ha un PDF di esempio. Verifica le informazioni sul documento. Con o senza AI, la decisione è di Anna. [Pietro Villa](/dashboard/applications/hr-demo-app-pietro) attende la pianificazione.
3. **Colloquio, 3 minuti.** Passa a Marco Rossi. La [sessione di Marta Neri](/dashboard/sessions/hr-demo-session-marta-1) ha una prova TypeScript facoltativa. La data è fissata alla creazione dello scenario. Per mostrare un riscontro mancante, passa a Luca Ferri e apri [Diego Costa](/dashboard/applications/hr-demo-app-diego). Luca ha una bozza privata. Chiedi a chi prova il prodotto di trovare il blocco e spiegare chi deve agire.
4. **Decisione, 3 minuti.** Torna ad Anna. [Alice Serra](/dashboard/applications/hr-demo-app-alice) attende Avanti o Stop ed è anche in [triage per una seconda posizione](/dashboard/applications/hr-demo-app-alice-api). Apri la [decisione di Elisa Fontana](/dashboard/applications/hr-demo-app-elisa/decision). Confronta i riscontri tecnici, il commento del cliente raccolto da Giulia e le aspettative. Mostra la conferma senza salvare. [Matteo Landi](/dashboard/applications/hr-demo-app-matteo) mostra un’assunzione conclusa.

Per provare una bozza con l’assistente apri Nuova posizione e chiedi «Precompila senza salvare una posizione per Backend Engineer senior a Milano, lavoro ibrido, TypeScript e PostgreSQL, progetto ordini». Controlla ogni campo. La dettatura resta modificabile. Per la prova senza servizi esterni usa i riscontri già disponibili. Il team condivide link e inviti manualmente.

## 3. Preparazione dei dati

Lo script dedicato richiede POC_MODE=true, gli utenti di esempio attivi, il ramo Neon atteso e, facoltativamente, un PDF sintetico con testo selezionabile (in alternativa usa quello incluso in `public/demo/DevRecruit-CV-Sofia-Riva-demo.pdf`). Verifica il database configurato prima di usarlo. Non ripristina le candidature già modificate: per azzerare una prova già eseguita usa **Ripristina demo** nella finestra `/demo`. Se la posizione principale esiste, lo script termina senza scrivere.

```sh
pnpm exec tsx prisma/seed-hr-demo.ts <id-ramo-neon> <percorso-pdf-sintetico>
```

## 4. Limiti della prova

- Gli intervistatori interni registrano le osservazioni del cliente. Prima di aprire accessi esterni, verificare permessi per incarico, file, strumenti MCP e operazioni amministrative e disattivare il selettore POC.
- Le modifiche operative alla posizione sono condivise. Concordare con HR chi può sostituire il responsabile e come gestire un intervistatore indisponibile.
- Il form pubblico conserva il CV già presente a parità di email. Il team verifica l’identità prima di sostituirlo dal profilo. Se il caricamento fallisce controllare il CV in triage e recuperarlo con il candidato.
- L’AI in pagina e l’assistente possono inviare contenuti a servizi esterni. I modelli e le alternative sono configurati in lib/services/ai/models.ts. Per i client MCP consultare [Dati e privacy](mcp.md). Prima dei dati reali verificare accesso privato agli allegati, informativa, conservazione, trattamento dei fornitori e tracciabilità delle correzioni.
