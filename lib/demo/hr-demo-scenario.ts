import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@/lib/prisma/client";
import { uploadResumeToR2 } from "@/lib/services/r2-storage";
import {
  HR_DEMO_DRAFT_PHASE_TECH_ID,
  HR_DEMO_DRAFT_POSITION_ID,
  HR_DEMO_DRAFT_TITLE,
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_MAIN_TITLE,
  HR_DEMO_SECONDARY_POSITION_ID,
  HR_DEMO_SECONDARY_TITLE,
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
] as const;

export const HR_DEMO_EXERCISE_ID = "hr-demo-orders";
export const HR_DEMO_QUESTION_ID = "hr-demo-orders-q1";
export const HR_DEMO_OWNER_EMAIL = "anna.conti@example.com";

export const HR_DEMO_SCENARIOS = [
  ["Sofia", "Riva", "triage"],
  ["Pietro", "Villa", "plan"],
  ["Marta", "Neri", "scheduled"],
  ["Diego", "Costa", "feedback"],
  ["Alice", "Serra", "advance"],
  ["Elisa", "Fontana", "decision"],
  ["Matteo", "Landi", "hired"],
] as const;

export const HR_DEMO_CANDIDATE_IDS = HR_DEMO_SCENARIOS.map(
  ([firstName]) => `hr-demo-${firstName.toLowerCase()}`,
);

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
] as const;

type DbClient = Pick<
  PrismaClient,
  | "user"
  | "candidate"
  | "position"
  | "application"
  | "evaluation"
  | "$transaction"
>;

function makeRelativeDate(base: Date) {
  return (days: number, hour = 10) => {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
}

async function resolveDemoParticipants(db: DbClient) {
  const participant = async (email: string, actor: "owner" | "interviewer") => {
    const user = await db.user.findFirst({
      where: { email: `${email}@example.com`, actor, banned: false },
      select: { id: true },
    });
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
  db: DbClient,
  options: { pdfPath?: string; preserveExistingResume?: boolean },
): Promise<HrDemoResumeUrls> {
  const entries = await Promise.all(
    Object.entries(HR_DEMO_RESUMES).map(async ([candidateId, fileName]) => {
      const customPdf =
        candidateId === "hr-demo-sofia" ? options.pdfPath : undefined;
      if (options.preserveExistingResume !== false && !customPdf) {
        const existing = await db.candidate.findUnique({
          where: { id: candidateId },
          select: { resumeUrl: true },
        });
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
  tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0],
  participants: { ownerId: string; marco: string; giulia: string; luca: string },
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

  await tx.position.create({
    data: {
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
    },
  });

  for (const [i, phase] of phases.entries()) {
    await tx.positionPhase.create({
      data: {
        id: `${positionId}-${i}`,
        positionId,
        name: phase.name,
        type: phase.type,
        order: i + 1,
        preparation: {
          create: {
            interviewers: {
              create: phase.panel.map((userId) => ({ userId })),
            },
            items: {
              create: [phase.check, phase.question].map((text, j) => ({
                id: `hr-demo-item-${i}-${j}`,
                text,
                origin: "manual",
                order: j + 1,
                kind: j ? "question" : "checklist",
              })),
            },
          },
        },
      },
    });
  }

  await tx.exercise.create({
    data: {
      id: HR_DEMO_EXERCISE_ID,
      title: "API ordini · richieste duplicate",
      positionId,
      positionPhaseId: `${positionId}-1`,
      createdBy: ownerId,
      timeLimit: 15,
      exerciseQuestions: {
        create: [
          {
            order: 1,
            question: {
              create: {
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
              },
            },
          },
        ],
      },
    },
  });

  for (const [firstName, lastName, scenario] of HR_DEMO_SCENARIOS) {
    const key = firstName.toLowerCase();
    const candidateId = `hr-demo-${key}`;
    const applicationId = `hr-demo-app-${key}`;
    const triage = scenario === "triage";
    const hired = scenario === "hired";

    await tx.candidate.create({
      data: {
        id: candidateId,
        firstName,
        lastName,
        email: `hr-demo.${key}@example.com`,
        createdBy: triage ? null : ownerId,
        resumeUrl: resumeUrls[candidateId] ?? null,
        createdAt: at(-16),
      },
    });

    await tx.application.create({
      data: {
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
          decisionSalary: 49000,
          decisionContractType: "Tempo indeterminato",
        }),
      },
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

      await tx.applicationPhase.create({
        data: {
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
        },
      });

      if (pending) break;

      await tx.phaseSession.create({
        data: {
          id: `hr-demo-session-${key}-${i}`,
          applicationPhaseId,
          createdBy: ownerId,
          createdAt: at(day - 1),
          durationMinutes: 60,
          scheduledAt: at(scheduled ? 2 : day),
          status: scheduled ? "scheduled" : "completed",
          ...(!scheduled && { startedAt: at(day), endedAt: at(day, 11) }),
          interviewers: {
            create: phase.panel.map((userId) => ({ userId })),
          },
          feedbacks: {
            create: scheduled
              ? []
              : phase.panel.map((interviewerId, index) => {
                  const draft = waiting && interviewerId === luca;
                  const notes = [
                    "Disponibilità confermata dopo il preavviso. Interesse per il confronto diretto con il cliente.",
                    index
                      ? "Ha descritto test con richieste concorrenti. Da verificare la gestione dei retry distribuiti."
                      : "Ha individuato il rischio di duplicati e proposto una chiave univoca con transazione.",
                    "Riscontro del referente cliente, raccolto da Giulia durante la call. La spiegazione dei ritardi è chiara. Richiesto affiancamento iniziale sui processi logistici.",
                  ][i];
                  return {
                    interviewerId,
                    createdAt: at(day),
                    status: draft ? "draft" : "submitted",
                    submittedAt: draft ? null : at(day, 12 + index),
                    notes: draft ? null : notes,
                    opinion: draft ? null : i === 1 && index ? "unsure" : "yes",
                    exerciseOutcome: i === 1 && !draft ? "not_taken" : null,
                    ...(i === 0 && { practicalInfo: terms }),
                    items: {
                      create: [phase.check, phase.question].map((text, j) => ({
                        source: "phase",
                        sourceItemId: `hr-demo-item-${i}-${j}`,
                        order: j + 1,
                        text,
                        kind: j ? "question" : "checklist",
                        checked: !draft && j === 0,
                      })),
                    },
                  };
                }),
          },
        },
      });

      if (!advanced) break;
    }
  }

  await tx.position.create({
    data: {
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
      phases: {
        create: [
          {
            name: "Analisi tecnica con il cliente",
            type: "technical",
            order: 1,
          },
        ],
      },
      applications: {
        create: [
          { id: "hr-demo-app-alice-api", candidateId: "hr-demo-alice" },
        ],
      },
    },
  });

  // Draft position for Chapter 1 (path setup, AI phase preparation, exercise, publish)
  await tx.position.create({
    data: {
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
    },
  });

  await tx.positionPhase.create({
    data: {
      id: `${HR_DEMO_DRAFT_POSITION_ID}-0`,
      positionId: HR_DEMO_DRAFT_POSITION_ID,
      name: "Conoscitivo",
      type: "screening",
      order: 1,
      preparation: {
        create: {
          interviewers: {
            create: [{ userId: giulia }],
          },
          items: {
            create: [
              {
                id: "hr-demo-draft-item-0-0",
                text: "Verificare esperienza su applicazioni web moderne e motivazione",
                origin: "manual",
                order: 1,
                kind: "checklist",
              },
              {
                id: "hr-demo-draft-item-0-1",
                text: "Qual è il progetto frontend di cui vai più fiero?",
                origin: "manual",
                order: 2,
                kind: "question",
              },
            ],
          },
        },
      },
    },
  });

  await tx.positionPhase.create({
    data: {
      id: HR_DEMO_DRAFT_PHASE_TECH_ID,
      positionId: HR_DEMO_DRAFT_POSITION_ID,
      name: "Colloquio tecnico",
      type: "technical",
      order: 2,
    },
  });
}

/**
 * Seeds the HR demo scenario only when the primary demo position does not
 * exist yet. Used by the idempotent CLI seed script.
 */
export async function seedHrDemoIfMissing(
  db: DbClient,
  options: { pdfPath?: string; now?: Date } = {},
): Promise<{ created: boolean; ownerId?: string }> {
  const existing = await db.position.findUnique({
    where: { id: HR_DEMO_MAIN_POSITION_ID },
    select: { id: true },
  });
  if (existing) {
    return { created: false };
  }

  const participants = await resolveDemoParticipants(db);
  const resumeUrls = await resolveDemoResumeUrls(db, {
    pdfPath: options.pdfPath,
    preserveExistingResume: false,
  });

  await db.$transaction(
    async (tx) => {
      await insertHrDemoRecords(
        tx,
        participants,
        resumeUrls,
        options.now ?? new Date(),
      );
    },
    { timeout: 60000 },
  );

  return { created: true, ownerId: participants.ownerId };
}

/**
 * Scoped reset of the HR demo scenario. Removes only the two HR demo positions,
 * applications attached to them, demo-only candidates (including synthetic
 * submissions added during a demo), evaluations tied to the demo positions,
 * and unshared questions created for the demo exercises — never touching
 * unrelated positions, candidates, or users — then re-creates the clean state.
 */
export async function resetHrDemoScenario(
  db: DbClient,
  options: { pdfPath?: string; now?: Date } = {},
): Promise<HrDemoResetSummary> {
  const participants = await resolveDemoParticipants(db);
  const resumeUrls = await resolveDemoResumeUrls(db, {
    pdfPath: options.pdfPath,
    preserveExistingResume: true,
  });

  const positionIds = [...HR_DEMO_POSITION_IDS];

  const counts = await db.$transaction(
    async (tx) => {
      const demoExerciseQuestions = await tx.exerciseQuestion.findMany({
        where: { exercise: { positionId: { in: positionIds } } },
        select: { questionId: true },
      });
      const candidateQuestionIds = Array.from(
        new Set([
          HR_DEMO_QUESTION_ID,
          ...demoExerciseQuestions.map((row) => row.questionId),
        ]),
      );

      const scopedCandidates = await tx.candidate.findMany({
        where: {
          AND: [
            {
              OR: [
                { id: { in: HR_DEMO_CANDIDATE_IDS } },
                { applications: { some: { positionId: { in: positionIds } } } },
                {
                  email: {
                    startsWith: "hr-demo.",
                    endsWith: "@example.com",
                  },
                },
              ],
            },
            {
              applications: {
                none: { positionId: { notIn: positionIds } },
              },
            },
          ],
        },
        select: { id: true },
      });
      const candidateIdsToDelete = scopedCandidates.map((c) => c.id);

      await tx.evaluation.deleteMany({
        where: { positionId: { in: positionIds } },
      });

      const deletedPositions = await tx.position.deleteMany({
        where: { id: { in: positionIds } },
      });

      const deletedCandidates = candidateIdsToDelete.length
        ? await tx.candidate.deleteMany({
            where: { id: { in: candidateIdsToDelete } },
          })
        : { count: 0 };

      if (candidateQuestionIds.length > 0) {
        await tx.question.deleteMany({
          where: {
            id: { in: candidateQuestionIds },
            exerciseQuestions: { none: {} },
          },
        });
      }

      await insertHrDemoRecords(
        tx,
        participants,
        resumeUrls,
        options.now ?? new Date(),
      );

      return {
        removedPositions: deletedPositions.count,
        removedCandidates: deletedCandidates.count,
      };
    },
    { timeout: 60000 },
  );

  return {
    ownerId: participants.ownerId,
    positions: HR_DEMO_POSITION_IDS.length,
    candidates: HR_DEMO_SCENARIOS.length,
    applications: HR_DEMO_SCENARIOS.length + 1,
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
  db: DbClient,
  now: Date = new Date(),
): Promise<HrDemoHealth> {
  const positionIds = [...HR_DEMO_POSITION_IDS];

  const [positions, applications, extraCandidates, evaluationCount] =
    await Promise.all([
      db.position.findMany({
        where: { id: { in: positionIds } },
        select: {
          id: true,
          status: true,
          phases: {
            select: {
              id: true,
              _count: { select: { exercises: true } },
              preparation: {
                select: {
                  _count: { select: { items: true, interviewers: true } },
                },
              },
            },
          },
        },
      }),
      db.application.findMany({
        where: { positionId: { in: positionIds } },
        select: {
          id: true,
          stage: true,
          decision: true,
          phases: {
            select: {
              id: true,
              status: true,
              sessions: {
                select: {
                  id: true,
                  status: true,
                  scheduledAt: true,
                  exerciseAttempt: { select: { id: true } },
                  feedbacks: { select: { status: true } },
                },
              },
            },
          },
        },
      }),
      db.candidate.count({
        where: {
          id: { notIn: HR_DEMO_CANDIDATE_IDS },
          OR: [
            { applications: { some: { positionId: { in: positionIds } } } },
            { email: { startsWith: "hr-demo.", endsWith: "@example.com" } },
          ],
        },
      }),
      db.evaluation.count({
        where: { positionId: { in: positionIds } },
      }),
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
      const techPhase = phases.find((p) => p.id === HR_DEMO_DRAFT_PHASE_TECH_ID);
      if (
        phases.length !== 2 ||
        (techPhase?._count?.exercises ?? 0) > 0 ||
        (techPhase?.preparation?._count?.items ?? 0) > 0 ||
        (techPhase?.preparation?._count?.interviewers ?? 0) > 0
      ) {
        reasons.push(
          "Il percorso o la fase tecnica della posizione in bozza sono stati già modificati.",
        );
      }
    } else if (pos.status !== "open") {
      reasons.push("Una posizione Demo HR aperta non è più nello stato Aperta.");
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
    reasons.push("Pietro Villa ha già una sessione pianificata o stato modificato.");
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
      reasons.push("La sessione tecnica di Marta Neri è già stata avviata o modificata.");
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
    reasons.push("I riscontri di Diego Costa non mostrano più il blocco previsto (bozza di Luca).");
  }

  const alice = appById.get("hr-demo-app-alice");
  const alicePhase1 = alice?.phases.find(
    (p) => p.id === "hr-demo-app-alice-1",
  );
  const aliceApi = appById.get("hr-demo-app-alice-api");
  if (
    (alice &&
      (alice.stage !== "in_phases" ||
        alicePhase1?.status !== "awaiting_decision")) ||
    (aliceApi && aliceApi.stage !== "triage")
  ) {
    reasons.push("Lo stato di Alice Serra è stato modificato rispetto alla partenza.");
  }

  const elisa = appById.get("hr-demo-app-elisa");
  if (elisa && (elisa.stage !== "in_phases" || elisa.decision !== null)) {
    reasons.push("Per Elisa Fontana è già stata registrata la decisione finale.");
  }

  const matteo = appById.get("hr-demo-app-matteo");
  if (matteo && matteo.stage !== "hired") {
    reasons.push("Lo stato concluso di Matteo Landi è stato modificato.");
  }

  // Marta is background data. Her appointment alone never requires a reset.
  if (pastAppointment && reasons.length === 0) {
    return {
      state: "clean",
      reasons: [],
      notice: "La sessione di Marta Neri è passata. Puoi seguire Sofia senza ripristinare i dati.",
    };
  }
  if (pastAppointment) reasons.push("La sessione di Marta Neri è passata.");

  return {
    state: reasons.length === 0 ? "clean" : "dirty",
    reasons,
  };
}
