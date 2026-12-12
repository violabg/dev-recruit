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
  luca: {
    email: "luca.ferri@example.com",
    name: "Luca Ferri",
    roleLabel: "Intervistatore",
    tone: "interviewer",
  },
} as const satisfies Record<string, DemoPersona>;

export type DemoStep = {
  id: string;
  title: string;
  persona: DemoPersona | null;
  href: string;
  actionLabel: string;
  secondaryLink?: { href: string; label: string };
  doText: string;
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

export const HR_DEMO_PHASES: DemoPhaseGroup[] = [
  {
    id: "ingresso",
    badge: "Fase 1",
    title: "Ingresso candidature",
    duration: "2 min",
    steps: [
      {
        id: "public-apply",
        title: "Candidatura pubblica",
        persona: null,
        href: "/recruiting/positions/hr-demo-backend",
        actionLabel: "Apri annuncio pubblico",
        doText:
          "Compila nome e allega un file di prova, clicca «Aggiungi altre posizioni» e torna al form.",
        highlightText:
          "I dati inseriti e l'allegato restano intatti durante la scelta delle posizioni. Puoi inviare o fermarti prima dell'invio.",
      },
      {
        id: "manual-candidate",
        title: "Inserimento manuale (CV da email)",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/candidates/new",
        actionLabel: "Apri Nuovo candidato",
        doText:
          "Mostra il form per registrare un candidato arrivato via email o referral (puoi usare il file Word di Irene Moretti nei materiali qui sopra).",
        highlightText:
          "Il selettore utente nell'header simula le persone del POC: Anna gestisce posizione, triage e decisioni.",
      },
    ],
  },
  {
    id: "triage",
    badge: "Fase 2",
    title: "Triage e pianificazione",
    duration: "2 min",
    steps: [
      {
        id: "position-overview",
        title: "Panoramica della posizione",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/positions/hr-demo-backend",
        actionLabel: "Apri Backend Engineer",
        doText:
          "Scorri le 3 fasi configurate (Conoscitivo, Prova tecnica, Incontro con il cliente) e la lista delle candidature.",
        highlightText:
          "Ogni posizione definisce il proprio percorso personalizzabile e mostra subito chi richiede un'azione.",
      },
      {
        id: "sofia-triage",
        title: "Triage CV e analisi AI · Sofia Riva",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-sofia",
        actionLabel: "Apri Sofia Riva",
        doText:
          "Apri il PDF allegato di Sofia e, se i servizi AI sono attivi, avvia la sintesi AI del CV.",
        highlightText:
          "Il punteggio è espresso in decimi e la valutazione resta solo di supporto: l'ammissione in selezione è sempre una scelta umana.",
      },
      {
        id: "pietro-schedule",
        title: "Pianificazione colloquio · Pietro Villa",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-pietro",
        actionLabel: "Apri Pietro Villa",
        doText:
          "Mostra lo stato «Da pianificare» sul Conoscitivo e il pulsante per fissare la sessione con gli intervistatori già predisposti dalla fase.",
        highlightText:
          "Il pannello eredita checklist, domande e intervistatori configurati sulla fase.",
      },
    ],
  },
  {
    id: "colloquio",
    badge: "Fase 3",
    title: "Colloquio tecnico e riscontri",
    duration: "3 min",
    steps: [
      {
        id: "marta-live",
        title: "Sessione live e prova tecnica · Marta Neri",
        persona: DEMO_PERSONAS.marco,
        href: "/dashboard/sessions/hr-demo-session-marta-1",
        actionLabel: "Apri sessione di Marta",
        doText:
          "Osserva la vista dedicata all'intervistatore: checklist di fase, prova TypeScript facoltativa e domande personalizzate proposte dall'AI a partire dal CV di Marta (allegato, con lacune su retry e sistemi distribuiti).",
        highlightText:
          "L'intervistatore vede solo le proprie sessioni e gli strumenti utili al colloquio, senza il rumore gestionale del responsabile.",
      },
      {
        id: "diego-feedback",
        title: "Riscontro mancante · Diego Costa",
        persona: DEMO_PERSONAS.luca,
        href: "/dashboard/applications/hr-demo-app-diego",
        actionLabel: "Apri Diego Costa",
        doText:
          "Luca ha una bozza privata ancora non inviata, mentre Marco ha già chiuso il suo riscontro. Chiedi a HR di individuare il blocco.",
        highlightText:
          "Ogni intervistatore compila il proprio riscontro in modo indipendente e non vede quelli altrui finché non invia il proprio.",
      },
    ],
  },
  {
    id: "decisione",
    badge: "Fase 4",
    title: "Avanzamento e decisione finale",
    duration: "3 min",
    steps: [
      {
        id: "alice-advance",
        title: "Avanzamento fase e doppia posizione · Alice Serra",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-alice",
        actionLabel: "Apri Alice Serra",
        secondaryLink: {
          href: "/dashboard/applications/hr-demo-app-alice-api",
          label: "Seconda posizione (Consulente API)",
        },
        doText:
          "Mostra i riscontri completi pronti per «Avanti» o «Stop» e la segnalazione dell'altra candidatura attiva di Alice.",
        highlightText:
          "Il team vede subito se la stessa persona è in valutazione su più progetti consulenziali.",
      },
      {
        id: "elisa-decision",
        title: "Decisione finale con cliente · Elisa Fontana",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-elisa/decision",
        actionLabel: "Apri decisione Elisa",
        doText:
          "Confronta i riscontri tecnici, il commento del referente cliente raccolto da Giulia e le aspettative economiche; apri il riepilogo di conferma.",
        highlightText:
          "Tutte le evidenze originali e i dati pratici sono riuniti nella schermata di decisione prima della conferma esplicita.",
      },
      {
        id: "matteo-hired",
        title: "Selezione conclusa · Matteo Landi",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/applications/hr-demo-app-matteo",
        actionLabel: "Apri Matteo Landi",
        doText:
          "Mostra lo storico verticale completo di una candidatura già chiusa con assunzione registrata.",
        highlightText:
          "Tracciabilità completa dalla candidatura fino a condizioni economiche e contratto.",
      },
    ],
  },
  {
    id: "assistente",
    badge: "Bonus AI",
    title: "Assistente AI in anteprima",
    duration: "2 min",
    steps: [
      {
        id: "assistant-draft",
        title: "Bozza posizione con controllo umano",
        persona: DEMO_PERSONAS.anna,
        href: "/dashboard/positions/new",
        actionLabel: "Apri Nuova posizione",
        doText:
          "Apri «Assistente» in alto a destra (o Cmd/Ctrl+J), incolla il prompt qui sotto e invia senza salvare il form.",
        highlightText:
          "L'assistente compila i campi in anteprima evidenziandoli; Anna può accettare o annullare in un clic, e la dettatura vocale resta modificabile.",
        copyPrompt:
          "Precompila senza salvare una posizione per Backend Engineer senior a Milano, lavoro ibrido, TypeScript e PostgreSQL, progetto ordini",
      },
    ],
  },
];

export const ALL_HR_DEMO_STEPS: DemoStep[] = HR_DEMO_PHASES.flatMap(
  (phase) => phase.steps,
);
