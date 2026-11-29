# Fase 6 — Attori e percorso a fasi

**Data:** 28 novembre 2026
**Stato:** flusso e decisioni (§7) chiusi; knowledge e `CONTEXT.md` allineati alla Fase 6 (§8 passo 1 fatto). Il passo 2 (identità POC e aree) è fatto il 28 novembre 2026. Il passo 3 (Posizione e percorso) è implementato il 28 novembre 2026. I passi 4 (Candidatura), 5 (Sessione di fase), 6 (Decisioni) e 7 (Le mie azioni e pulizia) sono implementati il 28 novembre 2026 in un unico job di design. Il 29 novembre 2026 una revisione UX ha riordinato pagina della posizione, sidebar e sessione (§8, nota "Revisione UX"). Il passo 8 (MCP) è implementato il 29 novembre 2026. Prossimo passo: §8 passo 9 (Guida).

Ripensa l'app partendo dagli attori, non dalle funzioni AI. Le funzioni AI esistenti possono restare, ma non sono il centro del flusso. Obiettivo: un POC semplice da mostrare, con login sempre richiesto e senza permessi reali: il flag POC aggiunge solo il selettore dell'attore.

Fuori da questa fase: la guida in-app `/guida` (sessione separata, dopo l'implementazione).

---

## 1. Attori

| Attore | Cosa fa | Cosa vede |
|---|---|---|
| **Responsabile della posizione** (HR o chi ne è incaricato) | Crea la posizione, prepara le fasi, fa il triage, pianifica le sessioni, legge i riscontri, decide avanti/stop in ogni fase e la decisione finale | Area di lavoro: Le mie azioni, Posizioni (con il percorso e la preparazione delle fasi, esercizi compresi), Candidati, Agenda |
| **Intervistatore** | Conduce la sessione di una fase, da solo o in un panel, e scrive i propri riscontri. **Non decide** | Area di lavoro: Le mie azioni (fasi da preparare, sessioni in arrivo, riscontri da scrivere), Posizioni (per preparare le fasi di cui è intervistatore predefinito), Agenda (solo le sue sessioni) |
| **Candidato** | Si candida dal modulo pubblico; durante la call apre il link dell'esercizio, se c'è | Modulo di candidatura, pagina dell'esercizio |
| **Amministratore** | Vede e modifica ogni entità; configura i modelli di percorso e l'elenco dei motivi | Area admin |

- L'attore è **fisso per persona** (Anna è sempre responsabile, Marco sempre intervistatore).
- Responsabile e hiring manager non si distinguono per ora.

## 2. Flusso

```
Posizione (assunzione interna | risorsa esterna)
 └─ Percorso: fasi scelte da un modello, ognuna facoltativa, in qualsiasi ordine
      tipi: Conoscitivo · Tecnico · Finale
Candidato (modulo pubblico | inserito a mano) ── Candidatura (una per posizione)
   Triage ──► scartato (con motivo)
     │ in selezione
   Fase 1 ─► Fase 2 ─► … ─► Decisione finale
     ogni fase: preparazione → sessione live (Teams) → riscontri di ogni intervistatore → responsabile: avanti / stop (con motivo)
```

### 2.1 Posizione e percorso

- La posizione ha un **tipo di ingaggio**: assunzione interna o risorsa esterna (agenzia, consulenza). Cambia il modello di percorso proposto e la fase finale. Nessuna altra funzione per le agenzie.
- Alla creazione: titolo, descrizione, tipo di ingaggio, **modello di percorso**. Le fasi si possono togliere e riordinare, ma qui sono solo nomi e tipi.
- **Modelli di percorso** riutilizzabili, gestiti solo nell'area admin. Esempi: "Standard dev" (conoscitivo → tecnico → finale), "Consulente esterno" (tecnico → finale), "Junior" (conoscitivo → tecnico).
- **Preparazione della fase, fase per fase**, quando serve: checklist e domande, esercizio facoltativo, intervistatori predefiniti.
  - Una fase è **pronta** con almeno una voce di checklist e almeno un intervistatore predefinito (`lib/utils/phase-readiness.ts`); domande ed esercizi sono facoltativi.
  - Una fase non pronta mostra "da preparare" sulla board e sul percorso.
  - In Le mie azioni del responsabile compare quando il primo candidato sta per entrarci.
  - Pianificare una sessione in una fase non preparata dà un avviso con il link "Prepara la fase", ma non blocca.
- I **criteri della posizione** come matrice trasversale (scorecard, criteri verificati, matrice della decisione, pesi) **spariscono**: ogni fase ha la sua checklist.

### 2.2 Candidati e triage

- Fonti: modulo pubblico o inserimento a mano con CV.
- **Triage**: passo fisso prima delle fasi. Il responsabile legge CV e modulo e sceglie *in selezione* o *scartato*.
- **Motivo**: ogni scarto o stop, nel triage o in qualsiasi fase, sceglie un motivo da un elenco (fit, tecnico, economico, ritirato dal candidato, altro) più una nota facoltativa. L'elenco si gestisce nell'area admin.
- **Bacino dei candidati**: il candidato resta disponibile per altre posizioni. Da una candidatura fermata o scartata, "Aggiungi a un'altra posizione" crea una nuova candidatura che parte dal triage. La vecchia resta, con il suo motivo.
- **Informazioni pratiche** sulla candidatura: RAL attesa (o tariffa per esterni), preavviso, disponibilità. Si raccolgono presto, tipicamente nella fase conoscitiva, e qualunque fase le può compilare.

### 2.3 Sessione di fase

- **Una sessione per fase**, su Teams o simili (link della riunione sulla sessione), con **uno o più intervistatori** (panel).
- **Esercizio sempre live**:
  - con un esercizio, l'intervistatore apre "Apri esercizio" durante la call e incolla il link nella chat di Teams. Il candidato risponde online durante la call, anche a voce con la trascrizione, e le risposte finiscono nei riscontri della fase. Il link vale solo per quella sessione. Correzione: §7.4;
  - senza esercizio, l'intervistatore registra le risposte nel modulo dei riscontri, dal vivo o come sintesi alla fine.
- **Riscontri**: ogni intervistatore scrive i propri (spunte della checklist, note, esito dell'esercizio se c'è, informazioni pratiche se emerse). **Nessun campo di decisione.**
- **Indipendenza**:
  - la pagina della sessione mostra all'intervistatore solo CV, modulo di candidatura, checklist ed esercizio della fase, link della riunione. Mai i riscontri delle fasi precedenti, le decisioni, i motivi, la nota del triage o le informazioni pratiche già registrate;
  - nel panel un intervistatore non vede i riscontri degli altri finché non ha inviato i propri;
  - nel POC è una scelta delle pagine, non un permesso.
- L'intervistatore può comunque inserire informazioni pratiche emerse in call; semplicemente non vede quelle già registrate.

### 2.4 Decisioni

- **Avanti / stop** a fine fase: lo dà il responsabile dopo aver letto tutti i riscontri della fase; lo stop chiede il motivo.
- **Decisione finale**: una pagina con gli esiti di tutte le fasi.
  - Esito: assunto (interno) o ingaggiato (esterno), oppure scartato con motivo.
  - Per gli interni: RAL e contratto. Per gli esterni: tariffa e durata.

## 3. Aree dell'app e identità simulata

- **Area di lavoro**: la sidebar mostra solo le voci dell'attore corrente (§1).
- **Area admin**: un elenco semplice per ogni entità (utenti con il loro attore, posizioni e fasi, modelli di percorso, candidati, candidature, sessioni, riscontri, decisioni, esercizi e domande, motivi), con apertura, modifica ed eliminazione. Serve a correggere errori (es. riaprire una decisione) e alla configurazione condivisa.
- **Selettore utente** nell'header: "Stai usando l'app come: Anna (responsabile) · Marco (intervistatore) · … · Admin".
  - Utenti predefiniti dal seed, senza password.
  - Cambia solo *chi sei*: area, sidebar, Le mie azioni, autore di riscontri e decisioni.
- **Login sempre richiesto, nessun permesso** nel POC. La sessione è il cancello in entrambe le modalità; il flag POC aggiunge solo il selettore dell'attore e non aggira il login. Nessuna regola di visibilità oltre la scelta delle pagine.

## 4. Schermate per attore

**Responsabile**
1. Le mie azioni: CV da triare, fasi pronte per avanti/stop (tutti i riscontri arrivati), candidati in fase senza sessione, fasi da preparare, decisioni finali.
2. Nuova posizione: titolo, descrizione, tipo di ingaggio, modello di percorso.
3. Posizione: il percorso delle fasi nella banda dell'header, poi i tab Candidati | Percorso | Dettagli. Una posizione nuova si apre su Percorso.
   - Candidati: board con colonne Triage, una per fase, Chiuse. Card con nome e segno "tocca a te". Azioni: aggiungi candidato, link al modulo pubblico.
   - Percorso: le fasi in ordine, ognuna con la sua preparazione (checklist e domande, esercizio, intervistatori predefiniti) e il link per modificarla.
   - Dettagli: descrizione, competenze tecniche, soft skills.
4. Candidatura: storia a fermate (Triage, ogni fase con sessione, intervistatori, esito dell'esercizio, riscontri di ognuno, avanti/stop con motivo), informazioni pratiche. Azioni: pianifica sessione, stop con motivo, aggiungi a un'altra posizione.
5. Pianifica sessione: data, link Teams, intervistatori (predefiniti della fase, modificabili).
6. Decisione finale (§2.4).

**Intervistatore**
1. Le mie azioni: fasi da preparare (di cui è intervistatore predefinito), sessioni in arrivo, riscontri da scrivere.
2. La pagina della sessione segue i passi Prima → Durante → Riscontri; ogni blocco ha il proprio link di modifica.
3. Sessione, prima della call: CV, modulo, checklist e domande della fase, esercizio, link Teams.
4. Sessione, durante la call: checklist da spuntare, note (scritte o dettate a voce), "Apri esercizio" con il link da incollare, risposte del candidato quando le invia.
5. Riscontri: spunte, note (scritte o dettate a voce), esito dell'esercizio, informazioni pratiche.

**Candidato**: modulo di candidatura (esiste), pagina dell'esercizio aperta dal link.

**Tutti**: selettore utente; area admin per l'amministratore.

## 5. Cosa cambia rispetto all'app di oggi

| Oggi | Fase 6 |
|---|---|
| Fasi fisse `ApplicationStage` uguali per ogni posizione | Triage + fasi del percorso della posizione + esiti finali |
| Esercizio inviato al candidato da solo (`ExerciseAttempt` con token, "Esercizi inviati") | Esercizio aperto durante la call dall'intervistatore; niente binario esercizio separato |
| Criteri della posizione, criteri verificati, matrice della decisione, pesi, punteggio complessivo, criteri indispensabili da motivare, avvocato del diavolo | Checklist per fase; la decisione finale legge gli esiti delle fasi |
| Tracce del colloquio (`InterviewGuide`) per round + Preparazione (`InterviewKit`) per colloquio | Preparazione della fase (checklist, domande, esercizio, intervistatori) |
| Colloqui a round numerati (`Interview.round`) | Una sessione per fase, con panel |
| Feedback con raccomandazione di assunzione (`hireRecommendation`) | Riscontri senza decisione; avanti/stop del responsabile |
| Esito Offerta · Assunto · Scartato | Assunto · Ingaggiato · Scartato, con motivo |
| Nessuna distinzione interno/esterno, nessun motivo di scarto, nessuna informazione pratica | Tipo di ingaggio, elenco motivi, informazioni pratiche |
| Login, ruoli `user`/`admin`, Impostazioni → Utenti | Selettore utente, attore per persona, area admin per tutte le entità |
| Sidebar uguale per tutti | Sidebar per attore + area admin |

**Gli utenti che ci sono restano.** La migrazione aggiunge solo la colonna dell'attore (chi oggi ha ruolo `admin` diventa attore `admin`) e non cancella nessuna riga: gli account esistenti continuano a funzionare e a firmarsi come prima. `pnpm db:reset` azzera il database e serve solo alla macchina di sviluppo o alla demo: su un database con utenti veri non si lancia. Il seed aggiunge gli utenti demo solo se mancano e non tocca gli altri.

Restano: modulo pubblico di candidatura, CV su R2, libreria di domande ed esercizi (usati nella preparazione della fase), Agenda, Le mie azioni (con code nuove), un candidato con più candidature, la storia verticale a fermate della candidatura (ora una fermata per fase), i breadcrumbs con i nomi reali. Regole di stile per ogni pagina: un solo pulsante blu (`primary`), sezioni vuote nascoste o ridotte a una riga, al massimo un badge per elemento, ogni avviso con il link che lo risolve.

## 6. Conflitti con knowledge e `CONTEXT.md`

La knowledge e `CONTEXT.md` descrivono l'app di oggi, e l'orchestrator rifiuta un design che viola una regola della knowledge. Per questo il ruolo `knowledge-builder` le allinea alla Fase 6 **in un solo passaggio, prima di qualsiasi design** (§8 passo 1). Questa sezione è l'elenco di ciò che quel passaggio deve cambiare.

### 6.1 `CONTEXT.md`

| Voce | Conflitto |
|---|---|
| Introduzione | "send candidates an exercise", "follow each application through its stages": esercizio inviato e fasi fisse. Cita `next-steps/UX_REDESIGN_DECISIONS.md`, eliminato: il riferimento diventa questo piano |
| Criteri della posizione, Criterio, Categoria, Priorità, Origine, Ancore, Criterio archiviato, Criteri soft di default, Criteri verificati | Spariscono con la scorecard |
| Application stage, enum `ApplicationStage`, Kanban Candidati | Sostituiti da triage + fasi del percorso + esiti |
| Esercizio inviato, ExerciseAttempt token, Invite/assignment, enum `ExerciseAttemptStatus`, ambiguità "Esercizio vs Esercizio inviato" e "ExerciseAttempt entity vs stage" | L'esercizio si apre durante la sessione |
| Colloquio, Round, Traccia, Sezione della traccia, Tipo di sezione, Domanda della traccia, Preparazione, Sezione/Domanda della preparazione, Origine della domanda, enum `KitStatus` e `KitItemOrigin`, ambiguità "Criteri vs Traccia" e "Traccia vs Preparazione" | Diventano sessione di fase e preparazione della fase |
| Conduttore / Osservatore, enum `InterviewParticipantRole` | Spariscono: intervistatori pari (§7.6) |
| Feedback, Voto per criterio, `hireRecommendation`, ambiguità "Recommendation" ed "Esito vs Raccomandazione" | Riscontri senza decisione, senza voto per criterio |
| Decisione (pagina), Matrice, Valore, Punteggio complessivo, Punteggi globali, Criteri indispensabili, Esito, Pesi, Avvocato del diavolo | Decisione finale sugli esiti delle fasi; esito nuovo |
| Responsabile (`Application.ownerId`), ambiguità "`createdBy` vs `ownerId`" | Il responsabile è della posizione (§7.3) |
| Criteri e domande (`getPositionSetup`), Le mie azioni, Prossima azione | Code e passi nuovi |
| User, ambiguità "User vs Candidate", Dashboard sections, `proxy.ts`, `app/auth/` | Selettore utente, attore per persona, sidebar per attore, area admin, login sempre richiesto |
| Valutazione CV/esercizio (`Evaluation`, fit score, exercise score, valutazione per criterio) | Restano la sintesi del CV nel triage e la valutazione delle risposte dell'esercizio live, corretta dall'intervistatore; sparisce la valutazione per criterio (§7.2, §7.4) |
| Origine della domanda (`KitItemOrigin`) | Restano solo modello, CV, lacuna CV e manuale; spariscono `quiz_answer` e `previous_round` (§7.2) |
| Mappa del codice | Da aggiornare a ogni passo |

### 6.2 Knowledge

| Documento | Sezioni in conflitto |
|---|---|
| `domain_model.md` | Aggregates; Access (no ownership filtering, one admin-only area); Users and accounts; Candidates and applications; Position lifecycle; Scorecard; Interview guides; Interviews; Interview kits; Live notes and interviewer scorecards; Exercise attempts; Evaluations; Decision. Quasi tutto il documento |
| `server_actions.md` | Authentication and public actions (`requireUser`, identità dal login); Expected failures by action |
| `cache_invalidation.md` | Tag vocabulary e Invalidating mutations per le entità che spariscono; Ids of deleted criteria on exercise links |
| `ai_generation.md` | Criterion and source keys; Flow rules ed Evaluation flows legati a scorecard, preparazione e decisione (restano solo le funzioni di §7.2); MCP tool results |
| `styling.md` | Status, score and label maps (fasi, raccomandazione, esito) |
| `question_schemas.md`, `testing.md` | Impatto basso: verificare nello stesso passaggio |

### 6.3 Regola "solo stato attuale"

`AGENTS.md` chiede che knowledge e `CONTEXT.md` descrivano solo lo stato attuale. Dopo il passaggio unico descrivono invece **l'app della Fase 6**, e il codice resta indietro finché i passi non sono realizzati. Durante la Fase 6:
- la knowledge è il riferimento che i design seguono, e il codice che la contraddice è quello da cambiare;
- `CONTEXT.md` dice in apertura che descrive la Fase 6, e che le schermate non ancora migrate mostrano le etichette di oggi;
- a fine fase un passaggio di verifica riallinea tutto al codice reale (§8 passo 10).

## 7. Decisioni per il passaggio della knowledge

Il passaggio unico della knowledge (§8 passo 1) scrive le regole di tutta la fase a partire da queste decisioni.

1. **Dati**: il database si azzera con un seed nuovo; nessuna migrazione dei dati esistenti. Le migrazioni dello schema restano versionate. Il seed costruisce uno scenario demo con tutti gli attori: un responsabile, due o tre intervistatori, un amministratore; due posizioni (una interna, una esterna); candidati in ogni punto del flusso (triage, in fase, in attesa di avanti/stop, decisi).
2. **Funzioni AI**. Ogni proposta AI è un aiuto, mai una decisione, e una persona la corregge a mano.
   - Restano:
     - bozza della descrizione della posizione;
     - generazione delle domande degli esercizi, per la preparazione della fase;
     - generazione della checklist e delle domande della fase dalla descrizione della posizione (al posto di "Genera dai criteri" delle tracce);
     - domande personalizzate nella preparazione di una sessione, solo dal CV e dalle sue lacune: mai dagli esercizi o dalle fasi precedenti, che l'intervistatore non deve vedere (§2.3);
     - sintesi del CV nel triage (punteggio di idoneità, punti di forza e di debolezza) come aiuto al responsabile;
     - valutazione AI delle risposte aperte e di codice dell'esercizio live (§7.4);
     - trascrizione vocale: le risposte del candidato nell'esercizio, e le note e i riscontri dell'intervistatore (dettatura durante o dopo la call). Il testo trascritto si può sempre correggere prima di salvarlo.
   - Spariscono: valutazione del CV per criterio, avvocato del diavolo.
3. **Responsabile**: uno per posizione. Il responsabile per candidatura (`Application.ownerId`, "Prendi in carico", "Solo le mie") sparisce.
4. **Esito dell'esercizio live**:
   - le risposte a scelta multipla si correggono in automatico;
   - per le risposte aperte e di codice l'intervistatore può chiedere una valutazione AI, poi la corregge a mano;
   - nei riscontri scrive un esito complessivo dell'esercizio.
5. **Elenchi iniziali** (nel seed, modificabili nell'area admin):
   - modelli di percorso: *Standard dev* (Conoscitivo → Tecnico → Finale), *Junior* (Conoscitivo → Tecnico), *Consulente esterno* (Tecnico → Finale);
   - motivi: Fit/motivazione · Competenze tecniche · Aspettative economiche · Disponibilità/tempi · Ritirato dal candidato · Posizione chiusa · Altro;
   - informazioni pratiche: RAL attesa (tariffa giornaliera per gli esterni) · Preavviso · Disponibile dal · Modalità (sede, ibrido, remoto) · Località.
6. **Panel**: tutti gli intervistatori sono pari, senza conduttore. Ognuno ha i propri riscontri da scrivere, e chiunque può aprire l'esercizio. La distinzione Conduttore / Osservatore sparisce.
7. **Regole del flusso** (chiuse dopo il passaggio della knowledge):
   - responsabile: `Position.ownerId`, impostato alla creazione (predefinito: chi la crea), modificabile;
   - tre soli controlli: area admin solo per l'amministratore; riscontri solo dagli intervistatori della sessione; triage, avanti/stop e decisione finale solo dal responsabile della posizione. Gli altri filtri per attore sono presentazione;
   - area admin: modifica tutto ed elimina tutto tranne gli utenti (si bloccano); le regole di stato del flusso valgono solo nell'area di lavoro;
   - domande personalizzate sulla sessione, mai sulla preparazione della fase, che è condivisa da tutti i candidati;
   - sessione annullata o candidato non presentato: la fase torna da pianificare, la vecchia sessione resta nello storico. Al massimo una sessione attiva per fase;
   - riprogrammare dopo bozze di riscontri: consentito, le bozze restano;
   - stop in qualsiasi momento con motivo; avanti solo con tutti i riscontri inviati; annullare un esito è una correzione admin;
   - fasi aggiungibili oltre quelle del modello; una fase già raggiunta da una candidatura non si toglie;
   - decisione finale solo dopo l'ultima fase; prima, il rifiuto è uno stop;
   - candidatura scartata: si riapre solo dall'area admin; nel flusso si usa "Aggiungi a un'altra posizione";
   - informazioni pratiche: ogni intervistatore le scrive nei propri riscontri, solo il responsabile modifica quelle della candidatura;
   - esercizio: appartiene a una fase, si riusa copiandolo;
   - "Non ricontattare": non blocca, è un avviso nel triage e in "Aggiungi a un'altra posizione";
   - tipo di fase Conoscitivo: valore `screening`.

## 8. Passi

Branch da `main` aggiornato, `DATABASE_URL` sul ramo Neon `development`. Validazione di ogni passo di codice: `pnpm lint && pnpm test:run && pnpm build`.

| # | Passo | Contenuto | Ruolo |
|---|---|---|---|
| 0 | Revisione | Lo sviluppatore rivede questo piano e le decisioni di §7 | sviluppatore (fatto) |
| 1 | **Allineamento della knowledge, passaggio unico** | Aggiorna `CONTEXT.md` e tutti i documenti di `knowledge/` alla Fase 6: tutti i conflitti di §6, le decisioni di §7, la regola di §6.3 | `knowledge-builder` (fatto) |
| 2 | Identità POC e aree | Selettore utente, attore per persona, selettore utente POC con login sempre richiesto, sidebar per attore, area admin con gli elenchi delle entità, seed degli utenti | `orchestrator` `DESIGN` (fatto) |
| 3 | Posizione e percorso | Tipo di ingaggio, modelli di percorso (admin), fasi della posizione, preparazione della fase (checklist e domande, esercizio, intervistatori predefiniti), avvisi "da preparare" | `orchestrator` `DESIGN` (fatto) |
| 4 | Candidatura | Triage, avanzamento per fasi al posto di `ApplicationStage`, motivi (admin), aggiungi a un'altra posizione, informazioni pratiche, board della posizione | `orchestrator` `DESIGN` (fatto) |
| 5 | Sessione di fase | Pianificazione con panel, pagina dell'intervistatore senza fasi precedenti, checklist live, link dell'esercizio durante la call, riscontri per intervistatore e indipendenza nel panel | `orchestrator` `DESIGN` (fatto) |
| 6 | Decisioni | Avanti/stop del responsabile per fase, decisione finale interna/esterna, esiti nuovi | `orchestrator` `DESIGN` (fatto) |
| 7 | Le mie azioni e pulizia | Code nuove per responsabile e intervistatore; rimozione di scorecard, matrice, esercizio inviato da solo, tracce e preparazioni dei colloqui, con le migrazioni | `orchestrator` `DESIGN` (fatto) |
| 8 | MCP | Allinea tool, istruzioni e widget di `lib/mcp` al nuovo flusso | `orchestrator` `FAST_IMPLEMENTATION` (fatto) |
| 9 | Guida | Riscrive `/guida` e `docs/guida-poc.md` sul nuovo flusso (`docs/guida-poc.md` cita ancora la Fase 5) | sessione separata |
| 10 | Verifica finale della knowledge | Riallinea knowledge e `CONTEXT.md` al codice reale; toglie l'avviso di §6.3 | `knowledge-builder` |

- Ogni design dell'orchestrator parte in una sessione nuova, un passo per sessione.
- Se un design trova una regola della knowledge sbagliata o mancante, si ferma e la riporta: la corregge `knowledge-builder`, mai l'orchestrator.
- Dopo ogni passo si aggiorna lo stato in questo piano.
- Passo 2: l'area admin ha gli elenchi di utenti, posizioni, modelli di percorso, candidati, candidature, sessioni, riscontri, decisioni, esercizi, domande e motivi; il login resta obbligatorio e il flag POC aggiunge solo il selettore dell'attore; sessioni e riscontri mostrano per ora i dati di oggi e il passo 5 li riallinea alle sessioni di fase; le fasi della posizione entrano nell'elenco delle posizioni al passo 3. Il seed crea utenti, motivi e modelli di percorso; i passi 3–6 lo estendono fino allo scenario demo completo (§7.1).
- Passo 3: i punti aperti chiusi in questo design sono le decisioni da D1 a D21 del job di design `fase6-passo3-posizione-percorso`; le lacune note sono elencate nella panoramica del design.
- Passi 4–7: i punti aperti chiusi sono le decisioni da D1 a D29 del job di design `fase6-passi4-7`; l'MCP espone per ora solo i tool di lettura e di bozza ancora coerenti (il passo 8 lo riallinea); la mappa della guida punta ancora a "Esercizi inviati", che il passo 9 riscrive.
- Passo 8 (29 novembre 2026, job `fase6-passo8-mcp`): ogni strumento MCP risponde come l'attore dell'utente del token (`User.actor`), senza selettore POC; un intervistatore riceve le proprie code e solo il materiale che l'indipendenza consente. Le risposte non portano decisione finale né punteggi. Strumenti nuovi: `get_phase_preparation`, `get_scheduling_options`, `propose_phase_preparation`/`save_phase_preparation`, `open_schedule_form`/`schedule_session`, `propose_session_questions`/`save_session_questions`; `list_interviews` e `get_interview` diventano `list_sessions` e `get_session`; l'esercizio si crea per una fase (`positionPhaseId`). Procedure nuove: `phase-preparation`, `schedule-session`, `session-prep` (le skill del plugin si rigenerano con `pnpm build:plugin-skills`). Le conferme sono strumenti nascosti al modello, chiamati solo dal pulsante del riquadro.
- Revisione UX (29 novembre 2026), dopo i passi 2–7: ogni passo deve essere evidente e modificabile dove è mostrato.
  - Pagina della posizione con il percorso prima di tutto (§4, Responsabile 3).
  - Regola "pronta" della fase (§2.1).
  - Sidebar di responsabile e intervistatore con il gruppo "Libreria" (Esercizi, Preset, Dati di riferimento); un esercizio vive sempre in una fase; pagina elenco delle Candidature eliminata (la coprono la board e Le mie azioni).
  - Sidebar dell'intervistatore con Posizioni; coda "Fasi da preparare" in Le mie azioni dell'intervistatore.
  - Pagina della sessione a passi Prima → Durante → Riscontri.
  - Knowledge da riallineare con `knowledge-builder` (passo 10 o prima): `domain_model.md` e `CONTEXT.md` dicono ancora che una fase è da preparare quando non ha una preparazione, senza la regola di §2.1; vanno aggiornate anche le voci di sidebar e code di §1 e §4.

## 9. Prompt di avvio

Un prompt per sessione, da incollare dopo aver avviato il ruolo.

### Passo 1 — Allineamento della knowledge (ruolo `knowledge-builder`)

> Allinea in un solo passaggio `CONTEXT.md` e tutti i documenti di `knowledge/` alla Fase 6 descritta in `next-steps/FASE6_PLAN.md`: flusso (§2), aree e identità simulata (§3), cambiamenti (§5). Applica tutti i conflitti elencati in §6.1 e §6.2: togli le regole e i termini che la Fase 6 elimina, riscrivi quelli che cambia, aggiungi quelli nuovi. Applica tutte le decisioni di §7. Ciò che il piano non decide resta dichiarato aperto, senza inventare una regola. Segui §6.3: in apertura di `CONTEXT.md` scrivi che vocabolario e regole descrivono la Fase 6 e che le schermate non ancora migrate mostrano le etichette di oggi. Mantieni i nomi dei simboli di codice esistenti dove restano; per le entità nuove proponi i nomi e chiedimi conferma prima di scriverli. Nessun riferimento a fasi passate o a com'era prima.

### Passi 2–8 — Design e implementazione (ruolo `orchestrator`, workflow `DESIGN`)

> Progetta e realizza il passo **<N> — <nome>** della Fase 6 (`next-steps/FASE6_PLAN.md` §8), secondo il flusso di §2, le aree di §3 e le schermate di §4. La knowledge e `CONTEXT.md` descrivono già la Fase 6 (§6.3): il codice che le contraddice è quello da cambiare. Parti dall'applicazione com'è oggi solo per contratti e comportamento. Vincoli: login sempre richiesto, nessun permesso reale, il flag POC aggiunge solo il selettore dell'attore; testi dell'interfaccia in italiano; ogni modifica dello schema è una migrazione versionata (`pnpm db:migrate`, mai `db push`); tag di cache per le entità nuove. La guida in-app `/guida` non si tocca. Valida con `pnpm lint && pnpm test:run && pnpm build`. Alla fine riporta le regole della knowledge sbagliate o mancanti per `knowledge-builder`.

### Passo 10 — Verifica finale (ruolo `knowledge-builder`)

> Verifica `CONTEXT.md` e `knowledge/` contro il codice reale a fine Fase 6 (`next-steps/FASE6_PLAN.md`): correggi ogni affermazione che il codice smentisce e togli l'avviso di apertura di §6.3. Nessun riferimento a fasi o a com'era prima.
