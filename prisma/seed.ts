import "./load-env";
import { DEFAULT_PRESETS } from "../lib/constants/preset-defaults";
import { db } from "../lib/db";
import { databasePool } from "../lib/db-pool";
import type { JsonValue } from "../lib/db-types";
import { buildDisplayName } from "../lib/schemas/user";
import { logger } from "../lib/services/logger";

async function seedPresets() {
  try {
    console.log("Starting preset seeding...");

    // Upsert the default set by its unique name: presets created by users
    // survive a re-seed
    const presets = await db.transaction((tx) =>
      Promise.all(
        DEFAULT_PRESETS.map((preset) =>
          tx.orm.public.Preset.upsert({
            create: preset,
            update: preset,
            conflictOn: ["name"],
          }),
        ),
      ),
    );

    console.log(`✓ Successfully seeded ${presets.length} presets`);

    // Print summary
    console.log("\nSeeded presets:");
    presets.forEach((preset) => {
      console.log(`  - ${preset.label} (${preset.name})`);
    });
  } catch (error) {
    console.error("Error seeding presets:", error);
    process.exit(1);
  } finally {
    // Do not disconnect here; handled in main
  }
}

// Reference data imports from static arrays
import {
  aiSkills,
  contractTypes,
  databases,
  experienceLevels,
  frameworks,
  programmingLanguages,
  softSkills,
  tools,
} from "../components/positions/data";
import { classifyLabel } from "../lib/utils/reference-labels";

async function seedReferenceData() {
  console.log("Starting reference data seeding...");
  const referenceDataSeed = [
    { category: "programmingLanguage", items: programmingLanguages },
    { category: "framework", items: frameworks },
    { category: "database", items: databases },
    { category: "tool", items: tools },
    { category: "ai_skill", items: aiSkills },
    { category: "soft_skill", items: softSkills },
    { category: "contract_type", items: contractTypes },
    { category: "experience_level", items: experienceLevels },
  ];

  for (const { category, items } of referenceDataSeed) {
    // Items users added that the default list does not have: a default item
    // that repeats one of them (same, another name, close spelling) is skipped
    const added = (
      await db.orm.public.ReferenceData.where({ category })
        .select("label")
        .all()
    )
      .map((item) => item.label)
      .filter((label) => !items.includes(label));
    for (let i = 0; i < items.length; i++) {
      const match = classifyLabel(items[i], added);
      if (match.kind !== "new") {
        console.log(`  skipped ${category} "${items[i]}": ${match.kind} of "${match.label}"`);
        continue;
      }
      await db.orm.public.ReferenceData.upsert({
        create: {
          category,
          label: items[i],
          order: i,
          isActive: true,
        },
        update: {},
        conflictOn: ["category", "label"],
      });
    }
  }

  console.log("✓ Reference data seeded");
}

// Demo users: one Responsabile, three Intervistatori, one Amministratore.
// No password and no account row: under the POC flag the header selector
// chooses who the app acts as.
const SEED_USERS = [
  {
    firstName: "Anna",
    lastName: "Conti",
    email: "anna.conti@example.com",
    actor: "owner",
  },
  {
    firstName: "Marco",
    lastName: "Rossi",
    email: "marco.rossi@example.com",
    actor: "interviewer",
  },
  {
    firstName: "Giulia",
    lastName: "Bianchi",
    email: "giulia.bianchi@example.com",
    actor: "interviewer",
  },
  {
    firstName: "Luca",
    lastName: "Ferri",
    email: "luca.ferri@example.com",
    actor: "interviewer",
  },
  {
    firstName: "Admin",
    lastName: "Demo",
    email: "admin@example.com",
    actor: "admin",
  },
] as const;

async function seedUsers() {
  for (const user of SEED_USERS) {
    const data = {
      firstName: user.firstName,
      lastName: user.lastName,
      name: buildDisplayName(user.firstName, user.lastName),
      actor: user.actor,
      role: user.actor === "admin" ? "admin" : "user",
      banned: false,
      banReason: null,
      emailVerified: true,
    };

    await db.orm.public.User.upsert({
      create: { email: user.email, ...data },
      update: data,
      conflictOn: ["email"],
    });
  }

  logger.info("Demo users seeded", { count: SEED_USERS.length });
}

// Reasons of a stop, decided and rejected application (admin list)
const SEED_REASONS = [
  "Fit/motivazione",
  "Competenze tecniche",
  "Aspettative economiche",
  "Disponibilità/tempi",
  "Ritirato dal candidato",
  "Posizione chiusa",
  "Altro",
];

async function seedReasons() {
  for (let order = 0; order < SEED_REASONS.length; order++) {
    const label = SEED_REASONS[order];

    await db.orm.public.Reason.upsert({
      create: { label, order, isActive: true },
      update: { order, isActive: true },
      conflictOn: ["label"],
    });
  }

  logger.info("Reasons seeded", { count: SEED_REASONS.length });
}

// Path templates: a template is copied into a position and never read again
const SEED_PATH_TEMPLATES = [
  {
    name: "Standard dev",
    phases: [
      { name: "Conoscitivo", type: "screening" },
      { name: "Tecnico", type: "technical" },
      { name: "Finale", type: "final" },
    ],
  },
  {
    name: "Junior",
    phases: [
      { name: "Conoscitivo", type: "screening" },
      { name: "Tecnico", type: "technical" },
    ],
  },
  {
    name: "Consulente esterno",
    phases: [
      { name: "Tecnico", type: "technical" },
      { name: "Finale", type: "final" },
    ],
  },
] as const;

async function seedPathTemplates() {
  for (const template of SEED_PATH_TEMPLATES) {
    await db.transaction(async (tx) => {
      const row = await tx.orm.public.PathTemplate.upsert({
        create: { name: template.name, description: null },
        update: { description: null },
        conflictOn: ["name"],
      });

      // Phases are replaced: the template is the source of its own path
      await tx.orm.public.PathTemplatePhase.where({
        templateId: row.id,
      }).deleteAndCount();

      await tx.orm.public.PathTemplatePhase.createAndCount(
        template.phases.map((phase, order) => ({
          templateId: row.id,
          name: phase.name,
          type: phase.type,
          order,
        })),
      );
    });
  }

  logger.info("Path templates seeded", { count: SEED_PATH_TEMPLATES.length });
}

// Demo positions: one internal hire and one external resource, both open.
const SEED_POSITIONS = [
  {
    id: "pos-demo-interna",
    title: "Sviluppatore backend",
    description:
      "Sviluppo di API e servizi backend in Node.js e PostgreSQL, con attenzione a test e manutenibilità.",
    engagementType: "internal",
    templateName: "Standard dev",
  },
  {
    id: "pos-demo-esterna",
    title: "Consulente DevOps",
    description:
      "Consulenza su pipeline CI/CD e infrastruttura cloud per un team di prodotto.",
    engagementType: "external",
    templateName: "Consulente esterno",
  },
] as const;

async function seedPositions() {
  const owner = await db.orm.public.User.where({
    email: "anna.conti@example.com",
  })
    .select("id")
    .first();

  if (!owner) {
    throw new Error("Demo users missing: seedUsers must run first");
  }

  for (const position of SEED_POSITIONS) {
    const template = await db.orm.public.PathTemplate.where({
      name: position.templateName,
    })
      .select("id")
      .include("phases", (p) =>
        p.select("name", "type", "order").orderBy((p) => p.order.asc()),
      )
      .first();

    if (!template) {
      throw new Error(`Path template missing: ${position.templateName}`);
    }

    await db.orm.public.Position.upsert({
      create: {
        id: position.id,
        title: position.title,
        description: position.description,
        experienceLevel: "",
        skills: [],
        softSkills: [],
        contractType: null,
        status: "open",
        engagementType: position.engagementType,
        pathTemplateId: template.id,
        ownerId: owner.id,
        createdBy: owner.id,
      },
      update: {
        title: position.title,
        description: position.description,
        status: "open",
        engagementType: position.engagementType,
        pathTemplateId: template.id,
        ownerId: owner.id,
        createdBy: owner.id,
      },
      conflictOn: ["id"],
    });

    // The unique key is positionId + order: a second run leaves them as they are
    await db.orm.public.PositionPhase.createAndCount(
      template.phases.map((phase) => ({
        positionId: position.id,
        name: phase.name,
        type: phase.type,
        order: phase.order,
      })),
      { onConflict: "skip" },
    );
  }

  logger.info("Demo positions seeded", { count: SEED_POSITIONS.length });
}

// ============================================================================
// DEMO SCENARIO (steps 4-7): preparations, candidates and applications
// ============================================================================

const DEMO_POSITION_INTERNAL = "pos-demo-interna";
const DEMO_POSITION_EXTERNAL = "pos-demo-esterna";

const DEMO_USER_EMAILS = {
  owner: "anna.conti@example.com",
  marco: "marco.rossi@example.com",
  giulia: "giulia.bianchi@example.com",
  luca: "luca.ferri@example.com",
} as const;

type DemoUserKey = keyof typeof DEMO_USER_EMAILS;

async function loadDemoUsers(): Promise<Record<DemoUserKey, string>> {
  const rows = await db.orm.public.User.where((u) =>
    u.email.in(Object.values(DEMO_USER_EMAILS)),
  )
    .select("id", "email")
    .all();
  const byEmail = new Map(rows.map((row) => [row.email, row.id]));
  const ids = {} as Record<DemoUserKey, string>;

  for (const key of Object.keys(DEMO_USER_EMAILS) as DemoUserKey[]) {
    const id = byEmail.get(DEMO_USER_EMAILS[key]);
    if (!id) {
      throw new Error("Demo users missing: seedUsers must run first");
    }
    ids[key] = id;
  }

  return ids;
}

/** Ids of the demo stop reasons, by label (seeded by seedReasons) */
async function loadDemoReasons(): Promise<Map<string, string>> {
  const labels = ["Competenze tecniche", "Aspettative economiche"];
  const rows = await db.orm.public.Reason.where((r) => r.label.in(labels))
    .select("id", "label")
    .all();
  const byLabel = new Map(rows.map((row) => [row.label, row.id]));

  for (const label of labels) {
    if (!byLabel.has(label)) {
      throw new Error(`Demo reason missing: ${label} (seedReasons must run first)`);
    }
  }

  return byLabel;
}

/** Ids of the phases of a demo position, by name */
async function loadDemoPhases(
  positionId: string,
): Promise<Map<string, string>> {
  const rows = await db.orm.public.PositionPhase.where({ positionId })
    .select("id", "name")
    .all();
  return new Map(rows.map((row) => [row.name, row.id]));
}

function phaseId(phases: Map<string, string>, name: string): string {
  const id = phases.get(name);
  if (!id) {
    throw new Error(`Demo phase missing: ${name} (seedPositions must run first)`);
  }
  return id;
}

/** A local date relative to today, at the given hour */
function demoDate(offsetDays: number, hour = 10, minute = 0): Date {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, minute, 0, 0);
  return date;
}

/** Calendar date (YYYY-MM-DD) of a day relative to today, in local time */
function demoIsoDate(offsetDays: number): string {
  const date = demoDate(offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

type DemoPreparation = {
  positionId: string;
  phaseName: string;
  interviewers: DemoUserKey[];
  items: { kind: "checklist" | "question"; text: string }[];
};

// Every phase of the two demo positions: checklist, questions and the panel.
const DEMO_PREPARATIONS: readonly DemoPreparation[] = [
  {
    positionId: DEMO_POSITION_INTERNAL,
    phaseName: "Conoscitivo",
    interviewers: ["marco", "giulia"],
    items: [
      {
        kind: "checklist",
        text: "Verifica le esperienze principali del CV e la motivazione per il ruolo",
      },
      {
        kind: "checklist",
        text: "Concorda le aspettative economiche e la disponibilità a iniziare",
      },
      {
        kind: "question",
        text: "Racconta un progetto backend di cui sei stato responsabile",
      },
      {
        kind: "question",
        text: "Come gestisci un disaccordo tecnico con un collega?",
      },
    ],
  },
  {
    positionId: DEMO_POSITION_INTERNAL,
    phaseName: "Tecnico",
    interviewers: ["marco", "giulia"],
    items: [
      {
        kind: "checklist",
        text: "Prepara l'esercizio della fase e verifica il link della sessione",
      },
      {
        kind: "checklist",
        text: "Rivedi le competenze richieste dalla posizione",
      },
      {
        kind: "question",
        text: "Descrivi come diagnosticheresti una query lenta in produzione",
      },
      {
        kind: "question",
        text: "Quando è opportuno aggiungere un indice a una tabella?",
      },
    ],
  },
  {
    positionId: DEMO_POSITION_INTERNAL,
    phaseName: "Finale",
    interviewers: ["marco", "giulia"],
    items: [
      {
        kind: "checklist",
        text: "Verifica le condizioni economiche concordate e la data di inizio",
      },
      {
        kind: "question",
        text: "Quali aspettative hai per i primi sei mesi?",
      },
      {
        kind: "question",
        text: "Che cosa ti farebbe scegliere questa azienda rispetto a un'altra?",
      },
    ],
  },
  {
    positionId: DEMO_POSITION_EXTERNAL,
    phaseName: "Tecnico",
    interviewers: ["marco", "giulia", "luca"],
    items: [
      {
        kind: "checklist",
        text: "Verifica l'esperienza su pipeline CI/CD e infrastruttura cloud",
      },
      {
        kind: "question",
        text: "Descrivi una pipeline che hai progettato da zero",
      },
      {
        kind: "question",
        text: "Come gestisci un segreto in una pipeline?",
      },
    ],
  },
  {
    positionId: DEMO_POSITION_EXTERNAL,
    phaseName: "Finale",
    interviewers: ["marco", "giulia"],
    items: [
      {
        kind: "checklist",
        text: "Concorda tariffa giornaliera e durata dell'incarico",
      },
      {
        kind: "question",
        text: "Come organizzi il passaggio di consegne al termine dell'incarico?",
      },
      {
        kind: "question",
        text: "Quali vincoli hai su disponibilità e giorni in sede?",
      },
    ],
  },
];

// The three questions of the exercise on the internal Tecnico phase
type DemoQuestion = {
  id: string;
  type: "multiple_choice" | "open_question" | "code_snippet";
  order: number;
  question: string;
  keywords: string[];
  explanation: string;
  options: string[];
  correctAnswer: number | null;
  sampleAnswer: string | null;
  codeSnippet: string | null;
  sampleSolution: string | null;
  language: string | null;
};

const DEMO_QUESTIONS: readonly DemoQuestion[] = [
  {
    id: "q-demo-http",
    type: "multiple_choice",
    order: 1,
    question:
      "Una richiesta è autenticata, ma il client non ha i permessi per la risorsa richiesta. Quale risposta HTTP è appropriata?",
    keywords: ["HTTP", "autorizzazione", "status code"],
    explanation:
      "403 Forbidden segnala che l'identità è nota ma non autorizzata; 401 indica invece un'autenticazione mancante o non valida.",
    options: [
      "401 Unauthorized",
      "403 Forbidden",
      "404 Not Found",
      "429 Too Many Requests",
    ],
    correctAnswer: 1,
    sampleAnswer: null,
    codeSnippet: null,
    sampleSolution: null,
    language: null,
  },
  {
    id: "q-demo-n-plus-one",
    type: "open_question",
    order: 2,
    question:
      "Spiega cos'è il problema N+1 in un'API che usa un ORM e come lo affronteresti.",
    keywords: ["ORM", "N+1", "query", "prestazioni"],
    explanation:
      "Riconoscere il caricamento di una query per ogni elemento e risolverlo con un eager load o una query unica.",
    options: [],
    correctAnswer: null,
    sampleAnswer:
      "Il problema N+1 avviene quando una query carica N righe e per ognuna ne parte un'altra, per un totale di N+1 query. Si affronta caricando in anticipo la relazione che serve (eager loading), con un join o una seconda query che recupera tutti i figli in una volta, e verificando le query generate dall'ORM.",
    codeSnippet: null,
    sampleSolution: null,
    language: null,
  },
  {
    id: "q-demo-bug-loop",
    type: "code_snippet",
    order: 3,
    question:
      "La funzione deve restituire il primo utente attivo dell'elenco, ma restituisce sempre undefined. Trova e correggi l'errore.",
    keywords: ["TypeScript", "ciclo", "ritorno anticipato"],
    explanation:
      "Il return undefined è dentro il ciclo: al primo utente non attivo la funzione esce. Va spostato fuori dal ciclo.",
    options: [],
    correctAnswer: null,
    sampleAnswer: null,
    codeSnippet: `type User = { id: string; name: string; active: boolean };

export function findFirstActive(users: User[]): User | undefined {
  for (let i = 0; i < users.length; i++) {
    if (users[i].active) {
      return users[i];
    }
    return undefined;
  }
}`,
    sampleSolution: `type User = { id: string; name: string; active: boolean };

export function findFirstActive(users: User[]): User | undefined {
  for (let i = 0; i < users.length; i++) {
    if (users[i].active) {
      return users[i];
    }
  }
  return undefined;
}`,
    language: "typescript",
  },
];

async function seedPhasePreparations() {
  const users = await loadDemoUsers();

  for (const config of DEMO_PREPARATIONS) {
    const phase = phaseId(await loadDemoPhases(config.positionId), config.phaseName);

    const preparation = await db.orm.public.PhasePreparation.upsert({
      create: { positionPhaseId: phase, version: 1 },
      update: { version: 1 },
      conflictOn: ["positionPhaseId"],
    });

    for (const [index, item] of config.items.entries()) {
      const order = index + 1;
      await db.orm.public.PhasePreparationItem.upsert({
        create: {
          preparationId: preparation.id,
          kind: item.kind,
          text: item.text,
          origin: "manual",
          order,
        },
        update: { kind: item.kind, text: item.text, origin: "manual" },
        conflictOn: ["preparationId", "order"],
      });
    }

    for (const key of config.interviewers) {
      await db.orm.public.PhasePreparationInterviewer.upsert({
        create: { preparationId: preparation.id, userId: users[key] },
        update: {},
        conflictOn: ["preparationId", "userId"],
      });
    }
  }

  // The exercise of the internal Tecnico phase, with its three questions
  const tecnicoPhase = phaseId(
    await loadDemoPhases(DEMO_POSITION_INTERNAL),
    "Tecnico",
  );

  await db.orm.public.Exercise.upsert({
    create: {
      id: "exercise-demo-tecnico",
      title: "Esercizio tecnico backend",
      positionId: DEMO_POSITION_INTERNAL,
      positionPhaseId: tecnicoPhase,
      timeLimit: 30,
      createdBy: users.owner,
    },
    update: {
      title: "Esercizio tecnico backend",
      positionId: DEMO_POSITION_INTERNAL,
      positionPhaseId: tecnicoPhase,
      timeLimit: 30,
      createdBy: users.owner,
    },
    conflictOn: ["id"],
  });

  for (const question of DEMO_QUESTIONS) {
    const { id, order, ...fields } = question;
    await db.orm.public.Question.upsert({
      create: { id, ...fields, createdBy: users.owner },
      update: fields,
      conflictOn: ["id"],
    });
    await db.orm.public.ExerciseQuestion.upsert({
      create: { exerciseId: "exercise-demo-tecnico", questionId: id, order },
      update: { order },
      conflictOn: ["exerciseId", "questionId"],
    });
  }

  logger.info("Demo phase preparations seeded", {
    preparations: DEMO_PREPARATIONS.length,
    questions: DEMO_QUESTIONS.length,
  });
}

type DemoCandidate = {
  email: string;
  firstName: string;
  lastName: string;
  doNotContact?: boolean;
  doNotContactNote?: string;
};

// Candidates of the demo: no CV file, created by the owner
const DEMO_CANDIDATES: readonly DemoCandidate[] = [
  { email: "demo.marta@example.com", firstName: "Marta", lastName: "Neri" },
  {
    email: "demo.riccardo@example.com",
    firstName: "Riccardo",
    lastName: "Mancini",
    doNotContact: true,
    doNotContactNote: "Ha chiesto di non essere ricontattato per ora.",
  },
  { email: "demo.sara@example.com", firstName: "Sara", lastName: "De Luca" },
  { email: "demo.davide@example.com", firstName: "Davide", lastName: "Fontana" },
  { email: "demo.elena@example.com", firstName: "Elena", lastName: "Ricci" },
  {
    email: "demo.federica@example.com",
    firstName: "Federica",
    lastName: "Moretti",
  },
  { email: "demo.giorgio@example.com", firstName: "Giorgio", lastName: "Sala" },
  { email: "demo.chiara@example.com", firstName: "Chiara", lastName: "Riva" },
  {
    email: "demo.stefano@example.com",
    firstName: "Stefano",
    lastName: "Villa",
  },
  {
    email: "demo.alessio@example.com",
    firstName: "Alessio",
    lastName: "Marchetti",
  },
  { email: "demo.ilaria@example.com", firstName: "Ilaria", lastName: "Testa" },
  {
    email: "demo.roberta@example.com",
    firstName: "Roberta",
    lastName: "De Angelis",
  },
];

async function seedCandidates() {
  const users = await loadDemoUsers();

  for (const candidate of DEMO_CANDIDATES) {
    const data = {
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      resumeUrl: null,
      doNotContact: candidate.doNotContact ?? false,
      doNotContactNote: candidate.doNotContactNote ?? null,
      createdBy: users.owner,
    };

    await db.orm.public.Candidate.upsert({
      create: { email: candidate.email, ...data },
      update: data,
      conflictOn: ["email"],
    });
  }

  logger.info("Demo candidates seeded", { count: DEMO_CANDIDATES.length });
}

type DemoApplicationStage =
  | "triage"
  | "in_phases"
  | "hired"
  | "engaged"
  | "rejected";

type DemoPhaseStatus =
  | "pending"
  | "session_planned"
  | "awaiting_decision"
  | "advanced"
  | "stopped";

type UpsertDemoApplicationInput = {
  email: string;
  positionId: string;
  stage: DemoApplicationStage;
  stageChangedAt?: Date;
  triageReasonId?: string | null;
  triageNote?: string | null;
  triagedBy?: string | null;
  triagedAt?: Date | null;
  practicalInfo?: { readonly [key: string]: JsonValue } | null;
  decision?: "hired" | "engaged" | "rejected" | null;
  decisionReasonId?: string | null;
  decisionNote?: string | null;
  decisionSalary?: number | null;
  decisionContractType?: string | null;
  decisionDailyRate?: number | null;
  decisionDurationMonths?: number | null;
  decidedBy?: string | null;
  decidedAt?: Date | null;
};

async function upsertDemoApplication(input: UpsertDemoApplicationInput) {
  const candidate = await db.orm.public.Candidate.where({ email: input.email })
    .select("id")
    .first();

  if (!candidate) {
    throw new Error(`Demo candidate missing: ${input.email}`);
  }

  const data = {
    stage: input.stage,
    stageChangedAt: input.stageChangedAt ?? new Date(),
    triageReasonId: input.triageReasonId ?? null,
    triageNote: input.triageNote ?? null,
    triagedAt: input.triagedAt ?? (input.triagedBy ? new Date() : null),
    triagedBy: input.triagedBy ?? null,
    practicalInfo: input.practicalInfo ?? null,
    decision: input.decision ?? null,
    decisionReasonId: input.decisionReasonId ?? null,
    decisionNote: input.decisionNote ?? null,
    decisionSalary: input.decisionSalary ?? null,
    decisionContractType: input.decisionContractType ?? null,
    decisionDailyRate: input.decisionDailyRate ?? null,
    decisionDurationMonths: input.decisionDurationMonths ?? null,
    decidedBy: input.decidedBy ?? null,
    decidedAt: input.decidedAt ?? null,
  };

  return db.orm.public.Application.select("id").upsert({
    create: {
      candidateId: candidate.id,
      positionId: input.positionId,
      ...data,
    },
    update: data,
    conflictOn: ["candidateId", "positionId"],
  });
}

type UpsertDemoPhaseInput = {
  applicationId: string;
  positionPhaseId: string;
  status: DemoPhaseStatus;
  outcome?: "advance" | "stop" | null;
  reasonId?: string | null;
  note?: string | null;
  decidedBy?: string | null;
  decidedAt?: Date | null;
  enteredAt?: Date;
};

async function upsertDemoPhase(input: UpsertDemoPhaseInput) {
  const data = {
    status: input.status,
    outcome: input.outcome ?? null,
    reasonId: input.reasonId ?? null,
    note: input.note ?? null,
    decidedBy: input.decidedBy ?? null,
    decidedAt: input.decidedAt ?? null,
    enteredAt: input.enteredAt ?? new Date(),
  };

  return db.orm.public.ApplicationPhase.select("id").upsert({
    create: {
      applicationId: input.applicationId,
      positionPhaseId: input.positionPhaseId,
      ...data,
    },
    update: data,
    conflictOn: ["applicationId", "positionPhaseId"],
  });
}

type UpsertDemoSessionInput = {
  id: string;
  applicationPhaseId: string;
  scheduledAt: Date;
  durationMinutes: number;
  meetingUrl: string;
  status: "scheduled" | "in_progress" | "completed";
  startedAt?: Date | null;
  endedAt?: Date | null;
  createdBy: string;
  interviewers: string[];
};

async function upsertDemoSession(input: UpsertDemoSessionInput) {
  const data = {
    applicationPhaseId: input.applicationPhaseId,
    scheduledAt: input.scheduledAt,
    durationMinutes: input.durationMinutes,
    meetingUrl: input.meetingUrl,
    status: input.status,
    startedAt: input.startedAt ?? null,
    endedAt: input.endedAt ?? null,
    createdBy: input.createdBy,
  };

  const session = await db.orm.public.PhaseSession.select("id").upsert({
    create: { id: input.id, ...data },
    update: data,
    conflictOn: ["id"],
  });

  for (const userId of input.interviewers) {
    await db.orm.public.SessionInterviewer.upsert({
      create: { sessionId: session.id, userId },
      update: {},
      conflictOn: ["sessionId", "userId"],
    });
  }

  return session;
}

async function upsertDemoSessionItem(input: {
  sessionId: string;
  order: number;
  text: string;
  origin: "cv" | "resume_gap" | "manual";
}) {
  const data = {
    text: input.text,
    origin: input.origin,
    sourceRef: null,
  };

  await db.orm.public.SessionPreparationItem.upsert({
    create: { sessionId: input.sessionId, order: input.order, ...data },
    update: data,
    conflictOn: ["sessionId", "order"],
  });
}

type DemoFeedbackItem = {
  id: string;
  sourceItemId: string;
  kind: "checklist" | "question";
  text: string;
  order: number;
  checked: boolean;
  note?: string | null;
};

async function upsertDemoFeedback(input: {
  id: string;
  sessionId: string;
  interviewerId: string;
  status: "draft" | "submitted";
  notes?: string | null;
  exerciseOutcome?: "positive" | "partial" | "negative" | "not_taken" | null;
  practicalInfo?: { readonly [key: string]: JsonValue } | null;
  submittedAt?: Date | null;
  items?: DemoFeedbackItem[];
}) {
  const data = {
    status: input.status,
    notes: input.notes ?? null,
    opinion: input.status === "submitted" ? ("yes" as const) : null,
    exerciseOutcome: input.exerciseOutcome ?? null,
    practicalInfo: input.practicalInfo ?? null,
    submittedAt: input.submittedAt ?? null,
  };

  await db.orm.public.SessionFeedback.upsert({
    create: {
      id: input.id,
      sessionId: input.sessionId,
      interviewerId: input.interviewerId,
      ...data,
    },
    update: {
      sessionId: input.sessionId,
      interviewerId: input.interviewerId,
      ...data,
    },
    conflictOn: ["id"],
  });

  for (const item of input.items ?? []) {
    const itemData = {
      source: "phase" as const,
      sourceItemId: item.sourceItemId,
      kind: item.kind,
      text: item.text,
      order: item.order,
      checked: item.checked,
      note: item.note ?? null,
    };

    await db.orm.public.SessionFeedbackItem.upsert({
      create: { id: item.id, feedbackId: input.id, ...itemData },
      update: { feedbackId: input.id, ...itemData },
      conflictOn: ["id"],
    });
  }
}

async function seedApplications() {
  const users = await loadDemoUsers();
  const reasons = await loadDemoReasons();

  const internalPhases = await loadDemoPhases(DEMO_POSITION_INTERNAL);
  const externalPhases = await loadDemoPhases(DEMO_POSITION_EXTERNAL);

  const conoscitivo = phaseId(internalPhases, "Conoscitivo");
  const tecnicoInterno = phaseId(internalPhases, "Tecnico");
  const finaleInterno = phaseId(internalPhases, "Finale");
  const tecnicoEsterno = phaseId(externalPhases, "Tecnico");
  const finaleEsterno = phaseId(externalPhases, "Finale");

  // --- Internal position: triage ---

  await upsertDemoApplication({
    email: "demo.marta@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "triage",
    stageChangedAt: demoDate(-2),
  });

  await upsertDemoApplication({
    email: "demo.riccardo@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "triage",
    stageChangedAt: demoDate(-3),
    triageNote: "Segnalato da un collega, da contattare con cautela.",
  });

  // --- Internal position: Conoscitivo pending ---

  const sara = await upsertDemoApplication({
    email: "demo.sara@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "in_phases",
    stageChangedAt: demoDate(-2),
    triagedBy: users.owner,
    triagedAt: demoDate(-2),
  });
  await upsertDemoPhase({
    applicationId: sara.id,
    positionPhaseId: conoscitivo,
    status: "pending",
    enteredAt: demoDate(-2),
  });

  // --- Internal position: Conoscitivo with a session planned ---

  const davide = await upsertDemoApplication({
    email: "demo.davide@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "in_phases",
    stageChangedAt: demoDate(-1),
    triagedBy: users.owner,
    triagedAt: demoDate(-1),
  });
  const davidePhase = await upsertDemoPhase({
    applicationId: davide.id,
    positionPhaseId: conoscitivo,
    status: "session_planned",
    enteredAt: demoDate(-1),
  });
  const davideSession = await upsertDemoSession({
    id: "sess-demo-davide-conoscitivo",
    applicationPhaseId: davidePhase.id,
    scheduledAt: demoDate(1, 10, 0),
    durationMinutes: 60,
    meetingUrl:
      "https://teams.microsoft.com/l/meetup-join/demo-davide-conoscitivo",
    status: "scheduled",
    createdBy: users.owner,
    interviewers: [users.marco, users.giulia],
  });
  await upsertDemoSessionItem({
    sessionId: davideSession.id,
    order: 1,
    text: "Approfondisci il ruolo avuto nel progetto di e-commerce citato nel CV",
    origin: "cv",
  });

  // --- Internal position: Tecnico awaiting the decision ---

  const elena = await upsertDemoApplication({
    email: "demo.elena@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "in_phases",
    stageChangedAt: demoDate(-4),
    triagedBy: users.owner,
    triagedAt: demoDate(-8),
    practicalInfo: {
      expectedCompensation: 40000,
      noticePeriod: "30 giorni",
      availableFrom: demoIsoDate(30),
      workMode: "hybrid",
      location: "Milano",
    },
  });
  await upsertDemoPhase({
    applicationId: elena.id,
    positionPhaseId: conoscitivo,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-5),
    enteredAt: demoDate(-8),
  });
  const elenaPhase = await upsertDemoPhase({
    applicationId: elena.id,
    positionPhaseId: tecnicoInterno,
    status: "awaiting_decision",
    enteredAt: demoDate(-5),
  });
  const elenaSession = await upsertDemoSession({
    id: "sess-demo-elena-tecnico",
    applicationPhaseId: elenaPhase.id,
    scheduledAt: demoDate(-1, 10, 0),
    durationMinutes: 60,
    meetingUrl: "https://teams.microsoft.com/l/meetup-join/demo-elena-tecnico",
    status: "completed",
    startedAt: demoDate(-1, 10, 0),
    endedAt: demoDate(-1, 11, 0),
    createdBy: users.owner,
    interviewers: [users.marco, users.giulia],
  });
  await upsertDemoSessionItem({
    sessionId: elenaSession.id,
    order: 1,
    text: "Approfondisci la migrazione del database citata nel CV",
    origin: "cv",
  });

  const preparazioneTecnico = await db.orm.public.PhasePreparation.where({
    positionPhaseId: tecnicoInterno,
  })
    .select("id")
    .include("items", (p) =>
      p.select("id", "kind", "text", "order").orderBy((p) => p.order.asc()),
    )
    .first();
  const tecnicoItems = preparazioneTecnico?.items ?? [];

  await upsertDemoFeedback({
    id: "fb-demo-elena-marco",
    sessionId: elenaSession.id,
    interviewerId: users.marco,
    status: "submitted",
    notes:
      "Buona padronanza di Node.js e PostgreSQL. Ha spiegato con chiarezza il piano di indicizzazione.",
    exerciseOutcome: "positive",
    submittedAt: demoDate(-1, 12, 0),
    items: tecnicoItems.map((item, index) => ({
      id: `fbi-demo-elena-marco-${index + 1}`,
      sourceItemId: item.id,
      kind: item.kind,
      text: item.text,
      order: item.order,
      checked: index < 2,
      note: index === 1 ? "Ha spiegato bene il piano di indicizzazione." : null,
    })),
  });

  await upsertDemoFeedback({
    id: "fb-demo-elena-giulia",
    sessionId: elenaSession.id,
    interviewerId: users.giulia,
    status: "submitted",
    notes:
      "Solida sui fondamenti. Sull'ottimizzazione delle query ha citato meno strumenti di diagnostica.",
    exerciseOutcome: "partial",
    submittedAt: demoDate(-1, 13, 0),
    items: tecnicoItems.map((item, index) => ({
      id: `fbi-demo-elena-giulia-${index + 1}`,
      sourceItemId: item.id,
      kind: item.kind,
      text: item.text,
      order: item.order,
      checked: index === 0,
      note:
        index === 2 ? "Da approfondire: non ha parlato di EXPLAIN." : null,
    })),
  });

  // --- Internal position: waiting for the final decision ---

  const federica = await upsertDemoApplication({
    email: "demo.federica@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "in_phases",
    stageChangedAt: demoDate(-1),
    triagedBy: users.owner,
    triagedAt: demoDate(-12),
  });
  await upsertDemoPhase({
    applicationId: federica.id,
    positionPhaseId: conoscitivo,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-9),
    enteredAt: demoDate(-12),
  });
  await upsertDemoPhase({
    applicationId: federica.id,
    positionPhaseId: tecnicoInterno,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-5),
    enteredAt: demoDate(-9),
  });
  await upsertDemoPhase({
    applicationId: federica.id,
    positionPhaseId: finaleInterno,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-1),
    enteredAt: demoDate(-5),
  });

  // --- Internal position: hired ---

  const giorgio = await upsertDemoApplication({
    email: "demo.giorgio@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "hired",
    stageChangedAt: demoDate(-2),
    triagedBy: users.owner,
    triagedAt: demoDate(-15),
    decision: "hired",
    decisionSalary: 42000,
    decisionContractType: "Tempo indeterminato",
    decisionNote: "Inizio concordato dopo il preavviso.",
    decidedBy: users.owner,
    decidedAt: demoDate(-2),
  });
  await upsertDemoPhase({
    applicationId: giorgio.id,
    positionPhaseId: conoscitivo,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-12),
    enteredAt: demoDate(-15),
  });
  await upsertDemoPhase({
    applicationId: giorgio.id,
    positionPhaseId: tecnicoInterno,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-7),
    enteredAt: demoDate(-12),
  });
  await upsertDemoPhase({
    applicationId: giorgio.id,
    positionPhaseId: finaleInterno,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-3),
    enteredAt: demoDate(-7),
  });

  // --- Internal position: rejected at triage ---

  await upsertDemoApplication({
    email: "demo.chiara@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "rejected",
    stageChangedAt: demoDate(-4),
    triageReasonId: reasons.get("Competenze tecniche"),
    triageNote: "Il profilo non copre le competenze backend richieste.",
    triagedBy: users.owner,
    triagedAt: demoDate(-4),
  });

  // --- Internal position: stopped in Tecnico ---

  const stefano = await upsertDemoApplication({
    email: "demo.stefano@example.com",
    positionId: DEMO_POSITION_INTERNAL,
    stage: "rejected",
    stageChangedAt: demoDate(-2),
    triagedBy: users.owner,
    triagedAt: demoDate(-10),
  });
  await upsertDemoPhase({
    applicationId: stefano.id,
    positionPhaseId: conoscitivo,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-7),
    enteredAt: demoDate(-10),
  });
  await upsertDemoPhase({
    applicationId: stefano.id,
    positionPhaseId: tecnicoInterno,
    status: "stopped",
    outcome: "stop",
    reasonId: reasons.get("Aspettative economiche"),
    note: "Le aspettative sono sopra il budget della posizione.",
    decidedBy: users.owner,
    decidedAt: demoDate(-2),
    enteredAt: demoDate(-7),
  });

  // --- External position: triage ---

  await upsertDemoApplication({
    email: "demo.alessio@example.com",
    positionId: DEMO_POSITION_EXTERNAL,
    stage: "triage",
    stageChangedAt: demoDate(-1),
  });

  // --- External position: Tecnico with a session in progress ---

  const ilaria = await upsertDemoApplication({
    email: "demo.ilaria@example.com",
    positionId: DEMO_POSITION_EXTERNAL,
    stage: "in_phases",
    stageChangedAt: demoDate(-2),
    triagedBy: users.owner,
    triagedAt: demoDate(-4),
  });
  const ilariaPhase = await upsertDemoPhase({
    applicationId: ilaria.id,
    positionPhaseId: tecnicoEsterno,
    status: "session_planned",
    enteredAt: demoDate(-2),
  });
  const ilariaSession = await upsertDemoSession({
    id: "sess-demo-ilaria-tecnico",
    applicationPhaseId: ilariaPhase.id,
    scheduledAt: demoDate(0, new Date().getHours(), 0),
    durationMinutes: 60,
    meetingUrl: "https://teams.microsoft.com/l/meetup-join/demo-ilaria-tecnico",
    status: "in_progress",
    startedAt: new Date(Date.now() - 15 * 60 * 1000),
    createdBy: users.owner,
    interviewers: [users.luca],
  });
  await upsertDemoFeedback({
    id: "fb-demo-ilaria-luca",
    sessionId: ilariaSession.id,
    interviewerId: users.luca,
    status: "draft",
    notes: "Prima parte dedicata alla pipeline: esperienza solida.",
  });

  // --- External position: engaged ---

  const roberta = await upsertDemoApplication({
    email: "demo.roberta@example.com",
    positionId: DEMO_POSITION_EXTERNAL,
    stage: "engaged",
    stageChangedAt: demoDate(-3),
    triagedBy: users.owner,
    triagedAt: demoDate(-14),
    decision: "engaged",
    decisionDailyRate: 450,
    decisionDurationMonths: 6,
    decisionNote: "Incarico di sei mesi, rinnovo da valutare a fine periodo.",
    decidedBy: users.owner,
    decidedAt: demoDate(-3),
  });
  await upsertDemoPhase({
    applicationId: roberta.id,
    positionPhaseId: tecnicoEsterno,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-8),
    enteredAt: demoDate(-14),
  });
  await upsertDemoPhase({
    applicationId: roberta.id,
    positionPhaseId: finaleEsterno,
    status: "advanced",
    outcome: "advance",
    decidedBy: users.owner,
    decidedAt: demoDate(-4),
    enteredAt: demoDate(-8),
  });

  logger.info("Demo applications seeded", {
    candidates: DEMO_CANDIDATES.length,
    positions: 2,
  });
}

async function main() {
  try {
    await seedPresets();
    await seedReferenceData();
    await seedUsers();
    await seedReasons();
    await seedPathTemplates();
    await seedPositions();
    await seedPhasePreparations();
    await seedCandidates();
    await seedApplications();
  } catch (error) {
    console.error("Error during seeding:", error);
    process.exit(1);
  } finally {
    await databasePool.end();
  }
}

main();
