import type { ActorType } from "@/lib/prisma/client";

/**
 * The home queues per actor. The owner sees the work of the positions they
 * are responsible for; the interviewer sees their panels. Titles are shared by
 * the summary, the stops and the skeleton.
 */
export const QUEUE_TITLES = {
  triage: "CV da valutare",
  readyForDecision: "Pronte per avanti/stop",
  withoutSession: "Senza sessione",
  phasesToPrepare: "Fasi da preparare",
  finalDecisions: "Decisioni finali",
  candidatesToNotify: "Candidati da avvisare",
  resumesToReview: "Nuovi CV ricevuti",
  waitingForFeedback: "In attesa di riscontri",
  upcomingSessions: "Sessioni in arrivo",
  feedbackToWrite: "Riscontri da scrivere",
} as const;

export type QueueKey = keyof typeof QUEUE_TITLES;

export const QUEUE_ANCHOR: Record<QueueKey, string> = {
  triage: "coda-triage",
  readyForDecision: "coda-avanti-stop",
  withoutSession: "coda-senza-sessione",
  phasesToPrepare: "coda-fasi",
  finalDecisions: "coda-decisioni",
  candidatesToNotify: "coda-da-avvisare",
  resumesToReview: "coda-nuovi-cv",
  waitingForFeedback: "coda-in-attesa-riscontri",
  upcomingSessions: "coda-sessioni",
  feedbackToWrite: "coda-riscontri",
};

/** Short explanation of each queue, shown in a contextual tooltip. */
export const QUEUE_HELP: Record<QueueKey, string> = {
  triage:
    "Nuove candidature in triage: leggi il CV (e la sintesi AI) e scegli se portarle in selezione o scartarle.",
  readyForDecision:
    "Tutti gli intervistatori hanno inviato i riscontri della sessione: decidi se passare alla fase successiva o fermare il candidato.",
  withoutSession:
    "Candidati entrati in una fase ma ancora senza colloquio pianificato.",
  phasesToPrepare:
    "Fasi a cui manca la checklist o almeno un intervistatore predefinito.",
  finalDecisions:
    "Candidati che hanno superato l'ultima fase: registra l'esito finale (assunto/ingaggiato o scartato).",
  candidatesToNotify:
    "Candidature chiuse il cui candidato non sa ancora com'è andata. L'app non invia email: scrivigli e segnalo come avvisato.",
  resumesToReview:
    "Persone già in archivio che si sono candidate di nuovo con un altro CV: guardalo e scegli se usarlo al posto di quello attuale.",
  waitingForFeedback:
    "Sessioni già concluse sulle tue posizioni in cui manca ancora almeno un riscontro: finché non arriva, la fase non può avanzare.",
  upcomingSessions:
    "I tuoi colloqui in corso e pianificati, dai più vicini in poi. Apri una sessione per rivedere il materiale o avviare la modalità live.",
  feedbackToWrite:
    "Sessioni già concluse in cui manca ancora il tuo riscontro: finché non lo invii il responsabile non può decidere.",
};

const OWNER_QUEUES: readonly QueueKey[] = [
  "triage",
  "readyForDecision",
  "withoutSession",
  "phasesToPrepare",
  "finalDecisions",
];

const INTERVIEWER_QUEUES: readonly QueueKey[] = [
  "phasesToPrepare",
  "feedbackToWrite",
  "upcomingSessions",
];

/** The queues of an actor, in board order */
export function queuesForActor(
  actor: ActorType,
  data?: {
    candidatesToNotify?: readonly unknown[];
    resumesToReview?: readonly unknown[];
    waitingForFeedback?: readonly unknown[];
    upcomingSessions: readonly unknown[];
    feedbackToWrite: readonly unknown[];
  },
): readonly QueueKey[] {
  if (actor === "interviewer") return INTERVIEWER_QUEUES;

  const queues: QueueKey[] = [...OWNER_QUEUES];
  if (data?.candidatesToNotify?.length) queues.push("candidatesToNotify");
  if (data?.resumesToReview?.length) queues.push("resumesToReview");
  if (data?.waitingForFeedback && data.waitingForFeedback.length > 0) {
    queues.push("waitingForFeedback");
  }
  if (data && data.feedbackToWrite.length > 0) {
    queues.push("feedbackToWrite");
  }
  if (data && data.upcomingSessions.length > 0) {
    queues.push("upcomingSessions");
  }
  return queues;
}
