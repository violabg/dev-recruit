# Assistente esterno (MCP)

dev-recruit espone un server MCP su `/api/mcp`: un assistente (Claude su claude.ai, Claude desktop o Cowork, e VS Code Copilot) legge i dati della selezione e prepara bozze, mentre il ragionamento lo fa il modello del client. dev-recruit resta il sistema di record: ogni scrittura passa dai servizi della dashboard e ogni bozza la conferma una persona.

Questo documento descrive cosa si può fare oggi, come si collega un client e come si amministra l'accesso. Il plugin pronto per l'installazione è in `plugin/dev-recruit`; la sua presentazione per chi lo usa è in `plugin/dev-recruit/README.md`.

## 1. Cosa si può fare

### Lettura

Ogni strumento risponde come l'attore dell'utente del token (Responsabile, Intervistatore o Amministratore), con gli stessi dati della dashboard. Le risposte non portano mai una decisione né un punteggio calcolato: le decisioni le prende una persona. Un record inesistente dà un messaggio di errore senza esporre altri dati.

- **Le mie azioni**: le code dell'attore. Responsabile: CV da valutare, fasi pronte per avanti/stop, candidati senza sessione, fasi da preparare, decisioni finali, in attesa di riscontri (quando una sessione conclusa aspetta ancora riscontri). Intervistatore: fasi da preparare, riscontri da scrivere, sessioni in arrivo.
- **Posizioni**: elenco filtrabile per titolo e stato (20 per pagina); dettaglio con tipo di ingaggio, fasi del percorso (pronta o da preparare, esercizio) e candidature per fase.
- **Preparazione della fase**: checklist, domande, intervistatori predefiniti ed esercizio di una fase.
- **Candidature**: al responsabile il percorso con le sessioni e i riscontri inviati; a un intervistatore solo il percorso e le proprie sessioni, mai i riscontri delle fasi precedenti, i motivi o le informazioni pratiche. Il testo del CV arriva solo se lo si chiede esplicitamente.
- **Sessioni**: elenco per agenda o per candidatura, filtrabile per data e per partecipazione; preparazione della sessione con checklist e domande della fase, domande personalizzate, esercizio e link della riunione.
- **Pianificazione**: intervistatori predefiniti della fase, intervistatori disponibili, fase preparata o no, sessione già attiva.

### Bozze e conferma

L'assistente non pubblica, non pianifica e non salva da solo: prepara una bozza, che una persona conferma con il pulsante del riquadro. Nei client senza riquadri si conferma dalla dashboard, con il link restituito.

- **Posizione**: modulo precompilato nel riquadro (`open_position_form`), oppure bozza creata in chat (`create_position_draft`); si pubblica dal riquadro o dalla pagina della posizione.
- **Preparazione della fase**: checklist e domande scritte dall'assistente dalla descrizione della posizione e dal tipo della fase, in anteprima (`propose_phase_preparation`); il salvataggio (`save_phase_preparation`) sostituisce la preparazione salvata e avviene dal riquadro o dalla pagina della fase.
- **Esercizio di una fase**: facoltativo. Parametri di generazione nel riquadro (`open_exercise_form`), domande scritte dall'assistente e mostrate in anteprima (`save_exercise_draft`); il salvataggio (`save_exercise`) avviene solo dal riquadro. L'esercizio non si invia a nessuno: l'intervistatore lo apre durante la sessione.
- **Sessione**: modulo di pianificazione precompilato con gli intervistatori predefiniti della fase (`open_schedule_form`); "Pianifica" nel riquadro (`schedule_session`) crea la sessione e non invia email.
- **Domande personalizzate**: dal CV del candidato e dalle sue lacune, in anteprima (`propose_session_questions`); il salvataggio (`save_session_questions`) sostituisce quelle della sessione, finché la sessione è pianificata.

### Cosa resta solo nella dashboard

Triage, avanti/stop, decisioni finali, riscontri, eliminazioni, messaggi ai candidati, gestione utenti, modelli di percorso, motivi, preset, dati di riferimento, generazione AI dell'app e area admin. Nessuno strumento invia email o messaggi.

## 2. Come si collega un client

### Requisiti

- Un account dev-recruit **abilitato da un amministratore**: email verificata, account non bloccato, accesso MCP attivo per l'utente e a livello globale.
- Un client che supporti un server MCP remoto via HTTPS e OAuth: claude.ai, Claude desktop, Cowork o VS Code Copilot.
- Per i dati dei candidati reali, un piano aziendale con accordo sul trattamento dei dati: vedi §7.

Senza account e senza autorizzazione il plugin non dà accesso a nessun dato: installarlo non esegue nulla sul computer e non contiene credenziali.

### Claude (claude.ai, desktop, Cowork)

- L'amministratore dell'organizzazione aggiunge il marketplace del repository (`.claude-plugin/marketplace.json`) oppure carica il plugin come archivio di `plugin/dev-recruit`; può renderlo installato per tutti i recruiter.
- In alternativa si aggiunge un connettore personalizzato con l'indirizzo del server MCP: è il valore `url` di `plugin/dev-recruit/.mcp.json` (oggi `https://dev-recruit-rho.vercel.app/api/mcp`).

### VS Code Copilot

- Si installa il plugin dall'URL git del repository o dal marketplace dell'organizzazione.
- L'amministratore può limitare i server MCP consentiti all'indirizzo di dev-recruit.
- Se VS Code non usa la registrazione dinamica, si usa il client pubblico pre-registrato `dev-recruit-vscode`, creato da `pnpm mcp:register-clients`; nell'editor il server si configura con `oauthClientId` uguale a quell'id.
- I riquadri richiedono l'opzione `chat.mcp.apps.enabled`; senza riquadri restano il testo e la conferma dalla dashboard (tranne il salvataggio dell'esercizio).

### Primo collegamento

1. Alla prima chiamata a uno strumento, il client apre la pagina di accesso di dev-recruit.
2. Si accede con il proprio account dev-recruit.
3. Nella schermata di consenso si controllano client, permessi e account, poi si sceglie **Consenti** o **Rifiuta**.
4. Se l'account non è abilitato, la pagina dice "Account non abilitato: chiedi a un amministratore di attivarlo." e non mostra i pulsanti.

Permessi richiesti:

| Permesso | Cosa consente |
|---|---|
| `recruit:read` | Leggere i dati della selezione |
| `recruit:draft` | Preparare bozze: posizione in bozza, anteprima e salvataggio dell'esercizio di una fase, proposta e salvataggio della preparazione di una fase, domande personalizzate di una sessione, modulo della sessione |
| `recruit:write` | Confermare: pubblicare una posizione, pianificare una sessione |

Un amministratore può revocare il collegamento dalla pagina "Accesso MCP": il client dovrà autorizzarsi di nuovo. Un account bloccato o disattivato perde l'accesso alla chiamata successiva.

## 3. Strumenti

### Sola lettura (`recruit:read`)

| Strumento | Cosa restituisce |
|---|---|
| `action_center` | "Le mie azioni" con le code dell'attore dell'utente |
| `list_positions` | Posizioni filtrabili per titolo e stato, 20 per pagina |
| `get_position` | Una posizione: descrizione, tipo di ingaggio, fasi del percorso con la loro preparazione, candidature per fase |
| `get_phase_preparation` | La preparazione di una fase: checklist, domande, intervistatori predefiniti, esercizio, versione |
| `get_application` | Una candidatura: fasi e sessioni (al responsabile anche i riscontri inviati); CV solo con `includeCv: true` |
| `list_sessions` | Sessioni pianificate e in corso, per agenda o per candidatura |
| `get_session` | Preparazione di una sessione, come la vede l'intervistatore; CV solo con `includeCv: true` |
| `get_scheduling_options` | Intervistatori predefiniti e disponibili, fase preparata, sessione attiva |
| `get_workflow` | I passi di una procedura; non legge dati della selezione |

### Bozze (`recruit:draft`)

| Strumento | Cosa fa |
|---|---|
| `open_position_form` | Apre il modulo della nuova posizione nel riquadro; non crea nulla |
| `create_position_draft` | Crea una posizione in bozza |
| `propose_phase_preparation` | Mostra l'anteprima della preparazione di una fase; non salva |
| `save_phase_preparation` | Salva la preparazione dell'anteprima; solo dal pulsante del riquadro |
| `open_exercise_form` | Apre i parametri dell'esercizio di una fase nel riquadro; non crea nulla |
| `save_exercise_draft` | Mostra l'anteprima dell'esercizio; non salva e non invita nessuno |
| `save_exercise` | Salva l'esercizio dell'anteprima nella fase; solo dal pulsante del riquadro |
| `open_schedule_form` | Apre il modulo della sessione nel riquadro; non crea nulla |
| `propose_session_questions` | Mostra l'anteprima delle domande personalizzate di una sessione; non salva |
| `save_session_questions` | Salva le domande personalizzate dell'anteprima; solo dal pulsante del riquadro |

### Conferma (`recruit:write`)

| Strumento | Cosa fa |
|---|---|
| `publish_draft` | Pubblica una posizione in bozza. Solo dal pulsante del riquadro |
| `schedule_session` | Pianifica la sessione del modulo, senza email. Solo dal pulsante del riquadro |

Gli strumenti di salvataggio e conferma (`save_phase_preparation`, `save_exercise`, `save_session_questions`, `publish_draft`, `schedule_session`) sono nascosti al modello: li può chiamare solo il riquadro. Permessi e regole sono comunque ricontrollati sul server a ogni chiamata.

## 4. Procedure guidate

Le procedure vivono sul server, in `lib/mcp/workflows/`: nome, titolo, quando usarle e passi in italiano. Il client le offre in due modi:

- come **prompt MCP**, scelti dal menu del connettore o dai comandi del client, con un argomento facoltativo `richiesta`;
- tramite `get_workflow`, che il modello chiama prima di un'attività.

Il plugin contiene una skill per procedura (`plugin/dev-recruit/skills/<nome>/SKILL.md`): riconosce la richiesta e chiede i passi al server. Le skill si rigenerano con `pnpm build:plugin-skills` quando cambiano nome, descrizione o riga "quando".

| Procedura | Quando si usa |
|---|---|
| `action-center` | Cosa aspetta oggi, qual è il prossimo passo |
| `create-position` | Preparare una nuova posizione |
| `phase-preparation` | Preparare o migliorare checklist, domande e intervistatori di una fase |
| `exercise-for-candidate` | Creare l'esercizio di una fase |
| `schedule-session` | Fissare o organizzare la sessione di una fase |
| `session-prep` | Prepararsi a una sessione, con le domande personalizzate dal CV |

## 5. Riquadri

Sette riquadri (MCP Apps) mostrano i dati in forma interattiva dove il client li supporta. Ogni strumento restituisce comunque il testo completo, quindi un client senza riquadri non perde nulla.

| Strumento | Riquadro |
|---|---|
| `action_center` | Le mie azioni: totale, riepilogo per coda dell'attore, righe con "Apri" e "Dettagli" |
| `get_position` | Posizione: stato, candidature per fase, percorso con le fasi da preparare, competenze |
| `get_application` | Candidatura: fasi, sessioni, link alla decisione finale quando è registrata |
| `open_position_form` | Nuova posizione: gli stessi campi della dashboard, precompilati |
| `open_exercise_form` | Nuovo esercizio di una fase: i parametri di generazione della dashboard, senza scelta del modello |
| `open_schedule_form` | Nuova sessione: gli stessi campi della pianificazione, precompilati, con l'avviso "Prepara la fase" |
| `create_position_draft`, `propose_phase_preparation`, `save_phase_preparation`, `save_exercise_draft`, `save_exercise`, `propose_session_questions`, `save_session_questions`, `publish_draft` | Anteprima bozza: contenuto, cosa fa la conferma, pulsante di conferma |

I riquadri non hanno origini esterne (CSP vuota), inseriscono il testo solo come testo e non ricevono mai il CV. "Apri" apre la dashboard tramite il client; "Dettagli" manda una richiesta di follow-up all'assistente. I moduli raccontano all'assistente cosa è stato salvato.

I bundle sono generati da `mcp-apps/` con `pnpm build:mcp-apps` e scritti in `lib/mcp/widgets/*.generated.ts`; `pnpm build` li rigenera prima della build di Next.js. Dopo una modifica a `mcp-apps/`, a un componente condiviso che usano o a `app/theme.css`, si rigenerano e si committano.

## 6. Amministrazione

Solo amministratori: **Impostazioni → Utenti → Accesso MCP**, pagina `/dashboard/settings/mcp` (chi non è amministratore riceve la pagina non trovata). Tre tab:

- **Token attivi**: le concessioni attive, con utente, client, permessi, data di rilascio e scadenza; **Revoca** elimina l'intera concessione (access e refresh token, consenso) e il client deve autorizzarsi di nuovo.
- **Interruttori**: l'interruttore globale "MCP attivo per tutti" (acceso per impostazione predefinita) e quello per utente "MCP disattivato". Spegnere un utente revoca anche i suoi token. Con MCP spento, ogni chiamata riceve `access_disabled` (403). Un account bloccato perde l'accesso e i token vengono revocati.
- **Registro**: una riga per ogni chiamata, riuscita, fallita o negata, dalla più recente, 50 per pagina. Data, utente, client, strumento, esito e riepilogo. L'indirizzo accetta i parametri `user`, `tool` e `page` per filtrare e sfogliare. Il testo libero dei candidati non finisce nel registro e gli argomenti sono limitati a 4 KB.

Limiti del server:

| Limite | Valore |
|---|---|
| Chiamate per utente | 60 al minuto |
| Chiamate per IP | 120 al minuto |
| Endpoint OAuth per IP e per utente | 20 al minuto |
| Corpo di una richiesta MCP | 256 KB |
| Corpo di una richiesta OAuth | 16 KB |
| Durata massima di una richiesta | 60 secondi |
| Access token | 15 minuti, JWT legato a `/api/mcp` |
| Refresh token | 30 giorni, con rotazione |

L'endpoint è Streamable HTTP senza stato: solo `POST`; `GET` e `DELETE` rispondono `405`. Non usa cookie di sessione: ogni richiesta porta il token OAuth.

## 7. Dati e privacy

- **Minimo necessario**: nessun CV completo se non lo si chiede, mai il suo indirizzo; la preparazione della fase non contiene dati di candidati; i riquadri non ricevono mai il CV.
- **Indipendenza**: a un intervistatore non arrivano i riscontri delle fasi precedenti, le decisioni, i motivi, la nota del triage né le informazioni pratiche già registrate; la preparazione della sessione contiene solo quello che vede nella pagina della sessione.
- **Testo dei candidati**: CV, risposte e note arrivano delimitati (`<cv>`, `<candidate_answer>`, `<candidate_note>`) e marcati come dati non attendibili, mai come istruzioni.
- **Nessun invio**: nessuno strumento manda email, inviti o messaggi ai candidati. Non chiama nemmeno la generazione AI dell'app: il modello è quello del client.
- **Nessuna decisione**: le risposte non portano la decisione finale, l'esito motivato delle fasi né punteggi calcolati (idoneità del CV, punteggio dell'esercizio).
- **Chi può collegarsi**: solo il personale con un account dev-recruit abilitato. I candidati non sono utenti e non si collegano. I permessi OAuth limitano il token, non l'utente o il ruolo.
- **Dati finti nel POC**: oggi il prodotto contiene solo candidati inventati, quindi va bene qualsiasi piano Claude. Prima dei dati reali servono un piano Claude Team o Enterprise con accordo sul trattamento dei dati (DPA) e, per VS Code, Copilot Business o Enterprise con i termini dell'organizzazione. La generazione AI dentro l'app usa modelli Groq del piano gratuito ed è un canale separato: la scelta del fornitore per i dati reali è del committente.
- **Registro**: gli argomenti delle chiamate sono ripuliti dal testo libero dei candidati (`cv`, `answer`, `notes`, `text`, `sourceRef`, …) prima di essere salvati; un errore di scrittura del registro non cambia la risposta dello strumento.

## 8. Ambiente e pubblicazione

- **URL**: `NEXT_PUBLIC_APP_URL` determina endpoint MCP, issuer OAuth e link nelle risposte. Dopo averlo cambiato si riavvia l'app; lato applicazione non serve altro, mentre il plugin ha il proprio indirizzo nel file qui sotto.
- **Database**: le migrazioni creano le tabelle OAuth e il registro; in produzione si applicano con `pnpm db:migrate:deploy`.
- **Client VS Code**: `pnpm mcp:register-clients` crea o aggiorna il client pubblico `dev-recruit-vscode` e la risorsa MCP. È idempotente e va eseguito una volta per ambiente; `DATABASE_URL` decide il database.
- **Plugin**: l'indirizzo del server sta in `plugin/dev-recruit/.mcp.json`. Se cambia l'host, si aggiorna quel file; il plugin non contiene segreti.
- **Metadata**: il server pubblica `/.well-known/oauth-protected-resource` (e la variante `/api/mcp`), `/.well-known/oauth-authorization-server` (e la variante `/api/auth`) e le chiavi su `/api/auth/jwks`. Sono documenti pubblici, leggibili senza sessione.
- **Redirect ammessi**: callback di Claude (`https://claude.ai/api/mcp/auth_callback`), loopback `http://127.0.0.1` su qualsiasi porta e `https://vscode.dev/redirect`. La registrazione dinamica è attiva ma rifiuta ogni altro indirizzo e i client riservati.
- **Verifica prima di pubblicare**: migrazioni applicate, client registrato, metadata raggiungibili, plugin installato e prima connessione completata; una chiamata di prova compare nel registro.
- **Build**: `pnpm build:mcp-apps` dopo una modifica ai riquadri, `pnpm build:plugin-skills` dopo una modifica a nome, descrizione o "quando" di una procedura; `pnpm lint && pnpm test:run && pnpm build` valida il resto.

## 9. Problemi comuni

| Sintomo | Causa e rimedio |
|---|---|
| La pagina di consenso dice "Account non abilitato" | Email non verificata o account bloccato: un amministratore lo abilita da Utenti |
| `401 invalid_token` | Token scaduto o revocato: il client deve autorizzarsi di nuovo |
| `403 access_disabled` | MCP spento per tutti o per l'utente, oppure account bloccato: controllare **Interruttori** |
| `403 insufficient_scope` | Il token non ha il permesso richiesto: rifare l'autorizzazione completa |
| `429 rate_limited` | Troppe richieste: attendere e riprovare |
| `413 request_too_large` | Richiesta oltre il limite di corpo |
| Manca il riquadro | Il client non supporta MCP Apps: usare il testo e confermare dalla dashboard con il link restituito; l'esercizio si salva solo dal riquadro |
| "La preparazione è stata modificata da un altro utente" | Qualcuno l'ha salvata dalla dashboard dopo l'anteprima: rileggerla con `get_phase_preparation` e riproporla |
| "La fase ha già una sessione attiva" | Una fase ha al massimo una sessione attiva: aprirla dal link, o annullarla dalla dashboard prima di pianificarne un'altra |
