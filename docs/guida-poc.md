# DevRecruit — Note interne del POC

Materiale di lavoro per chi presenta, verifica e sviluppa il POC. **Non è collegato dall'applicazione:** la guida per chi usa l'app è dentro il prodotto, alla pagina `/guida` (`app/guida` + `components/guide`).

---

## 1. Primo amministratore e deploy

L'accesso usa solo Microsoft Entra ID (single tenant Spindox) con ricerca dipendenti via Microsoft Graph. Nella registrazione app su Microsoft Entra ID servono:

- Redirect URI Web: `http://localhost:3000/api/auth/callback/microsoft` (dev) e `https://dev-recruit-rho.vercel.app/api/auth/callback/microsoft` (produzione);
- permesso **Application** di Microsoft Graph `User.Read.All` con **Grant admin consent** attivo.

Variabili d'ambiente richieste:

- `MICROSOFT_CLIENT_ID`
- `MICROSOFT_CLIENT_SECRET`
- `MICROSOFT_TENANT_ID` (GUID concreto del tenant Spindox, mai `common` o `organizations`)
- `BETTER_AUTH_URL` e `NEXT_PUBLIC_APP_URL` impostati sull'URL dell'ambiente (es. `https://dev-recruit-rho.vercel.app`)
- `POC_MODE=false` in produzione

La migrazione revoca automaticamente tutte le sessioni legacy prive di collegamento Microsoft. Gli account locali preesistenti non collegati a un `oid` Entra ID non vengono collegati per email in automatico: eventuali collisioni vengono rifiutate.

`pnpm user:make-admin <email-spindox>` risolve prima il dipendente attivo su Microsoft Entra ID, assicura il collegamento immutabile tramite `oid` (rifiutando collisioni con email locali non collegate) e poi imposta ruolo `admin` e stato attivo.

Per collegare esplicitamente un account locale preesistente al corrispondente dipendente Microsoft Entra ID (preservando ruolo, posizioni e contenuti, e rimuovendo eventuali vecchie credenziali/sessioni), usa `pnpm user:link-entra <email-spindox>`.

In produzione la procedura, nell'ordine, è:

1. `pnpm db:migrate --db "$DATABASE_URL_PRODUZIONE"` sul database di produzione;
2. `pnpm user:make-admin <email-spindox>` con il `DATABASE_URL` di produzione e le credenziali Microsoft Entra ID;
3. il deploy dell'applicazione.

Gli altri amministratori e responsabili si nominano dall'app, in Impostazioni → Utenti (**Aggiungi da Spindox** oppure cambiando l'attore nella scheda utente).

---

## 2. Demo POC a capitoli (circa 21 minuti)

In modalità POC (`POC_MODE=true`), usa il pulsante **Guida Demo HR** in basso nella sidebar (sopra il menu utente) per aprire la guida interattiva `/demo` in una finestra affiancata: controlla automaticamente se i dati dimostrativi sono puliti o rimasti modificati da una prova precedente, guida la finestra dell’app cambiando profilo POC quando serve, offre la **guida visiva progressiva** (evidenzia automaticamente con un badge numerato il controllo da cliccare e avanza al passo successivo appena ci clicchi) e include il pulsante **Ripristina** per riportare allo stato iniziale solo lo scenario Demo HR (le 4 posizioni dimostrative e i loro candidati, senza toccare gli altri dati).

I **5 capitoli sono 100% indipendenti**: grazie ai candidati già posizionati in ogni stadio e alla posizione in bozza dedicata, puoi seguirli in sequenza oppure saltare direttamente a qualsiasi capitolo durante una presentazione.

1. **Cap. 1 · Preparare una posizione (4 min · Solo Responsabile: Anna Conti).** Parte dalla bozza **Frontend Engineer · Portale clienti (Demo HR)** (1 fase già pronta e 1 fase tecnica da preparare): stepper di preparazione bozza, aggiunta di una fase, preparazione AI di checklist/domande e intervistatori predefiniti, collegamento di un **Esercizio pratico** (gestito nel riquadro dedicato), pubblicazione della posizione. Include il passo facoltativo in **Nuova posizione** con *Dettagli aggiuntivi (facoltativi)* e l’**Assistente AI** (`Cmd/Ctrl+J`) in anteprima senza salvare.
2. **Cap. 2 · Arrivo candidati e Triage (4 min · Sito pubblico + Anna Conti).** Candidatura multi-posizione dal sito pubblico [/recruiting](/recruiting) (PDF di prova di Sofia), inserimento manuale di un CV Word ricevuto via email (Irene Moretti), e triage su **Sofia Riva** con lettura CV, **Genera sintesi AI del CV** e ammissione in selezione.
3. **Cap. 3 · Colloqui, esercizio e team (5 min · Cambio ruoli: Marco → Anna → Luca → Anna).** **Marco Rossi** conduce la prova tecnica già pianificata di **Marta Neri** (domande generate dal CV, avvio sessione, **Apri esercizio**, conclusione e riscontro); **Anna Conti** vede **Diego Costa** bloccato in *In attesa di riscontri* («Tocca a Luca Ferri»); **Luca Ferri** invia il proprio riscontro indipendente sbloccando la vista del parere di Marco; **Anna Conti** fa avanzare **Alice Serra** all’incontro con il cliente.
4. **Cap. 4 · Controllo e decisione finale (3 min · Solo Responsabile: Anna Conti).** Panoramica su **Le mie azioni** e sulla board di **Backend Engineer** (badge *Tocca a te*), poi registrazione dell’assunzione di **Elisa Fontana** con lettura delle *Informazioni pratiche* raccolte da Giulia e doppia conferma esplicita. Dopo la chiusura la candidatura mostra il promemoria *Candidato da avvisare*.
5. **Cap. 5 · Esercizio e valutazione con AI (5 min · Marco → Anna).** Ha posizione, candidata ed esercizio propri: **Full-stack Developer · Area clienti (Demo HR)** e **Nora Galli**. **Marco Rossi** inizia la sessione e apre l’esercizio; la guida mostra la pagina della candidata e consegna le risposte preparate (scelta multipla e domanda aperta buone, codice con due errori, scenario superficiale). Marco usa **Valuta tutte con AI**, legge i commenti, corregge un punteggio, termina la sessione e invia il riscontro. **Anna Conti** apre il *Dettaglio dell’esercizio*, confronta punti e proposta dell’AI e sceglie **Avanti**. L’AI è quella vera: i punti possono variare di poco da una prova all’altra. **Ripristina solo questo capitolo** riporta Nora alla partenza senza toccare gli altri capitoli; **Ripristina** azzera anche questo.

## 3. Preparazione dei dati

Lo script dedicato richiede POC_MODE=true, gli utenti di esempio attivi, il ramo Neon atteso e, facoltativamente, un PDF sintetico con testo selezionabile (in alternativa usa quello incluso in `public/demo/DevRecruit-CV-Sofia-Riva-demo.pdf`). Verifica il database configurato prima di usarlo. Non ripristina le candidature già modificate: per azzerare una prova già eseguita usa **Ripristina demo** nella finestra `/demo`. Se la posizione principale esiste, lo script termina senza scrivere.

```sh
pnpm exec tsx prisma/seed-hr-demo.ts <id-ramo-neon> <percorso-pdf-sintetico>
```

## 4. Limiti della prova

- Gli intervistatori interni registrano le osservazioni del cliente. Prima di aprire accessi esterni, verificare permessi per incarico, file e operazioni amministrative e disattivare il selettore POC.
- Le modifiche operative alla posizione sono condivise. Concordare con HR chi può sostituire il responsabile e come gestire un intervistatore indisponibile.
- Il form pubblico conserva il CV già presente a parità di email. Il nuovo file resta una proposta: il responsabile verifica che sia della stessa persona e sceglie se usarlo o scartarlo. Se il caricamento fallisce controllare il CV in triage e recuperarlo con il candidato.
- L’AI in pagina e l’assistente possono inviare contenuti a servizi esterni. I modelli e le alternative sono configurati in lib/services/ai/models.ts. Prima dei dati reali verificare accesso privato agli allegati, informativa, conservazione, trattamento dei fornitori e tracciabilità delle correzioni.

## 5. Possibili evoluzioni da valutare con HR

- **Posti disponibili per posizione (headcount)**: oggi una posizione non impone un limite al numero di assunzioni/ingaggi registrabili. Su richiesta HR si può introdurre un campo facoltativo *Posti disponibili* (vuoto = ricerca aperta) con contatore visibile (es. `1/2 assunti`), avviso non bloccante nella conferma della decisione se l’obiettivo è già raggiunto e proposta esplicita di chiusura della posizione al completamento dei posti (evitando blocchi rigidi per budget estesi o rinunce post-offerta).
- **Percorsi guidati per singolo ruolo**: a valle del POC, al posto della guida dimostrativa multi-ruolo, prevedere brevi percorsi di onboarding distinti per Responsabile e Intervistatore.
- **Segnalazioni dall’assistente**: chi usa l’app apre problemi e richieste di nuove funzioni dall’assistente, come issue sul GitHub aziendale. Proposta descritta in [specifica-segnalazioni.md](specifica-segnalazioni.md).
