/**
 * Data of the demo chapter on the exercise and its AI scoring: one position,
 * one candidate with a session ready to start, one exercise with a question
 * per category (Codebase excluded, it has no answer to score) and the answers
 * the guide gives in the candidate's place, some good and some not.
 */
import type { Database, DbTransaction } from "../db";
import type { JsonValue } from "../db-types";
import {
  completeExerciseAttempt,
  startExerciseAttempt,
  submitExerciseAnswer,
} from "@/lib/services/exercise-attempts";
import { UserError } from "@/lib/services/user-error";
import {
  HR_DEMO_EVALUATION_POSITION_ID,
  HR_DEMO_EVALUATION_TITLE,
  NORA_APPLICATION_ID,
  NORA_CANDIDATE_ID,
  NORA_SESSION_ID,
} from "./scenario-info";

const positionId = HR_DEMO_EVALUATION_POSITION_ID;

const QUESTIONS = [
  {
    id: `${positionId}-q1`,
    type: "multiple_choice" as const,
    question:
      "Una lista di ordini in React deve restare stabile quando le righe si riordinano. Che cosa usi come key?",
    options: [
      "L’indice della riga nell’array",
      "L’identificativo dell’ordine",
      "Un numero casuale a ogni render",
      "Il nome del cliente",
    ],
    correctAnswer: 1,
    explanation:
      "L’identificativo è unico e non cambia con la posizione: React riconosce la riga e ne conserva lo stato.",
    answer: "1",
  },
  {
    id: `${positionId}-q2`,
    type: "open_question" as const,
    question:
      "Il cliente dice che la pagina degli ordini è lenta. Come trovi la causa prima di cambiare il codice?",
    keywords: ["misurare", "rete", "query", "indice", "confronto prima e dopo"],
    sampleAnswer:
      "Riproduco il problema con dati simili a quelli reali e lo misuro. Con gli strumenti del browser distinguo rete, server e rendering. Se è lento il server guardo i tempi delle query con EXPLAIN ANALYZE e cerco indici mancanti o query ripetute. Cambio una cosa alla volta e confronto con la misura iniziale.",
    answer:
      "Prima riproduco la lentezza con una quantità di ordini simile a quella del cliente e segno i tempi di partenza. Nel pannello Rete del browser guardo se il tempo va nella risposta del server, nel peso dei dati o nel rendering; per quest’ultimo uso il profiler di React. Se è il server, controllo nei log quante query partono per una sola pagina e lancio EXPLAIN ANALYZE su quella più lenta, per vedere se manca un indice o se c’è una query ripetuta per ogni riga. Poi cambio una cosa alla volta e rimisuro con gli stessi dati, così so quale modifica ha avuto effetto. Alla fine lascio un controllo sui tempi, per accorgermi se torna lenta.",
  },
  {
    id: `${positionId}-q3`,
    type: "code_snippet" as const,
    language: "typescript",
    question:
      "La funzione deve restituire il totale degli ordini pagati, con lo sconto in percentuale di ogni ordine. Completala. L’elenco può essere vuoto.",
    codeSnippet:
      'type Order = { amount: number; discount: number; status: "paid" | "open" };\n\nfunction paidTotal(orders: Order[]): number {\n  // da completare\n}',
    sampleSolution:
      'function paidTotal(orders: Order[]): number {\n  return orders\n    .filter((order) => order.status === "paid")\n    .reduce((sum, order) => sum + order.amount * (1 - order.discount / 100), 0);\n}',
    keywords: ["filter", "reduce", "valore iniziale", "percentuale"],
    // Two mistakes: the discount is taken as euros and an empty list throws
    answer: {
      code: 'function paidTotal(orders: Order[]): number {\n  return orders\n    .filter((order) => order.status === "paid")\n    .map((order) => order.amount - order.discount)\n    .reduce((sum, value) => sum + value);\n}',
    },
  },
  {
    id: `${positionId}-q4`,
    type: "behavioral_scenario" as const,
    question:
      "A due giorni dalla consegna capisci che una funzione promessa al cliente non sarà pronta. Che cosa fai?",
    keywords: ["avvisare subito", "alternative", "priorità", "piano"],
    sampleAnswer:
      "Avviso subito il responsabile e il cliente con i fatti: che cosa manca, perché e quanto tempo serve. Propongo alternative, per esempio consegnare la parte più utile e il resto con una data. Concordo la priorità e dopo la consegna cerco la causa del ritardo.",
    answer:
      "Lavorerei di più per cercare di finire in tempo. Se poi non ci riesco lo dico al cliente il giorno della consegna.",
  },
];

/** Creates the chapter's records, on a database without them. */
export async function insertEvaluationDemo(
  tx: DbTransaction,
  people: { ownerId: string; marco: string; giulia: string },
  resumeUrl: string | null,
  at: (days: number, hour?: number) => Date,
) {
  const { ownerId, marco, giulia } = people;

  await tx.orm.public.Position.create({
    id: positionId,
    ownerId,
    createdBy: ownerId,
    status: "open",
    engagementType: "internal",
    title: HR_DEMO_EVALUATION_TITLE,
    description:
      "Sviluppo dell’area clienti in React e Node.js, dalla pagina degli ordini alle API. Posizione dimostrativa, non inviare dati reali.",
    experienceLevel: "Mid-Level",
    contractType: "Tempo indeterminato",
    skills: ["TypeScript", "React", "PostgreSQL"],
    softSkills: ["Comunicazione"],
    createdAt: at(-10),
  });

  const items = [
    {
      id: `${positionId}-item-0`,
      text: "Farsi spiegare una scelta dell’esercizio",
      kind: "checklist" as const,
    },
    {
      id: `${positionId}-item-1`,
      text: "Quale risposta cambieresti con più tempo?",
      kind: "question" as const,
    },
  ];
  await tx.orm.public.PositionPhase.create({
    id: `${positionId}-0`,
    positionId,
    name: "Prova tecnica",
    type: "technical",
    order: 1,
    preparation: (rows) =>
      rows.create({
        interviewers: (rows) => rows.create([{ userId: marco }]),
        items: (rows) =>
          rows.create(
            items.map((item, i) => ({
              ...item,
              origin: "manual" as const,
              order: i + 1,
            })),
          ),
      }),
  });
  await tx.orm.public.PositionPhase.create({
    id: `${positionId}-1`,
    positionId,
    name: "Incontro finale",
    type: "final",
    order: 2,
    preparation: (rows) =>
      rows.create({
        interviewers: (rows) => rows.create([{ userId: giulia }]),
        items: (rows) =>
          rows.create([
            {
              id: `${positionId}-item-2`,
              text: "Verificare disponibilità e aspettative",
              kind: "checklist" as const,
              origin: "manual" as const,
              order: 1,
            },
          ]),
      }),
  });

  for (const { answer: _, ...question } of QUESTIONS) {
    await tx.orm.public.Question.create({
      options: [],
      keywords: [],
      ...question,
      createdBy: ownerId,
    });
  }
  await tx.orm.public.Exercise.create({
    id: `${positionId}-exercise`,
    title: "Area clienti · quattro domande",
    positionId,
    positionPhaseId: `${positionId}-0`,
    createdBy: ownerId,
    timeLimit: 20,
    exerciseQuestions: (rows) =>
      rows.create(
        QUESTIONS.map(({ id }, i) => ({ order: i + 1, questionId: id })),
      ),
  });

  await tx.orm.public.Candidate.create({
    id: NORA_CANDIDATE_ID,
    firstName: "Nora",
    lastName: "Galli",
    email: "hr-demo.nora@example.com",
    createdBy: ownerId,
    resumeUrl,
    createdAt: at(-8),
  });
  await tx.orm.public.Application.create({
    id: NORA_APPLICATION_ID,
    candidateId: NORA_CANDIDATE_ID,
    positionId,
    createdAt: at(-8),
    stage: "in_phases",
    stageChangedAt: at(-6),
    triagedAt: at(-6),
    triagedBy: ownerId,
  });
  await tx.orm.public.ApplicationPhase.create({
    id: `${NORA_APPLICATION_ID}-0`,
    applicationId: NORA_APPLICATION_ID,
    positionPhaseId: `${positionId}-0`,
    enteredAt: at(-6),
    status: "session_planned",
  });
  await tx.orm.public.PhaseSession.create({
    id: NORA_SESSION_ID,
    applicationPhaseId: `${NORA_APPLICATION_ID}-0`,
    createdBy: ownerId,
    createdAt: at(-5),
    durationMinutes: 60,
    scheduledAt: at(1),
    status: "scheduled",
    interviewers: (rows) => rows.create([{ userId: marco }]),
  });
}

/** The candidate's token of the chapter's session, once Marco opened the exercise. */
export async function evaluationDemoToken(db: Database): Promise<string> {
  const attempt = await db.orm.public.ExerciseAttempt.where({
    phaseSessionId: NORA_SESSION_ID,
  })
    .select("token")
    .first();
  if (!attempt) {
    throw new UserError(
      "Prima inizia la sessione di Nora Galli e clicca «Apri esercizio».",
    );
  }
  return attempt.token;
}

/** Answers and delivers the exercise as the candidate would, with the prepared answers. */
export async function answerEvaluationDemo(
  db: Database,
): Promise<{ exerciseAttemptId: string }> {
  const token = await evaluationDemoToken(db);
  await startExerciseAttempt(token);
  let exerciseAttemptId = "";
  for (const { id, answer } of QUESTIONS) {
    ({ exerciseAttemptId } = await submitExerciseAnswer(
      token,
      id,
      answer satisfies JsonValue,
    ));
  }
  await completeExerciseAttempt(token);
  return { exerciseAttemptId };
}
