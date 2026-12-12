import "./load-env";
import { readFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/prisma/client";
import { uploadResumeToR2 } from "../lib/services/r2-storage";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const positionId = "hr-demo-backend";
const at = (days: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

async function main() {
  const [branch, pdf] = process.argv.slice(2);
  const [target] = await db.$queryRaw<{ branch: string }[]>`
    SELECT current_setting('neon.branch_id', true) AS branch`;
  if (!branch || target.branch !== branch || process.env.POC_MODE !== "true") {
    throw new Error("Verifica il ramo Neon e la modalità POC.");
  }
  if (await db.position.findUnique({ where: { id: positionId } })) {
    console.log("Scenario HR già presente. Nessun dato modificato.");
    return;
  }
  const participant = async (email: string, actor: "owner" | "interviewer") =>
    (
      await db.user.findFirstOrThrow({
        where: { email: email + "@example.com", actor, banned: false },
        select: { id: true },
      })
    ).id;
  const [ownerId, marco, giulia, luca] = await Promise.all([
    participant("anna.conti", "owner"),
    participant("marco.rossi", "interviewer"),
    participant("giulia.bianchi", "interviewer"),
    participant("luca.ferri", "interviewer"),
  ]);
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
  const scenarios = [
    ["Sofia", "Riva", "triage"],
    ["Pietro", "Villa", "plan"],
    ["Marta", "Neri", "scheduled"],
    ["Diego", "Costa", "feedback"],
    ["Alice", "Serra", "advance"],
    ["Elisa", "Fontana", "decision"],
    ["Matteo", "Landi", "hired"],
  ] as const;
  const terms = {
    expectedCompensation: 48000,
    noticePeriod: "30 giorni",
    workMode: "hybrid",
    location: "Milano",
  };
  const resumeUrl = pdf
    ? await uploadResumeToR2(
        new File([await readFile(pdf)], "sofia-riva.pdf", {
          type: "application/pdf",
        }),
        "hr-demo-sofia",
      )
    : null;
  await db.$transaction(
    async (tx) => {
      await tx.position.create({
        data: {
          id: positionId,
          ownerId,
          createdBy: ownerId,
          status: "open",
          engagementType: "internal",
          title: "Backend Engineer · Piattaforma ordini (Demo HR)",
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
            id: positionId + "-" + i,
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
          id: "hr-demo-orders",
          title: "API ordini · richieste duplicate",
          positionId,
          positionPhaseId: positionId + "-1",
          createdBy: ownerId,
          timeLimit: 15,
          exerciseQuestions: {
            create: [
              {
                order: 1,
                question: {
                  create: {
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
      for (const [firstName, lastName, scenario] of scenarios) {
        const key = firstName.toLowerCase();
        const candidateId = "hr-demo-" + key;
        const applicationId = "hr-demo-app-" + key;
        const triage = scenario === "triage";
        const hired = scenario === "hired";
        await tx.candidate.create({
          data: {
            id: candidateId,
            firstName,
            lastName,
            email: `hr-demo.${key}@example.com`,
            createdBy: triage ? null : ownerId,
            resumeUrl: triage ? resumeUrl : null,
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
          const applicationPhaseId = applicationId + "-" + i;
          await tx.applicationPhase.create({
            data: {
              id: applicationPhaseId,
              applicationId,
              positionPhaseId: positionId + "-" + i,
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
              scheduledAt: at(scheduled ? 1 : day),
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
                        exerciseOutcome: i === 1 && !draft ? "not_taken" : null,
                        ...(i === 0 && { practicalInfo: terms }),
                        items: {
                          create: [phase.check, phase.question].map(
                            (text, j) => ({
                              source: "phase",
                              sourceItemId: `hr-demo-item-${i}-${j}`,
                              order: j + 1,
                              text,
                              kind: j ? "question" : "checklist",
                              checked: !draft && j === 0,
                            }),
                          ),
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
          id: "hr-demo-integration",
          ownerId,
          createdBy: ownerId,
          status: "open",
          engagementType: "external",
          title: "Consulente integrazioni API (Demo HR)",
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
    },
    { timeout: 60000 },
  );
  console.log("Scenario HR creato", positionId);
}

main()
  .catch((error) => {
    console.error(
      error instanceof Error ? error.message : "Errore scenario HR",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
