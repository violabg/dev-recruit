export const HR_DEMO_SOFIA_PDF_PUBLIC =
  "/demo/DevRecruit-CV-Sofia-Riva-demo.pdf";
export const HR_DEMO_IRENE_DOCX_PUBLIC =
  "/demo/DevRecruit-CV-Irene-Moretti-demo.docx";

export type HrDemoHealth = {
  state: "clean" | "dirty" | "missing";
  reasons: string[];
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
  "Anna Conti (Responsabile) cerca un Backend Engineer per un cliente di logistica. Segui una sola candidata, Sofia Riva, dal CV fino all'assunzione: tre colloqui (Conoscitivo, Prova tecnica, Incontro con il cliente) e la decisione finale. Cambi persona quando serve: Anna decide, Giulia, Marco e Luca fanno i colloqui. Gli altri candidati della posizione servono solo a rendere la pagina realistica.";

/** Hint repeated where a session is scheduled. */
const SCHEDULE_WHEN =
  "Scegli una «Data» e un'«Ora» (entrambi obbligatori). Se vuoi aggiungi un link della riunione.";

/** Where an interviewer finds a session scheduled in the demo. */
const FIND_SESSION =
  "In «Sessioni in arrivo» apri la riga di «Sofia Riva» (la trovi anche in «Agenda»).";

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
        href: "/recruiting",
        actionLabel: "Apri la pagina delle posizioni",
        context:
          "Fai finta di essere un candidato che visita il sito dell'azienda. Non serve nessun accesso.",
        actions: [
          "Apri (se chiusa) «Backend Engineer · Piattaforma ordini (Demo HR)», clicca «Candidati per questa posizione» e poi «Continua».",
          "Scrivi nome, cognome ed email inventati (per esempio prova@example.com) e allega uno dei CV di prova qui sopra (servono solo come allegati di test; Sofia Riva è già nel sistema).",
          "Clicca «Aggiungi altre posizioni», apri «Consulente integrazioni API (Demo HR)», clicca «Candidati per questa posizione» e poi «Continua».",
          "Nota che nome, email e allegato sono ancora compilati. Clicca «Invia candidatura».",
        ],
        doneWhen: "Compare la conferma dell'invio.",
        highlightText:
          "Con un solo modulo il candidato si propone per più posizioni, senza perdere quello che ha già scritto.",
      },
      {
        id: "manual-candidate",
        title: "Anna inserisce un CV arrivato per email",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/candidates/new?positionId=hr-demo-backend",
        actionLabel: "Apri Nuovo candidato",
        context:
          "Da qui in poi l'app è usata da persone dell'azienda. Ora sei Anna Conti, la responsabile della posizione: le è arrivato un CV per email.",
        actions: [
          "Compila «Nome», «Cognome» ed «Email» con dati inventati diversi dal passo 1 (per esempio Irene Moretti, irene.prova@example.com).",
          "In «Curriculum Vitae» allega il file Word di Irene Moretti (scaricalo qui sopra).",
          "In «Posizioni» c'è già il Backend Engineer. Clicca «Crea candidato».",
        ],
        doneWhen: "Si apre il profilo del nuovo candidato, già candidato alla posizione.",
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
        href: "/dashboard",
        actionLabel: "Apri Le mie azioni di Anna",
        context:
          "Sei Anna Conti. La sua giornata parte da «Le mie azioni»: qui c'è tutto quello che aspetta lei, su tutte le sue posizioni, nell'ordine della selezione.",
        actions: [
          "In alto i numeri riassumono le code: «CV da valutare», «Pronte per avanti/stop», «Senza sessione», «Fasi da preparare» e «Decisioni finali». Clicca un numero per scendere alla sua coda.",
          "In «CV da valutare» trovi Sofia Riva, insieme ai candidati appena arrivati nella Parte 1.",
          "Le altre code mostrano candidati in altri punti del percorso, per esempio Elisa Fontana in «Decisioni finali». Servono a rendere la pagina realistica: la demo segue solo Sofia.",
          "Ogni riga porta alla pagina dove si fa l'azione. Prima di aprire Sofia, guarda la sua posizione nel passo seguente.",
        ],
        doneWhen: "Hai trovato Sofia Riva in «CV da valutare».",
        highlightText:
          "Nessuno deve cercare cosa fare: ognuno apre l'app e trova le proprie attività in ordine, ognuna con il link alla pagina giusta.",
      },
      {
        id: "position-overview",
        title: "La posizione a colpo d'occhio",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/positions/hr-demo-backend",
        actionLabel: "Apri la posizione",
        context:
          "Dalla pagina della posizione Backend Engineer Anna vede tutti i candidati di questa ricerca, divisi per punto del percorso.",
        actions: [
          "Nella scheda «Candidati» guarda le colonne: Triage, poi una colonna per fase (Conoscitivo, Prova tecnica, Incontro con il cliente), infine Chiuse.",
          "Le card con «Tocca a te» aspettano Anna; le altre dicono a chi tocca, per esempio a un intervistatore.",
          "Apri la scheda «Percorso» per mostrare le tre fasi, ognuna con i suoi intervistatori e le sue domande, poi torna su «Candidati».",
        ],
        doneWhen: "Hai trovato la card di Sofia Riva nella colonna Triage: è la candidata che seguirai fino alla fine.",
        highlightText:
          "Ogni posizione ha il suo percorso, e la pagina dice subito chi deve fare cosa.",
      },
      {
        id: "sofia-triage",
        title: "Prima lettura del CV",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-sofia",
        actionLabel: "Apri Sofia Riva",
        context:
          "Sofia si è candidata dal sito. Anna decide se farla entrare nel percorso (triage). Se sei ancora sulla posizione, puoi anche cliccare la card di Sofia nella colonna Triage.",
        actions: [
          "Clicca «Apri il CV» per leggere il PDF (si apre in una nuova scheda: poi torna all'app).",
          "Clicca «Genera sintesi AI del CV»: in pochi secondi compaiono punteggio, punti di forza e aspetti da verificare.",
          "Clicca «In selezione».",
        ],
        doneWhen: "Il triage risulta concluso e Sofia è nella fase Conoscitivo, con il colloquio da pianificare.",
        highlightText:
          "Il punteggio dell'AI è solo un aiuto alla lettura: chi entra in selezione lo decide sempre Anna.",
      },
      {
        id: "sofia-schedule-screening",
        title: "Fissare il colloquio conoscitivo",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-sofia",
        actionLabel: "Apri Sofia Riva",
        context: "Sei ancora Anna, sulla pagina di Sofia.",
        actions: [
          "Nella fase Conoscitivo clicca «Pianifica sessione»: si apre il modulo di pianificazione.",
          SCHEDULE_WHEN,
          "L'intervistatrice Giulia Bianchi è già proposta dalla fase. Clicca «Pianifica».",
        ],
        doneWhen: "Si apre la pagina della sessione pianificata; con «.ics» o «Copia riepilogo» Anna può mandare l'invito.",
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
        href: "/dashboard",
        actionLabel: "Apri Le mie azioni di Giulia",
        context:
          "Ora sei Giulia Bianchi, intervistatrice. Nota che il menu è più semplice: vede solo il suo lavoro.",
        actions: [
          FIND_SESSION,
          "Clicca «Inizia la sessione»: si apre la vista da usare durante la call.",
          "Scrivi due righe in «Note libere» (si salvano da sole), poi clicca «Termina la sessione» e «Conferma».",
          "Nella pagina dei riscontri spunta la checklist e compila «Informazioni pratiche»: RAL attesa, preavviso, modalità e luogo.",
          "Clicca «Invia»: il riscontro parte subito e non si può più modificare.",
        ],
        doneWhen: "La pagina mostra «Il tuo riscontro» in sola lettura, con la riga su chi decide ora.",
        highlightText:
          "Le note della call diventano il riscontro senza riscriverle, e le informazioni pratiche arrivano già pronte per la decisione finale.",
      },
      {
        id: "sofia-advance-screening",
        title: "Anna fa avanzare Sofia",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-sofia",
        actionLabel: "Apri Sofia Riva come Anna",
        context:
          "Torni Anna. Il riscontro di Giulia è arrivato: tocca ad Anna decidere se proseguire.",
        actions: [
          "Nella fase Conoscitivo leggi il riscontro di Giulia.",
          "Clicca «Avanti»: Sofia passa subito alla Prova tecnica.",
          "Nella fase Prova tecnica clicca «Pianifica sessione».",
          SCHEDULE_WHEN,
          "Marco Rossi e Luca Ferri sono già proposti. Clicca «Pianifica».",
        ],
        doneWhen: "Sofia è nella Prova tecnica con la sessione pianificata.",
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
        href: "/dashboard",
        actionLabel: "Apri Le mie azioni di Marco",
        context: "Ora sei Marco Rossi, intervistatore tecnico.",
        actions: [
          FIND_SESSION,
          "Clicca «Apri il CV» (si apre in una nuova scheda), poi torna all'app. In «Domande», sotto «Solo per Sofia», clicca «Genera dal CV»: l'AI propone domande sui punti del CV da approfondire. Puoi modificarle o cancellarle; poi clicca «Salva domande».",
          "Clicca «Inizia la sessione».",
          "Clicca «Apri esercizio»: compare il link da incollare nella chat della riunione per la candidata (non serve aprirlo per la demo).",
          "Scrivi due righe in «Note libere», poi clicca «Termina la sessione» e «Conferma».",
          "Nella pagina dei riscontri scegli un'opzione in «Esito dell'esercizio» (per esempio Positivo), spunta la checklist e clicca «Invia».",
        ],
        doneWhen: "La pagina mostra «Il tuo riscontro» e «In attesa dei riscontri di Luca Ferri»: la decisione aspetta anche lui.",
        highlightText:
          "L'intervistatore ha in una pagina sola CV, domande personalizzate e prova pratica.",
      },
      {
        id: "sofia-blocked",
        title: "Chi sta bloccando?",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard",
        actionLabel: "Apri Le mie azioni di Anna",
        secondaryLink: {
          href: "/dashboard/applications/hr-demo-app-sofia",
          label: "Vai diretto a Sofia",
        },
        context:
          "Torni Anna. La prova tecnica si è svolta, ma Anna non può ancora decidere: lo vede subito già dalla sua home.",
        actions: [
          "In «In attesa di riscontri» trovi «Sofia Riva» con indicato chi manca (Luca Ferri): clicca la sua riga.",
          "Nella pagina di Sofia, sotto il nome compare «Tocca a Luca Ferri · riscontro» e nella Prova tecnica vedi che Marco ha inviato il riscontro mentre Luca Ferri no.",
        ],
        doneWhen: "È chiaro che manca solo il riscontro di Luca: lo sblocchi nel passo seguente.",
        highlightText:
          "Anna vede già da Le mie azioni dove si è fermata una candidatura e chi deve muoversi, senza aprire ogni posizione o chiedere in giro.",
      },
      {
        id: "sofia-luca-feedback",
        title: "Luca invia il suo riscontro",
        persona: DEMO_PERSONAS.luca,
        href: "/dashboard",
        actionLabel: "Apri Le mie azioni di Luca",
        context:
          "Ora sei Luca Ferri, secondo intervistatore della prova tecnica.",
        actions: [
          "In «Riscontri da scrivere» apri la riga di «Sofia Riva».",
          "Scegli un'opzione in «Esito dell'esercizio» (obbligatorio), spunta la checklist e scrivi una nota.",
          "Clicca «Invia»: il riscontro parte subito e non si può più modificare.",
        ],
        doneWhen: "La pagina mostra «Il tuo riscontro» e ora Luca vede anche il riscontro di Marco.",
        highlightText:
          "Ogni intervistatore scrive il proprio riscontro senza vedere quello degli altri finché non ha inviato il suo: nessuno si fa influenzare.",
      },
      {
        id: "sofia-advance-technical",
        title: "Anna fa avanzare Sofia all'incontro con il cliente",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-sofia",
        actionLabel: "Apri Sofia Riva come Anna",
        context: "Torni Anna: ora tutti i riscontri della prova tecnica sono arrivati.",
        actions: [
          "Nella fase Prova tecnica leggi i riscontri di Marco e Luca, poi clicca «Avanti».",
          "Nella fase Incontro con il cliente clicca «Pianifica sessione».",
          SCHEDULE_WHEN,
          "Giulia Bianchi è già proposta: raccoglierà il parere del referente cliente. Clicca «Pianifica».",
        ],
        doneWhen: "Sofia è nell'Incontro con il cliente con la sessione pianificata.",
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
        href: "/dashboard",
        actionLabel: "Apri Le mie azioni di Giulia",
        context:
          "Sei di nuovo Giulia. Partecipa all'incontro tra Sofia e il referente del cliente.",
        actions: [
          FIND_SESSION,
          "Clicca «Inizia la sessione».",
          "In «Note libere» scrivi il parere del cliente (per esempio: il referente è soddisfatto e chiede un affiancamento iniziale), poi clicca «Termina la sessione» e «Conferma».",
          "Spunta la checklist e clicca «Invia».",
        ],
        doneWhen: "La pagina mostra «Il tuo riscontro» in sola lettura, con la riga su chi decide ora.",
        highlightText:
          "Il parere del cliente arriva ad Anna insieme a tutti gli altri riscontri.",
      },
      {
        id: "sofia-final-decision",
        title: "Anna prende la decisione finale",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-sofia",
        actionLabel: "Apri Sofia Riva come Anna",
        context: "Torni Anna: Sofia ha completato tutto il percorso.",
        actions: [
          "Nella fase Incontro con il cliente leggi il riscontro di Giulia e clicca «Avanti».",
          "Clicca «Decisione finale».",
          "In «Esito delle fasi» puoi aprire i «Riscontri inviati» di ogni fase e rileggere le informazioni pratiche raccolte da Giulia nel primo colloquio.",
          "In «Esito» scegli «Assunto», inserisci «RAL (€)» e «Tipo di contratto», poi clicca «Registra la decisione».",
          "Leggi il riepilogo e clicca «Conferma decisione».",
        ],
        doneWhen: "Compare «Decisione registrata». Cliccando «Vai alla candidatura» vedi la storia completa di Sofia dal triage al contratto.",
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
        href: "/dashboard/positions/new",
        actionLabel: "Apri Nuova posizione",
        context:
          "Sei Anna e vuoi aprire una nuova posizione senza compilare il modulo a mano.",
        actions: [
          "Apri l'assistente con il pulsante «Assistente» in alto a destra (oppure Cmd/Ctrl+J).",
          "Clicca Copia nel riquadro qui sotto, incolla il testo nell'assistente e invia. Puoi anche dettarlo a voce.",
          "Guarda i campi del modulo compilarsi ed evidenziarsi. Controllali, ma non salvare.",
        ],
        doneWhen: "Il modulo è compilato e Anna può accettare o annullare le modifiche.",
        highlightText:
          "L'assistente prepara una bozza, ma a salvare è sempre una persona.",
        copyPrompt:
          "Precompila senza salvare una posizione per Backend Engineer senior a Milano, lavoro ibrido, TypeScript e PostgreSQL, progetto ordini",
      },
    ],
  },
];

export const ALL_HR_DEMO_STEPS: DemoStep[] = HR_DEMO_PHASES.flatMap(
  (phase) => phase.steps,
);
