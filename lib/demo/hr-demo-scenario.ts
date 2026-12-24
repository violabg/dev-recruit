import { or } from "@prisma/orm-postgres/orm-client";
import type { Database, DbTransaction } from "../db";
import { countRows } from "@/lib/db-query";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { uploadResumeToR2 } from "@/lib/services/r2-storage";
import { insertEvaluationDemo } from "./evaluation-demo";
import {
  HR_DEMO_DRAFT_PHASE_TECH_ID,
  HR_DEMO_DRAFT_POSITION_ID,
  HR_DEMO_DRAFT_TITLE,
  HR_DEMO_EVALUATION_POSITION_ID,
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_MAIN_TITLE,
  HR_DEMO_SECONDARY_POSITION_ID,
  HR_DEMO_SECONDARY_TITLE,
  NORA_APPLICATION_ID,
  NORA_CANDIDATE_ID,
  SOFIA_APPLICATION_ID,
} from "./scenario-info";
import type { HrDemoHealth } from "./walkthrough";

export type { HrDemoHealth };

export {
  HR_DEMO_DRAFT_POSITION_ID,
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_SECONDARY_POSITION_ID,
};
export const HR_DEMO_POSITION_IDS = [
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_SECONDARY_POSITION_ID,
  HR_DEMO_DRAFT_POSITION_ID,
  HR_DEMO_EVALUATION_POSITION_ID,
] as const;

export const HR_DEMO_EXERCISE_ID = "hr-demo-orders";
const HR_DEMO_QUESTION_ID = "hr-demo-orders-q1";

export const HR_DEMO_SCENARIOS = [
  ["Sofia", "Riva", "triage"],
  ["Pietro", "Villa", "plan"],
  ["Marta", "Neri", "scheduled"],
  ["Diego", "Costa", "feedback"],
  ["Alice", "Serra", "advance"],
  ["Elisa", "Fontana", "decision"],
  ["Matteo", "Landi", "hired"],
] as const;

export const HR_DEMO_CANDIDATE_IDS = [
  ...HR_DEMO_SCENARIOS.map(
    ([firstName]) => `hr-demo-${firstName.toLowerCase()}`,
  ),
  NORA_CANDIDATE_ID,
];

export type HrDemoResetSummary = {
  ownerId: string;
  positions: number;
  candidates: number;
  applications: number;
  removedPositions: number;
  removedCandidates: number;
  hasSofiaResume: boolean;
};

const EXPECTED_APPLICATION_IDS = [
  ...HR_DEMO_SCENARIOS.map(
    ([firstName]) => `hr-demo-app-${firstName.toLowerCase()}`,
  ),
  "hr-demo-app-alice-api",
  NORA_APPLICATION_ID,
] as const;

function makeRelativeDate(base: Date) {
  return (days: number, hour = 10) => {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
}

async function resolveDemoParticipants(db: Database) {
  const participant = async (email: string, actor: "owner" | "interviewer") => {
    const user = await db.orm.public.User.where({
      email: `${email}@example.com`,
      actor,
      banned: false,
    })
      .select("id")
      .first();
    if (!user) {
      throw new Error(
        `Utente demo mancante o disabilitato: ${email}@example.com`,
      );
    }
    return user.id;
  };

  const [ownerId, marco, giulia, luca] = await Promise.all([
    participant("anna.conti", "owner"),
    participant("marco.rossi", "interviewer"),
    participant("giulia.bianchi", "interviewer"),
    participant("luca.ferri", "interviewer"),
  ]);

  return { ownerId, marco, giulia, luca };
}

/** Synthetic CVs bundled in `public/demo`, keyed by demo candidate id. */
const HR_DEMO_RESUMES = {
  "hr-demo-sofia": "DevRecruit-CV-Sofia-Riva-demo.pdf",
  "hr-demo-pietro": "DevRecruit-CV-Pietro-Villa-demo.pdf",
  "hr-demo-marta": "DevRecruit-CV-Marta-Neri-demo.pdf",
  "hr-demo-diego": "DevRecruit-CV-Diego-Costa-demo.pdf",
  "hr-demo-alice": "DevRecruit-CV-Alice-Serra-demo.pdf",
  "hr-demo-elisa": "DevRecruit-CV-Elisa-Fontana-demo.pdf",
  "hr-demo-matteo": "DevRecruit-CV-Matteo-Landi-demo.pdf",
  [NORA_CANDIDATE_ID]: "DevRecruit-CV-Nora-Galli-demo.pdf",
} as const;

type HrDemoResumeUrls = Partial<Record<string, string>>;

function hasR2Config() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME,
  );
}

/**
 * Resolves the R2 URL of each bundled demo CV: reuses the stored URL when
 * `preserveExistingResume` allows it, otherwise uploads the bundled PDF
 * (`pdfPath` overrides Sofia's). A CV that cannot be uploaded stays absent.
 */
async function resolveDemoResumeUrls(
  db: Database,
  options: { pdfPath?: string; preserveExistingResume?: boolean },
): Promise<HrDemoResumeUrls> {
  const entries = await Promise.all(
    Object.entries(HR_DEMO_RESUMES).map(async ([candidateId, fileName]) => {
      const customPdf =
        candidateId === "hr-demo-sofia" ? options.pdfPath : undefined;
      if (options.preserveExistingResume !== false && !customPdf) {
        const existing = await db.orm.public.Candidate.where({
          id: candidateId,
        })
          .select("resumeUrl")
          .first();
        if (existing?.resumeUrl) return [candidateId, existing.resumeUrl];
      }
      if (!hasR2Config()) return [candidateId, undefined];
      try {
        const bytes = customPdf
          ? await readFile(/*turbopackIgnore: true*/ customPdf)
          : await readFile(
              path.join(process.cwd(), "public", "demo", fileName),
            );
        const url = await uploadResumeToR2(
          new File([bytes], fileName, { type: "application/pdf" }),
          candidateId,
        );
        return [candidateId, url];
      } catch {
        return [candidateId, undefined];
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, url]) => url));
}

async function insertHrDemoRecords(
  tx: DbTransaction,
  participants: {
    ownerId: string;
    marco: string;
    giulia: string;
    luca: string;
  },
  resumeUrls: HrDemoResumeUrls,
  baseDate: Date,
) {
  const { ownerId, marco, giulia, luca } = participants;
  const at = makeRelativeDate(baseDate);
  const positionId = HR_DEMO_MAIN_POSITION_ID;

  const phases = [
    {
      name: "Conoscitivo",
      type: "screening",
      panel: [giulia],
      check: "Verificare disponibilità e aspettative",
      question: "Che cosa cerchi nel prossimo progetto?",
    },
    {
      name: "Prova tecnica",
      type: "technical",
      panel: [marco, luca],
      check: "Verificare la gestione degli ordini duplicati",
      question: "Come proveresti il comportamento in caso di timeout?",
    },
    {
      name: "Incontro con il cliente",
      type: "final",
      panel: [giulia],
      check: "Raccogliere il riscontro del referente cliente",
      question:
        "Come spiegheresti al cliente un ritardo nella sincronizzazione?",
    },
  ] as const;

  const terms = {
    expectedCompensation: 48000,
    noticePeriod: "30 giorni",
    workMode: "hybrid",
    location: "Milano",
  };

  await tx.orm.public.Position.create({
    id: positionId,
    ownerId,
    createdBy: ownerId,
    status: "open",
    engagementType: "internal",
    title: HR_DEMO_MAIN_TITLE,
    description:
      "Assunzione interna per un progetto di logistica. Svilupperai API TypeScript e PostgreSQL, curando affidabilità, test e confronto con il team cliente. Lavoro ibrido a Milano. Posizione dimostrativa, non inviare dati reali.",
    experienceLevel: "Senior",
    contractType: "Tempo indeterminato",
    skills: ["TypeScript", "Node.js", "PostgreSQL"],
    softSkills: ["Comunicazione", "Problem solving"],
    createdAt: at(-21),
  });

  for (const [i, phase] of phases.entries()) {
    await tx.orm.public.PositionPhase.create({
      id: `${positionId}-${i}`,
      positionId,
      name: phase.name,
      type: phase.type,
      order: i + 1,
      preparation: (rows) =>
        rows.create({
          interviewers: (rows) =>
            rows.create(phase.panel.map((userId) => ({ userId }))),
          items: (rows) =>
            rows.create(
              [phase.check, phase.question].map((text, j) => ({
                id: `hr-demo-item-${i}-${j}`,
                text,
                origin: "manual" as const,
                order: j + 1,
                kind: j ? ("question" as const) : ("checklist" as const),
              })),
            ),
        }),
    });
  }

  await tx.orm.public.Exercise.create({
    id: HR_DEMO_EXERCISE_ID,
    title: "API ordini · richieste duplicate",
    positionId,
    positionPhaseId: `${positionId}-1`,
    createdBy: ownerId,
    timeLimit: 15,
    exerciseQuestions: (rows) =>
      rows.create([
        {
          order: 1,
          question: (rows) =>
            rows.create({
              id: HR_DEMO_QUESTION_ID,
              createdBy: ownerId,
              type: "code_snippet",
              language: "typescript",
              question:
                "Evita di elaborare due volte lo stesso ordine. Mantieni l’ordine di arrivo e spiega come verifichi il risultato.",
              codeSnippet:
                "function uniqueOrders(ids: string[]): string[] {\n  return ids;\n}",
              sampleSolution: "return Array.from(new Set(ids));",
              keywords: ["Set", "idempotenza"],
            }),
        },
      ]),
  });

  for (const [firstName, lastName, scenario] of HR_DEMO_SCENARIOS) {
    const key = firstName.toLowerCase();
    const candidateId = `hr-demo-${key}`;
    const applicationId = `hr-demo-app-${key}`;
    const triage = scenario === "triage";
    const hired = scenario === "hired";

    await tx.orm.public.Candidate.create({
      id: candidateId,
      firstName,
      lastName,
      email: `hr-demo.${key}@example.com`,
      createdBy: triage ? null : ownerId,
      resumeUrl: resumeUrls[candidateId] ?? null,
      createdAt: at(-16),
    });

    await tx.orm.public.Application.create({
      id: applicationId,
      candidateId,
      positionId,
      createdAt: at(-16),
      stage: triage ? "triage" : hired ? "hired" : "in_phases",
      stageChangedAt: at(hired ? -1 : triage ? -16 : -14),
      ...(!triage && {
        triagedAt: at(-14),
        triagedBy: ownerId,
        practicalInfo: terms,
      }),
      ...(hired && {
        decision: "hired",
        decidedBy: ownerId,
        decidedAt: at(-1),
        candidateNotifiedAt: at(-1, 17),
        decisionSalary: 49000,
        decisionContractType: "Tempo indeterminato",
      }),
    });

    if (triage) continue;

    for (const [i, phase] of phases.entries()) {
      const pending = scenario === "plan";
      const scheduled = scenario === "scheduled" && i === 1;
      const waiting = scenario === "feedback" && i === 1;
      const ready = scenario === "advance" && i === 1;
      const advanced = !(pending || scheduled || waiting || ready);
      const day = -11 + i * 4;
      const applicationPhaseId = `${applicationId}-${i}`;

      await tx.orm.public.ApplicationPhase.create({
        id: applicationPhaseId,
        applicationId,
        positionPhaseId: `${positionId}-${i}`,
        enteredAt: at(day - 2),
        status: pending
          ? "pending"
          : advanced
            ? "advanced"
            : ready
              ? "awaiting_decision"
              : "session_planned",
        ...(advanced && {
          outcome: "advance",
          decidedAt: at(day, 16),
          decidedBy: ownerId,
        }),
      });

      if (pending) break;

      const sessionId = `hr-demo-session-${key}-${i}`;
      await tx.orm.public.PhaseSession.create({
        id: sessionId,
        applicationPhaseId,
        createdBy: ownerId,
        createdAt: at(day - 1),
        durationMinutes: 60,
        scheduledAt: at(scheduled ? 2 : day),
        status: scheduled ? "scheduled" : "completed",
        ...(!scheduled && { startedAt: at(day), endedAt: at(day, 11) }),
        interviewers: (rows) =>
          rows.create(phase.panel.map((userId) => ({ userId }))),
      });

      for (const [index, interviewerId] of scheduled
        ? []
        : phase.panel.entries()) {
        const draft = waiting && interviewerId === luca;
        const notes = [
          "Disponibilità confermata dopo il preavviso. Interesse per il confronto diretto con il cliente.",
          index
            ? "Ha descritto test con richieste concorrenti. Da verificare la gestione dei retry distribuiti."
            : "Ha individuato il rischio di duplicati e proposto una chiave univoca con transazione.",
          "Riscontro del referente cliente, raccolto da Giulia durante la call. La spiegazione dei ritardi è chiara. Richiesto affiancamento iniziale sui processi logistici.",
        ][i];
        await tx.orm.public.SessionFeedback.create({
          sessionId,
          interviewerId,
          createdAt: at(day),
          status: draft ? "draft" : "submitted",
          submittedAt: draft ? null : at(day, 12 + index),
          notes: draft ? null : notes,
          opinion: draft ? null : i === 1 && index ? "unsure" : "yes",
          exerciseOutcome: i === 1 && !draft ? "not_taken" : null,
          ...(i === 0 && { practicalInfo: terms }),
          items: (items) =>
            items.create(
              [phase.check, phase.question].map((text, j) => ({
                source: "phase" as const,
                sourceItemId: `hr-demo-item-${i}-${j}`,
                order: j + 1,
                text,
                kind: j ? ("question" as const) : ("checklist" as const),
                checked: !draft && j === 0,
              })),
            ),
        });
      }

      if (!advanced) break;
    }
  }

  await tx.orm.public.Position.create({
    id: HR_DEMO_SECONDARY_POSITION_ID,
    ownerId,
    createdBy: ownerId,
    status: "open",
    engagementType: "external",
    title: HR_DEMO_SECONDARY_TITLE,
    description:
      "Progetto di sei mesi per integrare i sistemi di magazzino e trasporto. Posizione dimostrativa, non inviare dati reali.",
    experienceLevel: "Senior",
    contractType: "Consulenza",
    skills: ["TypeScript", "REST"],
    softSkills: ["Comunicazione"],
    createdAt: at(-3),
    phases: (rows) =>
      rows.create([
        {
          name: "Analisi tecnica con il cliente",
          type: "technical",
          order: 1,
        },
      ]),
    applications: (rows) =>
      rows.create([
        { id: "hr-demo-app-alice-api", candidateId: "hr-demo-alice" },
      ]),
  });

  // Draft position for Chapter 1 (path setup, AI phase preparation, exercise, publish)
  await tx.orm.public.Position.create({
    id: HR_DEMO_DRAFT_POSITION_ID,
    ownerId,
    createdBy: ownerId,
    status: "draft",
    engagementType: "internal",
    title: HR_DEMO_DRAFT_TITLE,
    description:
      "Sviluppo del nuovo portale clienti in React e TypeScript. Collaborerai con il team backend per integrare le API ordini e curare accessibilità e performance. Posizione dimostrativa in bozza, non inviare dati reali.",
    experienceLevel: "Mid-Level",
    contractType: "Tempo indeterminato",
    skills: ["TypeScript", "React", "Next.js"],
    softSkills: ["Collaborazione", "Attenzione al dettaglio"],
    createdAt: at(-1),
  });

  await tx.orm.public.PositionPhase.create({
    id: `${HR_DEMO_DRAFT_POSITION_ID}-0`,
    positionId: HR_DEMO_DRAFT_POSITION_ID,
    name: "Conoscitivo",
    type: "screening",
    order: 1,
    preparation: (rows) =>
      rows.create({
        interviewers: (rows) => rows.create([{ userId: giulia }]),
        items: (rows) =>
          rows.create([
            {
              id: "hr-demo-draft-item-0-0",
              text: "Verificare esperienza su applicazioni web moderne e motivazione",
              origin: "manual" as const,
              order: 1,
              kind: "checklist",
            },
            {
              id: "hr-demo-draft-item-0-1",
              text: "Qual è il progetto frontend di cui vai più fiero?",
              origin: "manual" as const,
              order: 2,
              kind: "question",
            },
          ]),
      }),
  });

  await tx.orm.public.PositionPhase.create({
    id: HR_DEMO_DRAFT_PHASE_TECH_ID,
    positionId: HR_DEMO_DRAFT_POSITION_ID,
    name: "Colloquio tecnico",
    type: "technical",
    order: 2,
  });

  await insertEvaluationDemo(
    tx,
    participants,
    resumeUrls[NORA_CANDIDATE_ID] ?? null,
    at,
  );
}

/**
 * Seeds the HR demo scenario only when the primary demo position does not
 * exist yet. Used by the idempotent CLI seed script.
 */
export async function seedHrDemoIfMissing(
  db: Database,
  options: { pdfPath?: string; now?: Date } = {},
): Promise<{ created: boolean; ownerId?: string }> {
  const existing = await db.orm.public.Position.where({
    id: HR_DEMO_MAIN_POSITION_ID,
  })
    .select("id")
    .first();
  if (existing) {
    return { created: false };
  }

  const participants = await resolveDemoParticipants(db);
  const resumeUrls = await resolveDemoResumeUrls(db, {
    pdfPath: options.pdfPath,
    preserveExistingResume: false,
  });

  await db.transaction(async (tx) => {
    await insertHrDemoRecords(
      tx,
      participants,
      resumeUrls,
      options.now ?? new Date(),
    );
  });

  return { created: true, ownerId: participants.ownerId };
}

/**
 * Removes the given demo positions with everything under them, their
 * candidates (by id, application or email pattern) that applied nowhere else
 * and the questions only their exercises used.
 */
async function removeDemoRecords(
  tx: DbTransaction,
  positionIds: string[],
  candidates: { ids: string[]; email: string },
) {
  const exerciseQuestions = await tx.orm.public.ExerciseQuestion.where((e) =>
    e.exercise.some((e) => e.positionId.in(positionIds)),
  )
    .select("questionId")
    .all();
  const questionIds = [
    ...new Set(exerciseQuestions.map((row) => row.questionId)),
  ];
  const candidateIds = (
    await tx.orm.public.Candidate.where((c) =>
      or(
        c.id.in(candidates.ids),
        c.applications.some((a) => a.positionId.in(positionIds)),
        c.email.like(candidates.email),
      ),
    )
      .where((c) => c.applications.none((a) => a.positionId.notIn(positionIds)))
      .select("id")
      .all()
  ).map((c) => c.id);

  await tx.orm.public.Evaluation.where((e) =>
    e.positionId.in(positionIds),
  ).deleteAndCount();
  const removedPositions = await tx.orm.public.Position.where((p) =>
    p.id.in(positionIds),
  ).deleteAndCount();
  const removedCandidates = candidateIds.length
    ? await tx.orm.public.Candidate.where((c) =>
        c.id.in(candidateIds),
      ).deleteAndCount()
    : 0;
  if (questionIds.length > 0) {
    await tx.orm.public.Question.where((q) => q.id.in(questionIds))
      .where((q) => q.exerciseQuestions.none())
      .deleteAndCount();
  }
  return { removedPositions, removedCandidates };
}

/**
 * Resets only the chapter on the exercise and its AI scoring: the other demo
 * positions and candidates keep the state of the demo in progress.
 */
export async function resetEvaluationDemo(
  db: Database,
  now: Date = new Date(),
): Promise<void> {
  const participants = await resolveDemoParticipants(db);
  const positionIds = [HR_DEMO_EVALUATION_POSITION_ID];
  const resumeUrls = await resolveDemoResumeUrls(db, {});
  await db.transaction(async (tx) => {
    await removeDemoRecords(tx, positionIds, {
      ids: [NORA_CANDIDATE_ID],
      email: "hr-demo.nora@example.com",
    });
    await insertEvaluationDemo(
      tx,
      participants,
      resumeUrls[NORA_CANDIDATE_ID] ?? null,
      makeRelativeDate(now),
    );
  });
}

/**
 * Scoped reset of the HR demo scenario. Removes only the HR demo positions,
 * applications attached to them, demo-only candidates (including synthetic
 * submissions added during a demo), evaluations tied to the demo positions,
 * and unshared questions created for the demo exercises — never touching
 * unrelated positions, candidates, or users — then re-creates the clean state.
 */
export async function resetHrDemoScenario(
  db: Database,
  options: { pdfPath?: string; now?: Date } = {},
): Promise<HrDemoResetSummary> {
  const participants = await resolveDemoParticipants(db);
  const resumeUrls = await resolveDemoResumeUrls(db, {
    pdfPath: options.pdfPath,
    preserveExistingResume: true,
  });

  const positionIds = [...HR_DEMO_POSITION_IDS];

  const counts = await db.transaction(async (tx) => {
    const removed = await removeDemoRecords(tx, positionIds, {
      ids: HR_DEMO_CANDIDATE_IDS,
      email: "hr-demo.%@example.com",
    });

    await insertHrDemoRecords(
      tx,
      participants,
      resumeUrls,
      options.now ?? new Date(),
    );

    return removed;
  });

  return {
    ownerId: participants.ownerId,
    positions: HR_DEMO_POSITION_IDS.length,
    candidates: HR_DEMO_CANDIDATE_IDS.length,
    applications: EXPECTED_APPLICATION_IDS.length,
    removedPositions: counts.removedPositions,
    removedCandidates: counts.removedCandidates,
    hasSofiaResume: Boolean(resumeUrls["hr-demo-sofia"]),
  };
}

/**
 * Inspects whether the HR demo scenario is clean and ready for a fresh demo,
 * missing, or left modified/stale from an earlier run.
 */
export async function inspectHrDemoState(
  db: Database,
  now: Date = new Date(),
): Promise<HrDemoHealth> {
  const positionIds = [...HR_DEMO_POSITION_IDS];

  const [positions, applications, extraCandidates, evaluationCount] =
    await Promise.all([
      db.orm.public.Position.where((p) => p.id.in(positionIds))
        .select("id", "status")
        .include("phases", (p) =>
          p
            .select("id")
            .include("exercises", (e) => e.count())
            .include("preparation", (p) =>
              p
                .select("id")
                .include("items", (p) => p.count())
                .include("interviewers", (p) => p.count()),
            ),
        )
        .all(),
      db.orm.public.Application.where((a) => a.positionId.in(positionIds))
        .select("id", "stage", "decision")
        .include("phases", (p) =>
          p.select("id", "status").include("sessions", (s) =>
            s
              .select("id", "status", "scheduledAt")
              .include("exerciseAttempt", (e) => e.select("id"))
              .include("feedbacks", (s) => s.select("status")),
          ),
        )
        .all(),
      countRows(
        db.orm.public.Candidate.where((c) =>
          c.id.notIn(HR_DEMO_CANDIDATE_IDS),
        ).where((c) =>
          or(
            c.applications.some((a) => a.positionId.in(positionIds)),
            c.email.like("hr-demo.%@example.com"),
          ),
        ),
      ),
      countRows(
        db.orm.public.Evaluation.where((e) => e.positionId.in(positionIds)),
      ),
    ]);

  if (positions.length < HR_DEMO_POSITION_IDS.length) {
    return {
      state: "missing",
      reasons: [
        "Una o più posizioni Demo HR mancano dal database (usa Ripristina per caricare lo scenario aggiornato).",
      ],
    };
  }

  const reasons: string[] = [];

  for (const pos of positions) {
    if (pos.id === HR_DEMO_DRAFT_POSITION_ID) {
      if (pos.status !== "draft") {
        reasons.push(
          "La posizione in bozza del Capitolo 1 (Frontend Engineer) è già stata pubblicata o chiusa.",
        );
      }
      const phases = pos.phases ?? [];
      const techPhase = phases.find(
        (p) => p.id === HR_DEMO_DRAFT_PHASE_TECH_ID,
      );
      if (
        phases.length !== 2 ||
        (techPhase?.exercises ?? 0) > 0 ||
        (techPhase?.preparation?.items ?? 0) > 0 ||
        (techPhase?.preparation?.interviewers ?? 0) > 0
      ) {
        reasons.push(
          "Il percorso o la fase tecnica della posizione in bozza sono stati già modificati.",
        );
      }
    } else if (pos.status !== "open") {
      reasons.push(
        "Una posizione Demo HR aperta non è più nello stato Aperta.",
      );
    }
  }

  const expectedAppSet = new Set<string>(EXPECTED_APPLICATION_IDS);
  const appById = new Map(applications.map((app) => [app.id, app]));
  const extraApps = applications.filter((app) => !expectedAppSet.has(app.id));
  if (extraApps.length > 0) {
    reasons.push(
      extraApps.length === 1
        ? "È presente 1 candidatura aggiuntiva inserita in una prova precedente."
        : `Sono presenti ${extraApps.length} candidature aggiuntive inserite in una prova precedente.`,
    );
  }

  if (extraCandidates > 0 && extraApps.length === 0) {
    reasons.push(
      extraCandidates === 1
        ? "È presente 1 candidato demo aggiuntivo creato manualmente."
        : `Sono presenti ${extraCandidates} candidati demo aggiuntivi creati manualmente.`,
    );
  }

  const missingApps = EXPECTED_APPLICATION_IDS.filter((id) => !appById.has(id));
  if (missingApps.length > 0) {
    reasons.push("Mancano una o più candidature di esempio dello scenario.");
  }

  if (evaluationCount > 0) {
    reasons.push(
      evaluationCount === 1
        ? "È presente 1 valutazione AI salvata durante una prova precedente."
        : `Sono presenti ${evaluationCount} valutazioni AI salvate durante una prova precedente.`,
    );
  }

  const sofia = appById.get(SOFIA_APPLICATION_ID);
  if (sofia && sofia.stage !== "triage") {
    reasons.push("Sofia Riva non è più in triage.");
  }

  const pietro = appById.get("hr-demo-app-pietro");
  const pietroPhase0 = pietro?.phases.find(
    (p) => p.id === "hr-demo-app-pietro-0",
  );
  if (
    pietro &&
    (pietro.stage !== "in_phases" ||
      pietroPhase0?.status !== "pending" ||
      (pietroPhase0?.sessions.length ?? 0) > 0)
  ) {
    reasons.push(
      "Pietro Villa ha già una sessione pianificata o stato modificato.",
    );
  }

  let pastAppointment = false;
  const marta = appById.get("hr-demo-app-marta");
  const martaSession = marta?.phases
    .flatMap((p) => p.sessions)
    .find((s) => s.id === "hr-demo-session-marta-1");
  if (marta) {
    if (
      marta.stage !== "in_phases" ||
      !martaSession ||
      martaSession.status !== "scheduled" ||
      martaSession.feedbacks.length > 0 ||
      martaSession.exerciseAttempt !== null
    ) {
      reasons.push(
        "La sessione tecnica di Marta Neri è già stata avviata o modificata.",
      );
    } else if (martaSession.scheduledAt.getTime() < now.getTime()) {
      pastAppointment = true;
    }
  }

  const diego = appById.get("hr-demo-app-diego");
  const diegoSession = diego?.phases
    .flatMap((p) => p.sessions)
    .find((s) => s.id === "hr-demo-session-diego-1");
  const diegoDrafts =
    diegoSession?.feedbacks.filter((f) => f.status === "draft").length ?? 0;
  const diegoSubmitted =
    diegoSession?.feedbacks.filter((f) => f.status === "submitted").length ?? 0;
  if (
    diego &&
    (diego.stage !== "in_phases" || diegoDrafts !== 1 || diegoSubmitted !== 1)
  ) {
    reasons.push(
      "I riscontri di Diego Costa non mostrano più il blocco previsto (bozza di Luca).",
    );
  }

  const alice = appById.get("hr-demo-app-alice");
  const alicePhase1 = alice?.phases.find((p) => p.id === "hr-demo-app-alice-1");
  const aliceApi = appById.get("hr-demo-app-alice-api");
  if (
    (alice &&
      (alice.stage !== "in_phases" ||
        alicePhase1?.status !== "awaiting_decision")) ||
    (aliceApi && aliceApi.stage !== "triage")
  ) {
    reasons.push(
      "Lo stato di Alice Serra è stato modificato rispetto alla partenza.",
    );
  }

  const elisa = appById.get("hr-demo-app-elisa");
  if (elisa && (elisa.stage !== "in_phases" || elisa.decision !== null)) {
    reasons.push(
      "Per Elisa Fontana è già stata registrata la decisione finale.",
    );
  }

  const matteo = appById.get("hr-demo-app-matteo");
  if (matteo && matteo.stage !== "hired") {
    reasons.push("Lo stato concluso di Matteo Landi è stato modificato.");
  }

  const nora = appById.get(NORA_APPLICATION_ID);
  if (
    nora &&
    nora.phases.flatMap((p) => p.sessions).some((s) => s.status !== "scheduled")
  ) {
    reasons.push(
      "La sessione di Nora Galli (Cap. 5) è già stata avviata. Puoi ripristinare solo quel capitolo.",
    );
  }

  // Marta is background data. Her appointment alone never requires a reset.
  if (pastAppointment && reasons.length === 0) {
    return {
      state: "clean",
      reasons: [],
      notice:
        "La sessione di Marta Neri è passata. Puoi seguire Sofia senza ripristinare i dati.",
    };
  }
  if (pastAppointment) reasons.push("La sessione di Marta Neri è passata.");

  return {
    state: reasons.length === 0 ? "clean" : "dirty",
    reasons,
  };
}
