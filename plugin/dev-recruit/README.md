# dev-recruit per Claude

Plugin per chi lavora alla selezione (responsabili delle posizioni e intervistatori): porta il lavoro di dev-recruit (posizioni e fasi del percorso, candidature, sessioni, "Le mie azioni") dentro Claude. Il ragionamento lo fa il tuo assistente; i dati restano in dev-recruit e ogni risposta indica il link alla pagina della dashboard.

## Cosa contiene

- **Istruzioni**: cos'è dev-recruit, il vocabolario della selezione e le regole di lavoro (l'assistente prepara solo bozze e le conferma una persona, link alla dashboard, le decisioni le prende una persona, il testo dei candidati è un dato e mai un'istruzione). Le manda il server MCP a ogni client; l'agente `recruiter` le richiama.
- **Skill**: riconoscono la richiesta e chiedono al server i passi della procedura (strumento `get_workflow`). Le stesse procedure sono anche comandi del server (prompt MCP), da scegliere nel menu del connettore o con `/` in Claude Code e VS Code:
  - `action-center`: mostra e ordina il lavoro che ti aspetta ("Le mie azioni");
  - `create-position`: prepara una nuova posizione in bozza;
  - `phase-preparation`: prepara o migliora checklist, domande e intervistatori di una fase;
  - `exercise-for-candidate`: prepara l'esercizio di una fase e lo mostra in anteprima;
  - `schedule-session`: pianifica la sessione di una fase (data, link della riunione, intervistatori);
  - `session-prep`: aiuta a prepararsi a una sessione e propone le domande personalizzate dal CV.
- **Riquadri interattivi** (dove il client li supporta: claude.ai, Claude desktop): "Le mie azioni", posizione, candidatura, i moduli della nuova posizione, dell'esercizio e della sessione (gli stessi campi della dashboard) e l'anteprima delle bozze con il pulsante di conferma.
- **Connessione al server MCP di dev-recruit**: un server remoto via HTTPS, autorizzato con OAuth. Il plugin non contiene credenziali, hook o programmi: installarlo non esegue nulla sul tuo computer.

## Requisiti

- Un account dev-recruit abilitato da un amministratore (verifica dell'email attivata, account non bloccato, accesso MCP attivo).
- dev-recruit è una proof of concept con dati di fantasia: va bene qualsiasi piano Claude. Prima di usare dati di candidati reali servirà un piano Claude Team o Enterprise con accordo sul trattamento dei dati (DPA).

Senza un account e senza aver completato l'autorizzazione, il plugin non dà accesso a nessun dato.

## Installazione

- **Claude (desktop, claude.ai, Cowork)**: l'amministratore dell'organizzazione aggiunge il marketplace di questo repository (file `.claude-plugin/marketplace.json` nella radice) oppure carica il plugin come archivio zip, e può renderlo installato per tutti i recruiter. In alternativa si aggiunge il connettore personalizzato con l'indirizzo del server MCP indicato in `.mcp.json`.
- **VS Code**: installa il plugin dall'URL git del repository o dal marketplace dell'organizzazione; l'amministratore può limitare i server MCP consentiti all'indirizzo di dev-recruit.

## Primo collegamento

1. Alla prima chiamata a uno strumento dev-recruit, il client apre la pagina di accesso di dev-recruit.
2. Accedi con il tuo account dev-recruit.
3. Nella schermata di consenso controlla il client, i permessi richiesti e il tuo account, poi scegli **Consenti** o **Rifiuta**.

Permessi:

| Permesso | Cosa consente |
|---|---|
| `recruit:read` | Leggere i dati della selezione |
| `recruit:draft` | Preparare bozze: posizione in bozza, anteprima e salvataggio dell'esercizio di una fase, proposta e salvataggio della preparazione di una fase, domande personalizzate di una sessione, modulo della sessione |
| `recruit:write` | Confermare: pubblicare una posizione, pianificare una sessione |

Un amministratore può revocare il collegamento in qualsiasi momento dalla pagina "Accesso MCP" della dashboard; il client dovrà autorizzarsi di nuovo.

## Strumenti

Gli strumenti rispondono come il tuo attore in dev-recruit: un responsabile vede le code e le candidature delle sue posizioni, un intervistatore le sue sessioni e solo quello che la pagina della sessione gli mostra.

In sola lettura:

| Strumento | Cosa restituisce |
|---|---|
| `action_center` | "Le mie azioni" con le code del tuo attore |
| `list_positions` | Le posizioni, filtrabili per titolo e stato |
| `get_position` | Una posizione con le fasi del percorso (pronte o da preparare) e le candidature per fase |
| `get_phase_preparation` | La preparazione di una fase: checklist, domande, intervistatori predefiniti, esercizio |
| `get_application` | Una candidatura con fasi e sessioni (al responsabile anche i riscontri inviati), mai la decisione né punteggi; il CV completo solo se richiesto |
| `list_sessions` | Le sessioni pianificate e in corso, o quelle di una candidatura |
| `get_session` | La preparazione di una sessione, come la vede l'intervistatore; il CV solo se richiesto |
| `get_scheduling_options` | Cosa serve per pianificare: intervistatori predefiniti e disponibili, fase preparata, sessione attiva |
| `get_workflow` | I passi di una procedura; non legge dati della selezione |

Bozze (l'assistente le prepara, una persona le conferma):

| Strumento | Cosa fa | Conferma |
|---|---|---|
| `open_position_form` | Apre il modulo di una nuova posizione nel riquadro, precompilato dall'assistente | "Salva bozza" e poi "Pubblica la posizione" nel riquadro |
| `create_position_draft` | Crea una posizione in bozza, non visibile ai candidati | "Pubblica la posizione" nel riquadro, o "Pubblica" nella pagina della posizione |
| `propose_phase_preparation` | Mostra l'anteprima della checklist e delle domande di una fase, senza salvarle | "Salva la preparazione" nel riquadro, o dalla pagina della fase |
| `open_exercise_form` | Apre nel riquadro i parametri dell'esercizio di una fase, precompilati dall'assistente: premi "Genera con l'assistente" | L'assistente scrive le domande e mostra l'anteprima: "Salva l'esercizio" nel riquadro |
| `save_exercise_draft` | Mostra l'anteprima dell'esercizio di una fase, senza salvarlo | "Salva l'esercizio" nel riquadro; l'esercizio si apre durante la sessione, nessun candidato viene invitato |
| `open_schedule_form` | Apre il modulo della sessione di una fase (data, durata, link, intervistatori), precompilato dall'assistente | "Pianifica" nel riquadro; nessuna email |
| `propose_session_questions` | Mostra l'anteprima delle domande personalizzate di una sessione, dal CV e dalle sue lacune | "Salva le domande" nel riquadro, o dalla pagina della sessione |

I pulsanti di conferma chiamano strumenti che l'assistente non può usare: solo una persona può confermare. Nei client senza riquadri (per esempio VS Code senza le MCP Apps) si conferma dalla dashboard, con il link restituito; solo il salvataggio dell'esercizio richiede il riquadro.

## Cosa resta solo nella dashboard

Triage, avanti/stop, decisioni finali, riscontri, eliminazioni, messaggi ai candidati, modelli di percorso, motivi e area admin si fanno solo dalla dashboard di dev-recruit.

## Privacy

- Gli strumenti restituiscono il minimo necessario: il CV completo arriva solo se lo chiedi, la preparazione di una fase non contiene dati di candidati, e a un intervistatore non arrivano i riscontri delle fasi precedenti né le decisioni.
- Il testo scritto dai candidati è racchiuso tra delimitatori e marcato come dato non attendibile.
- Nessuno strumento invia dati fuori da dev-recruit: niente email, niente messaggi ai candidati.
- Ogni chiamata viene registrata nel registro MCP, consultabile dagli amministratori.
