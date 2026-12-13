import { QUEUE_TITLES as queues } from "@/lib/presentation/action-queues";
import { routes } from "@/lib/routes";
import {
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_MAIN_TITLE,
  HR_DEMO_SECONDARY_TITLE,
} from "./scenario-info";
import { SOFIA_APPLICATION, target } from "./targets";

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

/**
 * One card of the demo guide. UI labels the presenter must find on screen are
 * written between «» and rendered in bold.
 */
export type DemoStep = {
  id: string;
  title: string;
  persona: DemoPersona | null;
  href: string;
  actionLabel: string;
  secondaryLink?: { href: string; label: string };
  /** Where you are in the story and who you are playing. */
  context: string;
  /** The clicks, in order. */
  actions: string[];
  /** What you see on screen when the card is done. */
  doneWhen: string;
  /** The point to make to the HR audience. */
  highlightText: string;
  copyPrompt?: string;
};

export type DemoPhaseGroup = {
  id: string;
  badge: string;
  title: string;
  duration: string;
  steps: DemoStep[];
};

/** The story the whole demo follows, shown above the cards. */
export const HR_DEMO_STORY =
  "Anna Conti cerca un Backend Engineer per un cliente di logistica. Nella Parte 1 provi due modi per ricevere un CV. Dalla Parte 2 segui Sofia Riva, già presente nel sistema, fino alla decisione di Anna. Giulia, Marco e Luca conducono le tre sessioni.";

const SCHEDULE_WHEN =
  "Scegli una «Data» futura dal calendario e inserisci ore e minuti in «Ora» (es. 10:30). Lascia 60 minuti di durata e il link vuoto. Puoi iniziare subito la simulazione.";

const FIND_SESSION =
  `In ${target(queues.upcomingSessions, "sessions")} clicca la riga di ${target("Sofia Riva", "upcomingSofia")} con il pulsante Apri. Se manca, verifica di aver pianificato la sessione nel passo precedente.`;

const END_SESSION =
  "Attendi che compaia Salvato, poi clicca «Termina la sessione» e «Conferma». Si apre la pagina Riscontri.";

const SEND_FEEDBACK =
  "Rileggi le note e clicca «Invia». Dopo l’invio il riscontro non è più modificabile.";

const FEEDBACK_SENT =
  "Vedi «Il tuo riscontro» in sola lettura e il messaggio che ora tocca ad Anna decidere.";

export const HR_DEMO_PHASES: DemoPhaseGroup[] = [
  {
    id: "ingresso",
    badge: "Parte 1",
    title: "Come arrivano i candidati",
    duration: "3 min",
    steps: [
      {
        id: "public-apply",
        title: "Un candidato si propone dal sito",
        persona: null,
        href: routes.recruiting(),
        actionLabel: "Apri la pagina delle posizioni",
        context:
          "Prova il sito pubblico con dati di fantasia. Usa solo le due posizioni con la dicitura Demo HR.",
        actions: [
          `Apri «${HR_DEMO_MAIN_TITLE}» se i dettagli sono chiusi. Al suo interno clicca ${target("Candidati per questa posizione", "applyBackend")}.`,
          "Quando leggi 1 posizione scelta, clicca «Continua». Controlla il titolo sotto «Ti candidi per».",
          "Compila «Nome», «Cognome» ed «Email» (es. Emma Test, emma.prova@example.com). In «Curriculum» allega il PDF di Sofia come file di prova.",
          `Clicca «Aggiungi altre posizioni». Apri «${HR_DEMO_SECONDARY_TITLE}» e clicca ${target("Candidati per questa posizione", "applyIntegration")} dentro questa seconda posizione.`,
          "Con 2 posizioni scelte clicca «Continua». Verifica entrambi i titoli, i dati e il PDF, poi clicca «Invia candidatura».",
        ],
        doneWhen: "Compare «Candidatura inviata».",
        highlightText:
          "Con un solo modulo il candidato si propone per più posizioni, senza perdere quello che ha già scritto.",
      },
      {
        id: "manual-candidate",
        title: "Anna inserisce un CV arrivato per email",
        persona: DEMO_PERSONAS.anna,
        href: routes.newCandidate(HR_DEMO_MAIN_POSITION_ID),
        actionLabel: "Apri Nuovo candidato",
        context:
          "Ora sei Anna Conti. Registra un secondo profilo usando il CV arrivato per email.",
        actions: [
          "Inserisci Irene in «Nome», Moretti in «Cognome» e un indirizzo nuovo in «Email» (es. irene.prova@example.com).",
          "In «Curriculum Vitae» allega il file Word di Irene Moretti.",
          `Verifica che ${target("Posizioni", "positions")} contenga già ${HR_DEMO_MAIN_TITLE}, poi clicca «Crea candidato».`,
        ],
        doneWhen: "Nel profilo di Irene, sotto «Candidature», vedi la posizione in Triage.",
        highlightText:
          "I CV arrivati per email o da segnalazioni entrano nello stesso percorso delle candidature dal sito.",
      },
    ],
  },
  {
    id: "triage",
    badge: "Parte 2",
    title: "Anna valuta il CV di Sofia",
    duration: "4 min",
    steps: [
      {
        id: "anna-action-center",
        title: "Le mie azioni di Anna",
        persona: DEMO_PERSONAS.anna,
        href: routes.home(),
        actionLabel: "Apri Le mie azioni di Anna",
        context:
          "Da ora segui solo Sofia Riva. Le mie azioni riunisce il lavoro di Anna su tutte le posizioni.",
        actions: [
          `In alto trovi i conteggi per ${target(queues.triage, "triageCount")}, ${target(queues.readyForDecision, "readyCount")}, ${target(queues.withoutSession, "unscheduledCount")}, ${target(queues.phasesToPrepare, "preparationCount")} e ${target(queues.finalDecisions, "decisionCount")}.`,
          `Clicca il numero di ${target(queues.triage, "triageCount")}. Nella sezione ${target(queues.triage, "triage")} cerca ${target("Sofia Riva", "triageSofia")} per Backend Engineer. Lascia chiusa la riga.`,
          `Scorri fino a ${target(queues.finalDecisions, "decisions")}. Elisa Fontana è già alla fine del percorso. Non aprirla.`,
        ],
        doneWhen: "Hai individuato la riga di Sofia con il pulsante Triage. Passa alla posizione con il pulsante della prossima tappa.",
        highlightText:
          "Ogni numero porta alla sezione corrispondente. Ogni riga apre la pagina dove svolgere l’attività.",
      },
      {
        id: "position-overview",
        title: "La posizione a colpo d'occhio",
        persona: DEMO_PERSONAS.anna,
        href: routes.position(HR_DEMO_MAIN_POSITION_ID),
        actionLabel: "Apri la posizione",
        context:
          "Anna vede le candidature per Backend Engineer divise per fase.",
        actions: [
          `Nel tab ${target("Candidati", "candidatesTab")} trova ${target("Sofia Riva", "boardSofia")} nella colonna Triage. Il badge ${target("Tocca a te", "sofiaBadge")} indica che Anna deve valutare il CV.`,
          `Apri «Percorso». Controlla le tre fasi e gli intervistatori assegnati, poi torna su ${target("Candidati", "candidatesTab")}.`,
        ],
        doneWhen: "Vedi di nuovo Sofia in Triage. Apri la candidatura nella prossima tappa.",
        highlightText:
          "Ogni posizione ha il suo percorso, e la pagina dice subito chi deve fare cosa.",
      },
      {
        id: "sofia-triage",
        title: "Prima lettura del CV",
        persona: DEMO_PERSONAS.anna,
        href: SOFIA_APPLICATION,
        actionLabel: "Apri Sofia Riva",
        context:
          "Anna legge il CV di Sofia e decide se ammetterla alla prima fase.",
        actions: [
          "Clicca «Apri il CV» per leggere il PDF, poi torna alla finestra dell’app.",
          "Clicca «Genera sintesi AI del CV» e attendi il risultato. Mostra i punti di forza e gli aspetti da verificare. Se l’AI non è disponibile puoi proseguire con la lettura del CV.",
          "Clicca «In selezione» e attendi che si apra la fase Conoscitivo.",
        ],
        doneWhen: "Nella fase Conoscitivo compare «Pianifica sessione».",
        highlightText:
          "Il punteggio dell'AI è solo un aiuto alla lettura: chi entra in selezione lo decide sempre Anna.",
      },
      {
        id: "sofia-schedule-screening",
        title: "Fissare il colloquio conoscitivo",
        persona: DEMO_PERSONAS.anna,
        href: SOFIA_APPLICATION,
        actionLabel: "Apri Sofia Riva",
        context:
          "Resta sulla candidatura di Sofia come Anna. Se l’hai chiusa, riaprila qui.",
        actions: [
          "In Conoscitivo clicca «Pianifica sessione».",
          SCHEDULE_WHEN,
          "Verifica che in Intervistatori ci sia Giulia Bianchi e clicca «Pianifica».",
        ],
        doneWhen: "Si apre la sessione Conoscitivo con Giulia Bianchi. Mostra «.ics» e «Copia riepilogo» senza inviare inviti.",
        highlightText:
          "Intervistatori, checklist e domande arrivano già dalla fase: Anna sceglie solo quando.",
      },
    ],
  },
  {
    id: "conoscitivo",
    badge: "Parte 3",
    title: "Il colloquio conoscitivo",
    duration: "4 min",
    steps: [
      {
        id: "sofia-screening-session",
        title: "Giulia fa il colloquio",
        persona: DEMO_PERSONAS.giulia,
        href: routes.home(),
        actionLabel: "Apri Le mie azioni di Giulia",
        context:
          "Come Giulia Bianchi simula la prima sessione, Conoscitivo.",
        actions: [
          FIND_SESSION,
          "Clicca «Inizia la sessione». In «Note libere» scrivi ad esempio “Disponibile fra 30 giorni, preferisce Milano”.",
          END_SESSION,
          "In «Checklist e note» spunta la voce sulla disponibilità. In «Informazioni pratiche» inserisci ad esempio 50000 per la RAL attesa, 30 giorni di preavviso, Ibrido e Milano.",
          SEND_FEEDBACK,
        ],
        doneWhen: FEEDBACK_SENT,
        highlightText:
          "Le note passano dalla sessione al riscontro. Anna può leggere i dati raccolti da Giulia e scegliere quali importare nella candidatura.",
      },
      {
        id: "sofia-advance-screening",
        title: "Anna fa avanzare Sofia",
        persona: DEMO_PERSONAS.anna,
        href: SOFIA_APPLICATION,
        actionLabel: "Apri Sofia Riva come Anna",
        context:
          "Come Anna, verifica il riscontro di Giulia e pianifica la Prova tecnica.",
        actions: [
          `In Conoscitivo leggi il riscontro di Giulia. Clicca il pulsante ${target("Avanti", "advance")} accanto a Stop.`,
          "Attendi che si apra Prova tecnica e clicca «Pianifica sessione».",
          SCHEDULE_WHEN,
          "Verifica che ci siano sia Marco Rossi sia Luca Ferri. Clicca «Pianifica».",
        ],
        doneWhen: "La sessione Prova tecnica è pianificata con entrambi gli intervistatori.",
        highlightText:
          "La decisione di passare alla fase successiva resta sempre ad Anna.",
      },
    ],
  },
  {
    id: "tecnico",
    badge: "Parte 4",
    title: "La prova tecnica, con due intervistatori",
    duration: "6 min",
    steps: [
      {
        id: "sofia-technical-session",
        title: "Marco conduce la prova tecnica",
        persona: DEMO_PERSONAS.marco,
        href: routes.home(),
        actionLabel: "Apri Le mie azioni di Marco",
        context:
          "Come Marco Rossi prepara le domande prima di avviare la Prova tecnica.",
        actions: [
          FIND_SESSION,
          "Clicca «Apri il CV», poi torna all’app. In «Solo per Sofia» clicca «Genera dal CV» e attendi la finestra Proposta dal CV.",
          "Lascia selezionata almeno una domanda, clicca «Aggiungi le selezionate» e poi «Salva domande». Se l’AI non risponde puoi usare «Aggiungi domanda», scriverne una e salvarla.",
          "Dopo il salvataggio clicca «Inizia la sessione», poi «Apri esercizio». Mostra il link senza condividerlo. In «Note libere» scrivi ad esempio “Gestisce gli ordini duplicati”.",
          END_SESSION,
          "In «Esito dell'esercizio» scegli «Positivo» per simulare una prova superata. Spunta le voci in «Checklist e note» e clicca «Invia».",
        ],
        doneWhen: "Sotto «Il tuo riscontro» leggi «In attesa dei riscontri di Luca Ferri».",
        highlightText:
          "L'intervistatore ha in una pagina sola CV, domande personalizzate e prova pratica.",
      },
      {
        id: "sofia-blocked",
        title: "Di chi manca il riscontro?",
        persona: DEMO_PERSONAS.anna,
        href: routes.home(),
        actionLabel: "Apri Le mie azioni di Anna",
        secondaryLink: {
          href: SOFIA_APPLICATION,
          label: "Vai diretto a Sofia",
        },
        context:
          "Come Anna verifica perché Sofia non può ancora avanzare.",
        actions: [
          `In ${target(queues.waitingForFeedback, "waiting")} cerca ${target("Sofia Riva", "waitingSofia")} per Prova tecnica. Anche Diego attende Luca. Apri la riga di Sofia.`,
          "Sotto il nome di Sofia leggi «Tocca a Luca Ferri · riscontro». In Prova tecnica è arrivato solo il riscontro di Marco.",
        ],
        doneWhen: "Vedi 1 di 2 riscontri inviati. Passa a Luca nella prossima tappa.",
        highlightText:
          "Anna vede chi deve ancora rispondere direttamente dalla pagina Le mie azioni.",
      },
      {
        id: "sofia-luca-feedback",
        title: "Luca invia il suo riscontro",
        persona: DEMO_PERSONAS.luca,
        href: routes.home(),
        actionLabel: "Apri Le mie azioni di Luca",
        context:
          "Come Luca Ferri completa il secondo riscontro per la Prova tecnica.",
        actions: [
          `In ${target(queues.feedbackToWrite, "feedback")} clicca la riga di ${target("Sofia Riva", "feedbackSofia")} con il pulsante Scrivi i riscontri.`,
          "In «Esito dell'esercizio» scegli «Positivo». Scrivi un commento in «Note» e spunta le voci in «Checklist e note».",
          SEND_FEEDBACK,
        ],
        doneWhen: "Sotto «Riscontri degli altri intervistatori» puoi leggere anche il riscontro di Marco.",
        highlightText:
          "Ogni intervistatore scrive il proprio riscontro senza vedere quello degli altri finché non ha inviato il suo: nessuno si fa influenzare.",
      },
      {
        id: "sofia-advance-technical",
        title: "Anna fa avanzare Sofia all'incontro con il cliente",
        persona: DEMO_PERSONAS.anna,
        href: SOFIA_APPLICATION,
        actionLabel: "Apri Sofia Riva come Anna",
        context:
          "Come Anna, leggi entrambi i riscontri e pianifica l’ultima sessione.",
        actions: [
          `In Prova tecnica verifica che Marco e Luca abbiano inviato i riscontri, poi clicca il pulsante ${target("Avanti", "advance")} accanto a Stop.`,
          "Attendi che si apra Incontro con il cliente e clicca «Pianifica sessione».",
          SCHEDULE_WHEN,
          "Verifica che ci sia Giulia Bianchi e clicca «Pianifica».",
        ],
        doneWhen: "La sessione Incontro con il cliente è pianificata con Giulia Bianchi.",
        highlightText:
          "Anche i colloqui con il cliente fanno parte dello stesso percorso e restano tracciati.",
      },
    ],
  },
  {
    id: "decisione",
    badge: "Parte 5",
    title: "Incontro con il cliente e decisione finale",
    duration: "4 min",
    steps: [
      {
        id: "sofia-client-session",
        title: "Giulia raccoglie il parere del cliente",
        persona: DEMO_PERSONAS.giulia,
        href: routes.home(),
        actionLabel: "Apri Le mie azioni di Giulia",
        context:
          "Come Giulia raccogli il parere del referente durante l’Incontro con il cliente.",
        actions: [
          FIND_SESSION,
          "Clicca «Inizia la sessione». In «Note libere» scrivi ad esempio “Il cliente è soddisfatto e chiede un affiancamento iniziale”.",
          END_SESSION,
          "In «Checklist e note» spunta la voce sul parere del referente. Clicca «Invia».",
        ],
        doneWhen: FEEDBACK_SENT,
        highlightText:
          "Il parere del cliente arriva ad Anna insieme a tutti gli altri riscontri.",
      },
      {
        id: "sofia-final-decision",
        title: "Anna prende la decisione finale",
        persona: DEMO_PERSONAS.anna,
        href: SOFIA_APPLICATION,
        actionLabel: "Apri Sofia Riva come Anna",
        context:
          "Come Anna chiudi l’ultima fase e registra l’assunzione di Sofia.",
        actions: [
          `Nella fase Incontro con il cliente leggi il parere raccolto da Giulia e clicca il pulsante ${target("Avanti", "advance")} accanto a Stop.`,
          "Nella sezione Decisione clicca «Decisione finale».",
          "In «Esito delle fasi» apri «Riscontri inviati» sotto Conoscitivo per rileggere le informazioni pratiche di Giulia.",
          "Apri il menu «Esito» e scegli «Assunto». Inserisci 50000 in «RAL (€)» e scegli Tempo indeterminato in «Tipo di contratto».",
          "Clicca «Registra la decisione». Verifica nome, importo e contratto nel riepilogo prima di cliccare «Conferma decisione».",
        ],
        doneWhen: "Vedi «Decisione registrata» e l’esito Assunto. Clicca «Vai alla candidatura» per mostrare il percorso completo.",
        highlightText:
          "Tutto quello che serve per decidere è in una pagina, la conferma esplicita evita errori e dal CV al contratto resta tutto tracciato.",
      },
    ],
  },
  {
    id: "assistente",
    badge: "Extra",
    title: "L'assistente AI",
    duration: "2 min",
    steps: [
      {
        id: "assistant-draft",
        title: "Preparare una nuova posizione parlando con l'assistente",
        persona: DEMO_PERSONAS.anna,
        href: routes.newPosition(),
        actionLabel: "Apri Nuova posizione",
        context:
          "Prova a preparare una bozza senza creare una posizione.",
        actions: [
          `Clicca Copia accanto al testo di esempio in questa guida. Nell’app apri ${target("Assistente", "assistant")} in alto a destra (oppure Cmd/Ctrl+J).`,
          "Incolla la richiesta nel campo in basso e premi Invio. Attendi l’anteprima.",
          "Controlla il titolo e la Job Description. Usa Ripristina nell’assistente per scartare l’anteprima. Non cliccare Crea posizione.",
        ],
        doneWhen: "Hai visto i campi compilati in anteprima e rimosso la proposta senza creare una posizione.",
        highlightText:
          "L'assistente prepara una bozza, ma a salvare è sempre una persona.",
        copyPrompt:
          "Compila in anteprima il titolo e la Job Description per un Backend Engineer senior a Milano, lavoro ibrido, TypeScript e PostgreSQL, progetto ordini. Non salvare.",
      },
    ],
  },
];

export const ALL_HR_DEMO_STEPS: DemoStep[] = HR_DEMO_PHASES.flatMap(
  (phase) => phase.steps,
);
