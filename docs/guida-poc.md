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

## 2. Demo HR in venti minuti circa

In modalità POC (`POC_MODE=true`), usa il pulsante **Guida Demo HR** in basso nella sidebar (sopra il menu utente) per aprire la guida interattiva `/demo` in una finestra affiancata: controlla automaticamente se i dati dimostrativi sono puliti o rimasti modificati da una prova precedente, offre i CV sintetici scaricabili, guida la finestra principale dell’app sui singoli passaggi cambiando profilo POC quando serve e include il pulsante **Ripristina demo** per riportare allo stato iniziale solo lo scenario Demo HR (senza toccare gli altri dati).

Usa solo dati di fantasia. Scarica i due CV da `/demo`, affianca la guida all’app e scegli **Inizia**. Per ogni tappa usa **Apri** una sola volta e attendi il cambio di pagina e profilo. Passa il mouse sulle parole sottolineate o raggiungile con Tab per evidenziare il punto nell’app. Verifica **Fatto quando**. Aprendo una tappa la guida spunta le precedenti. Puoi correggere le spunte a mano e spuntare l’ultima tappa alla fine. **Riprendi** torna alla prima tappa non completata. Le modifiche confermate restano nel database. **Ripristina demo** ricrea anche le fasi delle due posizioni e cancella le personalizzazioni della prova. Ogni candidato dello scenario ha un CV PDF di fantasia allegato (file in `public/demo`), che il ripristino conserva.

1. **Come arrivano i candidati, 3 minuti.** Da [/recruiting](/recruiting) un candidato sceglie Backend Engineer, compila il modulo, usa **Aggiungi altre posizioni** per aggiungere il Consulente integrazioni API senza perdere i dati e invia. Poi, come Anna Conti, [Nuovo candidato](/dashboard/candidates/new?positionId=hr-demo-backend) registra un CV arrivato per email (il Word di Irene Moretti).
2. **Il CV di Sofia, 4 minuti.** Come Anna: [Le mie azioni](/dashboard), con Sofia Riva tra i **CV da valutare**; poi la [posizione](/dashboard/positions/hr-demo-backend) con le colonne e i badge **Tocca a te**; si clicca la card di [Sofia Riva](/dashboard/applications/hr-demo-app-sofia) nel Triage (**Apri il CV**, **Genera sintesi AI del CV**, **In selezione**) e si pianifica il Conoscitivo con **Pianifica sessione**. Da qui la demo segue sempre Sofia.
3. **Il primo colloquio, 4 minuti.** Come Giulia Bianchi: **Inizia la sessione**, **Note libere**, **Termina la sessione** e **Conferma**, poi checklist, **Informazioni pratiche** e **Invia**. Come Anna: **Avanti** e pianificazione della Prova tecnica.
4. **La prova tecnica, 6 minuti.** Come Marco Rossi: **Genera dal CV**, attendi la proposta, **Aggiungi le selezionate** e **Salva domande**, **Inizia la sessione**, **Apri esercizio**, **Termina la sessione**, esito dell'esercizio e **Invia**. Come Anna, in **Le mie azioni** Sofia compare subito in **In attesa di riscontri** (e nella sua pagina: «Tocca a Luca Ferri · riscontro»). Come Luca: **Scrivi i riscontri** e **Invia**. Come Anna: **Avanti** e pianificazione dell'Incontro con il cliente.
5. **Cliente e decisione, 4 minuti.** Come Giulia: la sessione con il parere del referente. Come Anna: **Avanti**, **Decisione finale**, **Registra la decisione** e **Conferma decisione**.

Extra: come Anna, apri Nuova posizione e chiedi all'**Assistente** (Cmd/Ctrl+J) «Compila in anteprima il titolo e la Job Description per un Backend Engineer senior a Milano, lavoro ibrido, TypeScript e PostgreSQL, progetto ordini. Non salvare.». Controlla i campi e scegli **Ripristina** nell’assistente per scartare l’anteprima. Il team condivide link e inviti manualmente.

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
