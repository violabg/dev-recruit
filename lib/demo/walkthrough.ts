import { QUEUE_TITLES as queues } from "@/lib/presentation/action-queues";
import { routes } from "@/lib/routes";
import {
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_MAIN_TITLE,
  HR_DEMO_SECONDARY_TITLE,
} from "./scenario-info";
import {
  ALICE_APPLICATION,
  DIEGO_APPLICATION,
  DRAFT_POSITION_PATH,
  DRAFT_TECH_PHASE,
  ELISA_APPLICATION,
  NORA_APPLICATION,
  NORA_SESSION,
  NORA_SESSION_FEEDBACK,
  NORA_SESSION_LIVE,
  SOFIA_APPLICATION,
  target,
  targetToken,
} from "./targets";

export const HR_DEMO_SOFIA_PDF_PUBLIC =
  "/demo/DevRecruit-CV-Sofia-Riva-demo.pdf";
export const HR_DEMO_IRENE_DOCX_PUBLIC =
  "/demo/DevRecruit-CV-Irene-Moretti-demo.docx";

export type HrDemoHealth = {
  state: "clean" | "dirty" | "missing";
  reasons: string[];
  notice?: string;
};

export type DemoPersona = {
  email: string;
  name: string;
  roleLabel: string;
  tone: "owner" | "interviewer";
};

export const DEMO_PERSONAS = {
  anna: {
    email: "anna.conti@example.com",
    name: "Anna Conti",
    roleLabel: "Responsabile",
    tone: "owner",
  },
  marco: {
    email: "marco.rossi@example.com",
    name: "Marco Rossi",
    roleLabel: "Intervistatore",
    tone: "interviewer",
  },
  giulia: {
    email: "giulia.bianchi@example.com",
    name: "Giulia Bianchi",
    roleLabel: "Intervistatrice",
    tone: "interviewer",
  },
  luca: {
    email: "luca.ferri@example.com",
    name: "Luca Ferri",
    roleLabel: "Intervistatore",
    tone: "interviewer",
  },
} as const satisfies Record<string, DemoPersona>;

import type { DemoAutoDriveStep } from "./bridge";

/** One numbered action inside a step, optionally bound to an auto-highlight target. */
export type DemoActionItem = {
  text: string;
  /** Target token (without «») highlighted automatically when this action is active */
  highlight?: string;
  /** Button of the guide that does this action in the candidate's place */
  tool?: { kind: "candidatePage" | "candidateAnswers"; label: string };
};

/** Optional UI SDK auto-drive sequence triggered directly from /demo. */
export type DemoAutoDrive = {
  label: string;
  mode?: "act" | "stage";
  steps: DemoAutoDriveStep[];
};

/**
 * One card of the demo guide. UI labels the presenter must find on screen are
 * written between «» and rendered as interactive highlight triggers.
 */
export type DemoStep = {
  id: string;
  title: string;
  optional?: boolean;
  persona: DemoPersona | null;
  href: string;
  /** Additional pathname prefixes reached while completing this step. */
  matchPaths?: string[];
  actionLabel: string;
  secondaryLink?: { href: string; label: string };
  /** Explicit 1-line cue clarifying who you are playing right now. */
  roleCue: string;
  /** What this step demonstrates, in one sentence. */
  context: string;
  /** Ordered interactive actions with optional progressive highlight targets. */
  actions: DemoActionItem[];
  /** What you see on screen when the step is done. */
  doneWhen: string;
  /** Talking point for the presenter (toggleable). */
  highlightText: string;
  copyPrompt?: string;
  autoDrive?: DemoAutoDrive;
};

export type DemoChapter = {
  id: string;
  badge: string;
  title: string;
  shortTitle: string;
  duration: string;
  rolesSummary: string;
  summary: string;
  /** Show downloadable test CVs inside this chapter. */
  showDownloads?: boolean;
  /** The chapter has data of its own and can be reset without the others. */
  ownReset?: boolean;
  steps: DemoStep[];
};

export const HR_DEMO_CHAPTERS: DemoChapter[] = [
  {
    id: "setup",
    badge: "Cap. 1",
    title: "Preparare una posizione",
    shortTitle: "Posizione e fasi",
    duration: "4 min",
    rolesSummary: "Solo Responsabile · Anna",
    summary:
      "Mostra come si costruisce il percorso di selezione: fasi, preparazione AI, esercizio pratico e pubblicazione.",
    steps: [
      {
        id: "setup-draft-path",
        title: "Personalizzare il percorso della bozza",
        persona: DEMO_PERSONAS.anna,
        href: DRAFT_POSITION_PATH,
        actionLabel: "Apri la bozza Frontend Engineer",
        roleCue: "Sei Anna Conti (Responsabile): stai configurando una nuova ricerca in bozza.",
        context:
          "La posizione nasce in Bozza con uno stepper chiaro: Conoscitivo è già pronto, Colloquio tecnico è ancora da preparare.",
        actions: [
          {
            text: `Osserva lo stepper in alto (1 di 2 fasi pronte). In fondo, compila ${target("Aggiungi una fase al percorso", "addPhaseForm")} con “Incontro finale” (tipo Finale) oppure usa il pulsante “Compila Incontro finale” qui sopra, poi clicca ${target("Aggiungi fase", "addPhaseSubmit")}.`,
            highlight: targetToken("Aggiungi fase", "addPhaseSubmit"),
          },
          {
            text: `Clicca ${target("Prepara la fase", "prepareFirstPhase")} sulla riga di Colloquio tecnico per aprire checklist, intervistatori ed esercizio.`,
            highlight: targetToken("Prepara la fase", "prepareFirstPhase"),
          },
        ],
        doneWhen:
          "Si apre la pagina di preparazione di Colloquio tecnico.",
        highlightText:
          "Ogni posizione ha un percorso su misura: i chip su ogni riga dicono subito cosa è pronto e cosa manca prima di pubblicare.",
        autoDrive: {
          label: "Compila «Incontro finale»",
          mode: "stage",
          steps: [
            { ref: "Nome della fase", action: "setValue", args: ["Incontro finale"] },
            { ref: "Tipo di fase", action: "setValue", args: ["final"] },
          ],
        },
      },
      {
        id: "setup-prepare-phase",
        title: "Preparare la fase con AI e collegare un esercizio",
        persona: DEMO_PERSONAS.anna,
        href: DRAFT_TECH_PHASE,
        actionLabel: "Apri preparazione Colloquio tecnico",
        roleCue: "Sei Anna Conti: prepari la traccia del colloquio e scegli l’esercizio pratico.",
        context:
          "Checklist, traccia domande e intervistatori si salvano insieme; l’esercizio pratico è gestito a parte nel riquadro dedicato.",
        autoDrive: {
          label: "Avvia proposta AI",
          mode: "act",
          steps: [{ ref: "Proponi checklist e domande con AI", action: "press" }],
        },
        actions: [
          {
            text: `Clicca ${target("Proponi checklist e domande con AI", "phaseAiGenerate")} e attendi le proposte (in alternativa aggiungi una voce a mano).`,
            highlight: targetToken("Proponi checklist e domande con AI", "phaseAiGenerate"),
          },
          {
            text: `In ${target("Intervistatori predefiniti", "phaseInterviewers")} seleziona Marco Rossi.`,
            highlight: targetToken("Intervistatori predefiniti", "phaseInterviewers"),
          },
          {
            text: `Clicca ${target("Salva la preparazione", "phaseSavePreparation")} per rendere pronta la fase.`,
            highlight: targetToken("Salva la preparazione", "phaseSavePreparation"),
          },
          {
            text: `Nel riquadro separato Esercizio pratico clicca ${target("Copia un esercizio esistente", "phaseCopyExercise")} (oppure ${target("Crea un esercizio", "phaseCreateExercise")}).`,
            highlight: targetToken("Copia un esercizio esistente", "phaseCopyExercise"),
          },
          {
            text: `Nel modale apri il menu «Esercizio», scegli “API ordini · richieste duplicate” e clicca «Aggiungi».`,
            highlight: targetToken("Aggiungi"),
          },
        ],
        doneWhen:
          "Vedi “Pronta” in alto e il titolo dell’esercizio collegato nel riquadro in fondo.",
        highlightText:
          "La preparazione è unica per tutti i candidati della fase e gli esercizi si riutilizzano dalla libreria come copie indipendenti.",
      },
      {
        id: "setup-publish",
        title: "Pubblicare la posizione",
        persona: DEMO_PERSONAS.anna,
        href: DRAFT_POSITION_PATH,
        actionLabel: "Torna al Percorso della bozza",
        roleCue: "Sei Anna Conti: la fase tecnica è pronta, ora apri la posizione alle candidature.",
        context:
          "Colloquio tecnico ora è pronto (2 di 3 fasi pronte): puoi già pubblicare la posizione per raccogliere candidature e preparare Incontro finale più avanti.",
        actions: [
          {
            text: `Controlla i chip aggiornati su Colloquio tecnico (checklist, Marco Rossi, Esercizio collegato) e clicca ${target("Pubblica", "publishPosition")} in alto (o «Pubblica posizione» nello stepper).`,
            highlight: targetToken("Pubblica", "publishPosition"),
          },
        ],
        doneWhen:
          "Il badge passa da Bozza ad Aperta e compare «Copia link candidatura».",
        highlightText:
          "Solo le posizioni Aperte compaiono sul sito pubblico: finché è in bozza puoi preparare tutto con calma.",
      },
      {
        id: "setup-assistant-optional",
        title: "Creare da zero con l’Assistente AI",
        optional: true,
        persona: DEMO_PERSONAS.anna,
        href: routes.newPosition(),
        actionLabel: "Apri Nuova posizione",
        roleCue: "Passo facoltativo · Sei Anna Conti: mostri la compilazione assistita in anteprima.",
        context:
          "In Nuova posizione puoi aprire i dettagli opzionali o chiedere all’Assistente AI di preparare una bozza senza salvare.",
        actions: [
          {
            text: `Espandi ${target("Dettagli aggiuntivi (facoltativi)", "positionExtras")} per mostrare livello, contratto e competenze già in creazione.`,
            highlight: targetToken("Dettagli aggiuntivi (facoltativi)", "positionExtras"),
          },
          {
            text: `Copia il prompt qui sotto, apri ${target("Assistente", "assistant")} (o Cmd/Ctrl+J), incolla e premi Invio.`,
            highlight: targetToken("Assistente", "assistant"),
          },
          {
            text: `Mostra i campi compilati in anteprima, poi usa ${target("Ripristina", "assistantRevert")} nell’assistente per scartare senza salvare.`,
            highlight: targetToken("Ripristina", "assistantRevert"),
          },
        ],
        doneWhen:
          "Hai mostrato l’anteprima AI e ripristinato il form senza creare posizioni extra.",
        highlightText:
          "L’assistente propone una bozza direttamente nei campi del form, ma a salvare è sempre una persona.",
        copyPrompt:
          "Compila in anteprima il titolo e la Job Description per un Backend Engineer senior a Milano, lavoro ibrido, TypeScript e PostgreSQL, progetto ordini. Non salvare.",
      },
    ],
  },
  {
    id: "intake",
    badge: "Cap. 2",
    title: "Arrivo candidati e Triage",
    shortTitle: "Ingresso e Triage",
    duration: "4 min",
    rolesSummary: "Sito pubblico + Anna",
    summary:
      "Due canali di ingresso (candidatura multi-posizione dal sito e CV da email) più la valutazione iniziale con sintesi AI.",
    showDownloads: true,
    steps: [
      {
        id: "intake-public-apply",
        title: "Candidatura multi-posizione dal sito",
        persona: null,
        href: routes.recruiting(),
        matchPaths: ["/recruiting"],
        actionLabel: "Apri il sito pubblico",
        roleCue: "Ora sei un candidato esterno che visita la pagina pubblica /recruiting.",
        context:
          "Un candidato può candidarsi a più posizioni aperte compilando un solo modulo.",
        actions: [
          {
            text: `Apri ${target(HR_DEMO_MAIN_TITLE, "openBackend")}.`,
            highlight: targetToken(HR_DEMO_MAIN_TITLE, "openBackend"),
          },
          {
            text: `Clicca ${target("Candidati per questa posizione", "applyBackend")}.`,
            highlight: targetToken("Candidati per questa posizione", "applyBackend"),
          },
          {
            text: "Clicca «Continua» nella barra in basso per passare al modulo dati.",
            highlight: targetToken("Continua"),
          },
          {
            text: "Compila Nome, Cognome, Email di fantasia (es. emma.prova@example.com) e allega il PDF di prova; poi clicca «Aggiungi altre posizioni».",
            highlight: targetToken("Aggiungi altre posizioni"),
          },
          {
            text: `Apri ${target(HR_DEMO_SECONDARY_TITLE, "openIntegration")}.`,
            highlight: targetToken(HR_DEMO_SECONDARY_TITLE, "openIntegration"),
          },
          {
            text: `Clicca ${target("Candidati per questa posizione", "applyIntegration")}.`,
            highlight: targetToken("Candidati per questa posizione", "applyIntegration"),
          },
          {
            text: "Clicca «Continua» (2 posizioni scelte, dati conservati).",
            highlight: targetToken("Continua"),
          },
          {
            text: "Verifica il riepilogo e clicca «Invia candidatura».",
            highlight: targetToken("Invia candidatura"),
          },
        ],
        doneWhen: "Compare la conferma «Candidatura inviata».",
        highlightText:
          "Un unico modulo permette al candidato di proporsi su più posizioni senza reinserire dati o CV.",
      },
      {
        id: "intake-manual-cv",
        title: "Inserire un CV ricevuto via email",
        persona: DEMO_PERSONAS.anna,
        href: routes.newCandidate(HR_DEMO_MAIN_POSITION_ID),
        actionLabel: "Apri Nuovo candidato",
        roleCue: "Torni Anna Conti (Responsabile): registri un profilo arrivato fuori dal sito.",
        context:
          "Anche i CV arrivati per email (inclusi file Word .docx) entrano nello stesso flusso di Triage.",
        actions: [
          {
            text: `Inserisci Irene Moretti con un’email di fantasia (es. irene.prova@example.com), allega il file Word di Irene, verifica che ${target("Posizioni", "positions")} abbia già Backend Engineer e clicca «Crea candidato».`,
            highlight: targetToken("Crea candidato"),
          },
        ],
        doneWhen:
          "Nel profilo di Irene compare la candidatura in Triage sotto «Candidature».",
        highlightText:
          "Candidature dal sito, segnalazioni ed email confluiscono tutte nella stessa bacheca.",
      },
      {
        id: "intake-triage-sofia",
        title: "Valutare il CV di Sofia con AI",
        persona: DEMO_PERSONAS.anna,
        href: SOFIA_APPLICATION,
        actionLabel: "Apri Sofia Riva (in Triage)",
        roleCue: "Sei Anna Conti: fai il triage sul CV già presente di Sofia Riva.",
        context:
          "Leggi il CV, genera una sintesi AI di supporto e decidi se ammettere Sofia alla prima fase.",
        actions: [
          {
            text: "Clicca «Apri il CV» per mostrare il PDF, poi torna alla scheda dell’app.",
            highlight: targetToken("Apri il CV"),
          },
          {
            text: "Clicca «Genera sintesi AI del CV» e attendi punti di forza e aspetti da verificare.",
            highlight: targetToken("Genera sintesi AI del CV"),
          },
          {
            text: "Clicca «In selezione» per portare Sofia nella prima fase (Conoscitivo).",
            highlight: targetToken("In selezione"),
          },
        ],
        doneWhen:
          "Sofia entra in Conoscitivo e compare «Pianifica sessione» (con Giulia già precompilata dalla fase).",
        highlightText:
          "L’AI riassume il CV rispetto ai requisiti della posizione, ma la decisione di ammettere resta sempre ad Anna.",
      },
    ],
  },
  {
    id: "interviews",
    badge: "Cap. 3",
    title: "Colloqui, esercizio e team",
    shortTitle: "Colloqui e team",
    duration: "5 min",
    rolesSummary: "Marco → Anna → Luca → Anna",
    summary:
      "Ogni tappa parte da candidati già pronti: prova tecnica con esercizio live (Marta), blocco riscontri (Diego) e avanzamento (Alice).",
    steps: [
      {
        id: "interview-marco-tech",
        title: "Marco conduce la prova tecnica con esercizio",
        persona: DEMO_PERSONAS.marco,
        href: routes.home(),
        matchPaths: ["/dashboard/sessions/hr-demo-session-marta-1"],
        actionLabel: "Entra come Marco Rossi",
        roleCue: "Cambio ruolo → Sei Marco Rossi (Intervistatore): hai già in agenda la prova tecnica di Marta Neri.",
        context:
          "In un’unica schermata l’intervistatore prepara domande sul CV, avvia la sessione, apre l’esercizio pratico e invia il riscontro.",
        actions: [
          {
            text: `In ${target(queues.upcomingSessions, "sessions")} apri la riga di ${target("Marta Neri", "upcomingMarta")}.`,
            highlight: targetToken("Marta Neri", "upcomingMarta"),
          },
          {
            text: "In «Solo per Marta» clicca «Genera dal CV» e attendi le domande proposte.",
            highlight: targetToken("Genera dal CV"),
          },
          {
            text: "Lascia selezionata almeno una domanda e clicca «Aggiungi le selezionate».",
            highlight: targetToken("Aggiungi le selezionate"),
          },
          {
            text: "Clicca «Salva domande» per confermare le domande su Marta.",
            highlight: targetToken("Salva domande"),
          },
          {
            text: "Clicca «Inizia la sessione» in alto per avviare la call.",
            highlight: targetToken("Inizia la sessione"),
          },
          {
            text: "Clicca «Apri esercizio» per mostrare il link temporaneo della prova pratica.",
            highlight: targetToken("Apri esercizio"),
          },
          {
            text: "Scrivi una nota breve e clicca «Termina la sessione».",
            highlight: targetToken("Termina la sessione"),
          },
          {
            text: "Nella finestra di conferma clicca «Conferma».",
            highlight: targetToken("Conferma"),
          },
          {
            text: "Nei Riscontri rispondi «Sì» ad «Andresti avanti con questa persona?».",
            highlight: targetToken("Sì"),
          },
          {
            text: "Scegli «Positivo» in «Com'è andato l'esercizio?».",
            highlight: targetToken("Positivo"),
          },
          {
            text: "Rileggi gli appunti, già salvati, e clicca «Invia».",
            highlight: targetToken("Invia"),
          },
        ],
        doneWhen:
          "Il riscontro di Marco è inviato e in sola lettura, con l’avviso che si attende ancora Luca Ferri.",
        highlightText:
          "CV, domande personalizzate, esercizio e note live stanno tutti nella stessa pagina di sessione.",
      },
      {
        id: "interview-anna-blocked",
        title: "Anna vede di chi manca il riscontro",
        persona: DEMO_PERSONAS.anna,
        href: routes.home(),
        matchPaths: [DIEGO_APPLICATION],
        actionLabel: "Torna come Anna Conti",
        secondaryLink: {
          href: DIEGO_APPLICATION,
          label: "Vai diretto a Diego Costa",
        },
        roleCue: "Cambio ruolo → Torni Anna Conti (Responsabile): controlli cosa sta bloccando l’avanzamento.",
        context:
          "Per Diego Costa la prova tecnica è conclusa, Marco ha già risposto ma manca ancora il riscontro di Luca.",
        actions: [
          {
            text: `In ${target(queues.waitingForFeedback, "waiting")} clicca la riga di ${target("Diego Costa", "waitingDiego")}.`,
            highlight: targetToken("Diego Costa", "waitingDiego"),
          },
          {
            text: "Mostra lo stato «Tocca a Luca Ferri · riscontro» e il conteggio 1 di 2 riscontri inviati nella Prova tecnica.",
            highlight: targetToken("Tocca a Luca Ferri · riscontro"),
          },
        ],
        doneWhen:
          "È evidente che la fase resta ferma finché non arrivano tutti i riscontri del panel.",
        highlightText:
          "Nessun sollecito a memoria: Le mie azioni mostra subito chi deve ancora inviare il proprio riscontro.",
      },
      {
        id: "interview-luca-independent",
        title: "Luca invia il riscontro indipendente",
        persona: DEMO_PERSONAS.luca,
        href: routes.home(),
        matchPaths: ["/dashboard/sessions/hr-demo-session-diego-1"],
        actionLabel: "Entra come Luca Ferri",
        roleCue: "Cambio ruolo → Sei Luca Ferri (secondo Intervistatore): completi la tua valutazione su Diego Costa.",
        context:
          "Luca non può leggere il riscontro di Marco finché non invia il proprio, eliminando il bias di gruppo.",
        actions: [
          {
            text: `In ${target(queues.feedbackToWrite, "feedback")} apri ${target("Diego Costa", "feedbackDiego")} («Scrivi i riscontri»).`,
            highlight: targetToken("Diego Costa", "feedbackDiego"),
          },
          {
            text: "Rispondi «Con dubbi» ad «Andresti avanti con questa persona?».",
            highlight: targetToken("Con dubbi"),
          },
          {
            text: "Scegli «Positivo» in «Com'è andato l'esercizio?».",
            highlight: targetToken("Positivo"),
          },
          {
            text: "Scrivi in due righe il perché e clicca «Invia» per sbloccare i «Riscontri degli intervistatori», con il parere di Marco accanto al tuo.",
            highlight: targetToken("Invia"),
          },
        ],
        doneWhen:
          "Dopo l’invio il riscontro di Luca diventa definitivo e si sblocca la lettura del riscontro di Marco.",
        highlightText:
          "Valutazione indipendente by design: ogni intervistatore giudica in autonomia prima di confrontarsi.",
      },
      {
        id: "interview-anna-advance",
        title: "Anna fa avanzare Alice alla fase successiva",
        persona: DEMO_PERSONAS.anna,
        href: ALICE_APPLICATION,
        actionLabel: "Apri Alice Serra come Anna",
        roleCue: "Cambio ruolo → Sei Anna Conti: per Alice Serra entrambi i riscontri tecnici sono già arrivati.",
        context:
          "Quando tutti i riscontri sono presenti, il responsabile decide se proseguire o fermare il candidato.",
        actions: [
          {
            text: `Mostra i due riscontri inviati nella Prova tecnica di Alice Serra, poi clicca ${target("Avanti", "advance")} (accanto a Stop).`,
            highlight: targetToken("Avanti", "advance"),
          },
          {
            text: "Nella finestra di conferma clicca «Conferma Avanti» per portarla nell’Incontro con il cliente.",
            highlight: targetToken("Conferma Avanti"),
          },
        ],
        doneWhen:
          "Si apre la fermata Incontro con il cliente con il pulsante «Pianifica sessione» pronto.",
        highlightText:
          "Gli intervistatori valutano, ma la regia del percorso resta sempre al responsabile della posizione.",
      },
    ],
  },
  {
    id: "decision",
    badge: "Cap. 4",
    title: "Controllo e decisione finale",
    shortTitle: "Controllo e esito",
    duration: "3 min",
    rolesSummary: "Solo Responsabile · Anna",
    summary:
      "Vista d’insieme su tutte le posizioni (Le mie azioni e board) e registrazione dell’assunzione finale con riepilogo e conferma.",
    steps: [
      {
        id: "decision-overview",
        title: "Cruscotto operativo e board della posizione",
        persona: DEMO_PERSONAS.anna,
        href: routes.home(),
        matchPaths: [routes.position(HR_DEMO_MAIN_POSITION_ID)],
        actionLabel: "Apri Le mie azioni di Anna",
        secondaryLink: {
          href: routes.position(HR_DEMO_MAIN_POSITION_ID),
          label: "Apri board Backend Engineer",
        },
        roleCue: "Sei Anna Conti (Responsabile): mostri come tieni sotto controllo tutte le selezioni.",
        context:
          "Le mie azioni raccoglie ogni coda prioritaria; nella pagina della posizione la board mostra chi aspetta un’azione.",
        actions: [
          {
            text: `Mostra i contatori in alto (${target(queues.triage, "triageCount")}, ${target(queues.readyForDecision, "readyCount")}, ${target(queues.finalDecisions, "decisionCount")}).`,
            highlight: targetToken(queues.finalDecisions, "decisionCount"),
          },
          {
            text: "Clicca “Apri board Backend Engineer” qui sopra per mostrare le colonne per fase e i badge «Tocca a te».",
            highlight: targetToken("Tocca a te"),
          },
        ],
        doneWhen:
          "È chiaro come Anna sa sempre dove intervenire senza rincorrere fogli o chat.",
        highlightText:
          "Un solo cruscotto azionabile: ogni contatore porta direttamente alla riga su cui agire.",
      },
      {
        id: "decision-final-hire",
        title: "Registrare l’assunzione di Elisa Fontana",
        persona: DEMO_PERSONAS.anna,
        href: ELISA_APPLICATION,
        matchPaths: [ELISA_APPLICATION],
        actionLabel: "Apri Elisa Fontana",
        roleCue: "Sei Anna Conti: Elisa Fontana ha superato tutte e 3 le fasi ed è pronta per la decisione finale.",
        context:
          "Tutti i riscontri, inclusi quelli del colloquio conoscitivo e del cliente, confluiscono nella schermata di decisione.",
        actions: [
          {
            text: "Nella sezione Decisione clicca «Decisione finale».",
            highlight: targetToken("Decisione finale"),
          },
          {
            text: "Apri «Riscontri inviati» sotto Conoscitivo per rivedere RAL e preavviso raccolti da Giulia.",
            highlight: targetToken("Riscontri inviati"),
          },
          {
            text: "In «Esito» scegli “Assunzione”.",
            highlight: targetToken("Esito"),
          },
          {
            text: "Inserisci 50000 in «RAL (€)», scegli “Tempo indeterminato” in «Tipo di contratto» e clicca «Registra la decisione».",
            highlight: targetToken("Registra la decisione"),
          },
          {
            text: "Verifica il riepilogo nella finestra di conferma e clicca «Conferma decisione».",
            highlight: targetToken("Conferma decisione"),
          },
        ],
        doneWhen:
          "Compare «Decisione registrata» con esito Assunzione; nella candidatura, «Candidato da avvisare» ricorda di scrivere a Elisa.",
        highlightText:
          "Dal CV iniziale al contratto finale tutto resta in un unico dossier, con doppia conferma prima di chiudere.",
      },
    ],
  },
  {
    id: "evaluation",
    badge: "Cap. 5",
    title: "Esercizio e valutazione con AI",
    shortTitle: "Esercizio e AI",
    duration: "5 min",
    rolesSummary: "Marco → Anna",
    summary:
      "Un esercizio con quattro tipi di domanda, risposte buone e meno buone, i punti proposti dall’AI e la vista del responsabile. Ha posizione e candidata proprie: si può presentare da solo.",
    ownReset: true,
    steps: [
      {
        id: "evaluation-open",
        title: "Marco apre l’esercizio durante la sessione",
        persona: DEMO_PERSONAS.marco,
        href: NORA_SESSION,
        matchPaths: [NORA_SESSION],
        actionLabel: "Apri la sessione di Nora Galli",
        roleCue:
          "Sei Marco Rossi (Intervistatore): la prova tecnica di Nora Galli è pronta.",
        context:
          "L’esercizio si apre solo a sessione iniziata: il link vale per questa sessione e per questa candidata.",
        actions: [
          {
            text: "Clicca «Inizia la sessione».",
            highlight: targetToken("Inizia la sessione"),
          },
          {
            text: "Clicca «Apri esercizio»: compare il link da incollare nella chat della call.",
            highlight: targetToken("Apri esercizio"),
          },
          {
            text: "Mostra che cosa vede Nora quando apre il link. Puoi cliccare «Inizia l’esercizio» e far vedere la prima domanda.",
            tool: {
              kind: "candidatePage",
              label: "Apri la pagina della candidata",
            },
          },
        ],
        doneWhen: "La pagina dell’esercizio è aperta in un’altra scheda.",
        highlightText:
          "La candidata non ha bisogno di un account: apre il link e risponde, con il tempo che scorre.",
      },
      {
        id: "evaluation-ai",
        title: "Le risposte arrivano e l’AI propone i punti",
        persona: DEMO_PERSONAS.marco,
        href: NORA_SESSION_LIVE,
        actionLabel: "Torna alla sessione di Marco",
        roleCue:
          "Sei ancora Marco Rossi: Nora consegna e tu guardi le risposte durante la call.",
        context:
          "Una domanda per tipo: scelta multipla, aperta, codice e scenario. Le prime due risposte sono buone, il codice contiene due errori e lo scenario è superficiale.",
        actions: [
          {
            text: "Consegna l’esercizio al posto di Nora, con le risposte preparate. La sessione si aggiorna da sola.",
            tool: {
              kind: "candidateAnswers",
              label: "Inserisci le risposte di Nora",
            },
          },
          {
            text: "Scorri a «Punteggio esercizio»: la scelta multipla ha già il suo punteggio. Clicca «Valuta tutte con AI» e guarda i risultati comparire uno alla volta (circa mezzo minuto a risposta: intanto leggi la prima).",
            highlight: targetToken("Valuta tutte con AI"),
          },
          {
            text: `Leggi il commento dell’AI con punti di forza e punti deboli, poi correggi ${target("i punti della domanda 4", "lastAnswerPoints")}: accanto resta scritto quanto proponeva l’AI.`,
            highlight: targetToken("i punti della domanda 4", "lastAnswerPoints"),
          },
          {
            text: "Clicca «Termina la sessione».",
            highlight: targetToken("Termina la sessione"),
          },
          {
            text: "Nella finestra di conferma clicca «Conferma».",
            highlight: targetToken("Conferma"),
          },
        ],
        doneWhen: "La sessione è conclusa e si aprono i Riscontri.",
        highlightText:
          "L’AI propone e spiega, i punti restano di chi intervista: una correzione non cancella la proposta.",
      },
      {
        id: "evaluation-feedback",
        title: "Marco invia il riscontro",
        persona: DEMO_PERSONAS.marco,
        href: NORA_SESSION_FEEDBACK,
        actionLabel: "Apri i Riscontri di Marco",
        roleCue: "Sei Marco Rossi: ritrovi punti e commenti, poi dai il tuo parere.",
        context:
          "Prima l’esercizio, poi il parere: chi scrive ha già davanti risposte, punti e commenti dell’AI.",
        actions: [
          {
            text: "Scegli «Parziale» in «Com'è andato l'esercizio?».",
            highlight: targetToken("Parziale"),
          },
          {
            text: "Rispondi «Con dubbi» ad «Andresti avanti con questa persona?».",
            highlight: targetToken("Con dubbi"),
          },
          {
            text: "Clicca «Invia»: da qui punti e proposte non cambiano più.",
            highlight: targetToken("Invia"),
          },
        ],
        doneWhen: "Il riscontro di Marco è inviato e in sola lettura.",
        highlightText:
          "Il parere sulla persona è separato dal punteggio dell’esercizio: uno non decide l’altro.",
      },
      {
        id: "evaluation-owner",
        title: "Anna legge la valutazione e decide",
        persona: DEMO_PERSONAS.anna,
        href: NORA_APPLICATION,
        actionLabel: "Apri Nora Galli come Anna",
        roleCue:
          "Cambio ruolo → Sei Anna Conti (Responsabile): il riscontro è arrivato, ora tocca a te.",
        context:
          "Anna vede l’esito e il punteggio nel riscontro. Il dettaglio delle risposte resta chiuso finché non serve.",
        actions: [
          {
            text: `In ${target("Dettaglio dell'esercizio", "exerciseDetail")} apri la domanda 4: risposta di Nora, punti di Marco e proposta dell’AI.`,
            highlight: targetToken("Dettaglio dell'esercizio", "exerciseDetail"),
          },
          {
            text: `Clicca ${target("Avanti", "advance")}.`,
            highlight: targetToken("Avanti", "advance"),
          },
          {
            text: "Nella finestra di conferma clicca «Conferma Avanti».",
            highlight: targetToken("Conferma Avanti"),
          },
        ],
        doneWhen: "Nora passa all’Incontro finale.",
        highlightText:
          "Chi decide vede anche dove la persona e l’AI non erano d’accordo, e può chiedere il perché.",
      },
    ],
  },
];

export const ALL_HR_DEMO_STEPS: DemoStep[] = HR_DEMO_CHAPTERS.flatMap(
  (chapter) => chapter.steps,
);
