/**
 * Candidates
 *
 * Create, update and delete a candidate with its resume, and the public
 * application. The email is unique across candidates. A storage failure on a
 * new resume is logged: the candidate is kept without it. Domain only: no
 * Next.js import.
 */

import type { Contract } from "@/lib/prisma/contract";
import type { MutationUpdateInput } from "@prisma/orm-postgres/orm-client";
import { db, type DbTransaction } from "@/lib/db";
import type { CandidateFormData, CandidateUpdateData } from "@/lib/schemas";
import type { Actor } from "./actor";
import { otherResponsibleNames } from "./applications";
import { storageLogger } from "./logger";
import {
  deleteResumeFromR2,
  uploadResumeToR2,
  validateResumeFile,
} from "./r2-storage";
import { UserError } from "./user-error";
import { EMAIL_TAKEN_MESSAGE } from "../schemas/candidate";

const NOT_FOUND_MESSAGE = "Candidato non trovato";
const INVALID_POSITIONS_MESSAGE =
  "Una o più posizioni selezionate non sono valide";
// Public form: a position that was closed or unpublished after the page loaded
const CLOSED_POSITIONS_MESSAGE =
  "Una o più posizioni non accettano più candidature. Ricarica la pagina per vedere quelle aperte.";
const NEWER_RESUME_MESSAGE =
  "Nel frattempo è arrivato un altro CV: ricarica la pagina";

/** What a write touched, for the caller's cache invalidation */
export type CandidateChange = { candidateId: string; positionIds: string[] };

function assertValidResume(file: File | null) {
  if (!file) return;
  const validation = validateResumeFile(file);
  if (!validation.valid) {
    throw new UserError(validation.error || "File non valido");
  }
}

async function findCandidateOrThrow(id: string) {
  const candidate = await db.orm.public.Candidate.where({ id })
    .select("email", "resumeUrl", "proposedResumeUrl")
    .include("applications", (a) => a.select("positionId"))
    .first();
  if (!candidate) throw new UserError(NOT_FOUND_MESSAGE);
  return candidate;
}

async function assertEmailFree(email: string, exceptId?: string) {
  const owner = await db.orm.public.Candidate.where({ email })
    .select("id")
    .first();
  if (owner && owner.id !== exceptId) {
    throw new UserError(EMAIL_TAKEN_MESSAGE);
  }
}

/** Both channels accept applications only for open positions */
async function assertPositions(
  positionIds: string[],
  { publicForm }: { publicForm: boolean },
) {
  const positions = await db.orm.public.Position.where({ status: "open" })
    .where((p) => p.id.in(positionIds))
    .select("id")
    .all();
  if (positions.length !== positionIds.length) {
    throw new UserError(
      publicForm ? CLOSED_POSITIONS_MESSAGE : INVALID_POSITIONS_MESSAGE,
    );
  }
}

export async function requireOpenPosition(
  tx: DbTransaction,
  positionId: string,
) {
  const open = await tx.orm.public.Position.where({
    id: positionId,
    status: "open",
  })
    .select("id")
    .first();
  if (!open) throw new UserError(CLOSED_POSITIONS_MESSAGE);
}

/** Deletes a stored resume; a failure is logged, never thrown */
async function discardResume(url: string, candidateId: string, when: string) {
  try {
    await deleteResumeFromR2(url);
  } catch (error) {
    storageLogger.error(`Failed to delete resume ${when}`, {
      error,
      candidateId,
    });
  }
}

/** A failed upload must not undo the applications created with the profile. */
async function attachInitialResume(file: File, candidateId: string) {
  try {
    const resumeUrl = await uploadResumeToR2(file, candidateId);
    await db.orm.public.Candidate.where({ id: candidateId }).updateFirst({
      resumeUrl,
    });
    return true;
  } catch (error) {
    storageLogger.error("Failed to upload initial resume", { error, candidateId });
    return false;
  }
}

/** Stores the CV as a proposal, in place of an older one. A failure is logged. */
async function proposeResume(
  file: File,
  candidateId: string,
  previousUrl: string | null,
) {
  try {
    const proposedResumeUrl = await uploadResumeToR2(file, candidateId);
    await db.orm.public.Candidate.where({ id: candidateId }).updateFirst({
      proposedResumeUrl,
      proposedResumeAt: new Date(),
    });
  } catch (error) {
    storageLogger.error("Failed to store a proposed resume", {
      error,
      candidateId,
    });
    return false;
  }
  if (previousUrl) await discardResume(previousUrl, candidateId, "after a newer proposal");
  return true;
}

type CandidateUpdate = MutationUpdateInput<Contract, "Candidate">;

/** Assessments and notes written on the current CV stay, marked as past ones. */
const keepPastEvaluations: CandidateUpdate["evaluations"] = (evaluations) =>
  evaluations
    .where({ exerciseAttemptId: null, promptVersion: null })
    .updateAll({ promptVersion: "legacy-cv" });

/** One application in triage for each position */
const newApplications =
  (positionIds: string[]) =>
  <Result>(applications: {
    create(rows: { positionId: string }[]): Result;
  }): Result =>
    applications.create(positionIds.map((positionId) => ({ positionId })));

const newCandidateData = (
  payload: CandidateFormData,
  positionIds: string[],
  createdBy: string | null,
) => ({
  firstName: payload.firstName.trim(),
  lastName: payload.lastName.trim(),
  email: payload.email,
  dateOfBirth: payload.dateOfBirth ?? null,
  createdBy,
  applications: newApplications(positionIds),
});

/** A candidate added from the dashboard, with its applications. */
export async function createCandidate(
  actor: Actor,
  payload: CandidateFormData,
  resumeFile: File | null,
) {
  const positionIds = [...new Set(payload.positionIds)];
  await assertEmailFree(payload.email);
  await assertPositions(positionIds, { publicForm: false });

  // Created first: the resume file is named after the candidate id
  const candidate = await db.orm.public.Candidate.select("id").create(
    newCandidateData(payload, positionIds, actor.userId),
  );

  let uploadFailed = false;
  if (resumeFile) {
    const validation = validateResumeFile(resumeFile);
    if (!validation.valid) {
      await db.orm.public.Candidate.where({ id: candidate.id }).deleteFirst();
      throw new UserError(validation.error || "File non valido");
    }
    uploadFailed = !(await attachInitialResume(resumeFile, candidate.id));
  }

  return {
    candidateId: candidate.id,
    positionIds,
    uploadFailed,
    responsibles: await otherResponsibleNames(db, positionIds, actor.userId),
  };
}

/**
 * Public application. The candidate is matched on the email; the outcome is
 * the same whether it exists or not, so it never reveals it. An existing
 * candidate only gains the positions without an application: name and date
 * of birth never change, nothing is reopened. An email match does not prove
 * who sent the form, so a CV never replaces the current one: it waits as a
 * proposal. `null` when nothing was written.
 */
export async function applyAsCandidate(
  payload: CandidateFormData,
  resumeFile: File | null,
): Promise<CandidateChange | null> {
  const positionIds = [...new Set(payload.positionIds)];
  await assertPositions(positionIds, { publicForm: true });
  // Validated before the email lookup: the error never depends on it
  assertValidResume(resumeFile);

  const existing = await db.orm.public.Candidate.where({ email: payload.email })
    .select("id", "proposedResumeUrl")
    .include("applications", (a) => a.select("positionId"))
    .first();

  if (!existing) {
    const candidate = await db.orm.public.Candidate.select("id").create(
      newCandidateData(payload, positionIds, null),
    );
    if (resumeFile) {
      await attachInitialResume(resumeFile, candidate.id);
    }
    return { candidateId: candidate.id, positionIds };
  }

  const applied = new Set(existing.applications.map((a) => a.positionId));
  const newPositionIds = positionIds.filter((id) => !applied.has(id));
  if (newPositionIds.length > 0) {
    await db.orm.public.Candidate.where({ id: existing.id }).updateFirst({
      applications: newApplications(newPositionIds),
    });
  }

  const proposed =
    resumeFile !== null &&
    (await proposeResume(resumeFile, existing.id, existing.proposedResumeUrl));
  if (newPositionIds.length === 0 && !proposed) return null;

  return { candidateId: existing.id, positionIds: newPositionIds };
}

/** Edit of a candidate: fields, do-not-contact, resume upload or removal. */
export async function updateCandidate(
  id: string,
  payload: CandidateUpdateData,
  resumeFile: File | null,
): Promise<CandidateChange> {
  const candidate = await findCandidateOrThrow(id);

  if (payload.email && payload.email !== candidate.email) {
    await assertEmailFree(payload.email, id);
  }

  const data: CandidateUpdate = {};
  if (payload.firstName) data.firstName = payload.firstName.trim();
  if (payload.lastName) data.lastName = payload.lastName.trim();
  if (payload.email) data.email = payload.email;
  if (payload.dateOfBirth !== undefined) {
    data.dateOfBirth = payload.dateOfBirth ?? null;
  }
  if (payload.doNotContact !== undefined) {
    data.doNotContact = payload.doNotContact;
    if (!payload.doNotContact) data.doNotContactNote = null;
  }
  if (payload.doNotContactNote !== undefined && payload.doNotContact !== false) {
    data.doNotContactNote = payload.doNotContactNote;
  }

  // The new resume is uploaded before the update; the old one goes after it
  const previousUrl = candidate.resumeUrl;
  let discardPrevious = false;
  if (resumeFile) {
    assertValidResume(resumeFile);
    try {
      data.resumeUrl = await uploadResumeToR2(resumeFile, id);
    } catch (error) {
      storageLogger.error("Failed to upload resume during candidate update", {
        error,
        candidateId: id,
      });
      throw new UserError("Errore durante il caricamento del curriculum");
    }
    discardPrevious = Boolean(previousUrl);
  } else if (payload.removeResume && previousUrl) {
    data.resumeUrl = null;
    discardPrevious = true;
  }

  if (Object.keys(data).length === 0) {
    throw new UserError("Nessun aggiornamento rilevato");
  }

  if (data.resumeUrl !== undefined) {
    data.evaluations = keepPastEvaluations;
  }
  await db.orm.public.Candidate.where({ id }).updateFirst(data);

  if (discardPrevious && previousUrl) {
    await discardResume(previousUrl, id, "after update");
  }

  return {
    candidateId: id,
    positionIds: candidate.applications.map((a) => a.positionId),
  };
}

/**
 * Settles the CV a known candidate sent with a new application: accepted, it
 * becomes the current one; otherwise it is thrown away. `url` is the CV the
 * person looked at: a newer one that came in the meantime is never settled
 * unseen.
 */
export async function settleProposedResume(
  id: string,
  { url, accept }: { url: string; accept: boolean },
): Promise<CandidateChange> {
  const candidate = await findCandidateOrThrow(id);
  if (!candidate.proposedResumeUrl) {
    throw new UserError("Non c'è un nuovo CV da valutare");
  }
  if (candidate.proposedResumeUrl !== url) {
    throw new UserError(NEWER_RESUME_MESSAGE);
  }

  const settled = await db.orm.public.Candidate.where({
    id,
    proposedResumeUrl: url,
  }).updateFirst({
    proposedResumeUrl: null,
    proposedResumeAt: null,
    ...(accept ? { resumeUrl: url, evaluations: keepPastEvaluations } : {}),
  });
  // A newer CV came between the check and the write
  if (!settled) throw new UserError(NEWER_RESUME_MESSAGE);

  const discarded = accept ? candidate.resumeUrl : url;
  if (discarded) await discardResume(discarded, id, "after a proposal");

  return {
    candidateId: id,
    positionIds: candidate.applications.map((a) => a.positionId),
  };
}

/** Deletes a candidate, its resumes and, by cascade, its applications. */
export async function deleteCandidate(id: string): Promise<CandidateChange> {
  const candidate = await findCandidateOrThrow(id);
  for (const url of [candidate.resumeUrl, candidate.proposedResumeUrl]) {
    if (url) await discardResume(url, id, "during candidate deletion");
  }
  await db.orm.public.Candidate.where({ id }).deleteFirst();
  return {
    candidateId: id,
    positionIds: candidate.applications.map((a) => a.positionId),
  };
}

export function findExistingCandidate(email: string) {
  return db.orm.public.Candidate.where({ email })
    .select("id", "firstName", "lastName", "doNotContact", "doNotContactNote")
    .include("applications", (a) => a.select("positionId"))
    .first();
}
