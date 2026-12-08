/**
 * Candidates
 *
 * Create, update and delete a candidate with its resume, and the public
 * application. The email is unique across candidates. A storage failure on a
 * new resume is logged: the candidate is kept without it. Domain only: no
 * Next.js import.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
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

const NOT_FOUND_MESSAGE = "Candidato non trovato";
const INVALID_POSITIONS_MESSAGE =
  "Una o più posizioni selezionate non sono valide";
// Public form: a position that was closed or unpublished after the page loaded
const CLOSED_POSITIONS_MESSAGE =
  "Una o più posizioni non accettano più candidature. Ricarica la pagina per vedere quelle aperte.";
const EMAIL_TAKEN_MESSAGE = "Esiste già un candidato con questa email";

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
  const candidate = await prisma.candidate.findUnique({
    where: { id },
    select: {
      email: true,
      resumeUrl: true,
      applications: { select: { positionId: true } },
    },
  });
  if (!candidate) throw new UserError(NOT_FOUND_MESSAGE);
  return candidate;
}

async function assertEmailFree(email: string, exceptId?: string) {
  const owner = await prisma.candidate.findUnique({
    where: { email },
    select: { id: true },
  });
  if (owner && owner.id !== exceptId) {
    throw new UserError(EMAIL_TAKEN_MESSAGE);
  }
}

/** Every position exists (and is open, for the public form) */
async function assertPositions(
  positionIds: string[],
  { openOnly }: { openOnly: boolean },
) {
  const positions = await prisma.position.findMany({
    where: {
      id: { in: positionIds },
      ...(openOnly ? { status: "open" as const } : {}),
    },
    select: { id: true },
  });
  if (positions.length !== positionIds.length) {
    throw new UserError(
      openOnly ? CLOSED_POSITIONS_MESSAGE : INVALID_POSITIONS_MESSAGE,
    );
  }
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

/**
 * Uploads a resume and stores its URL. A failure is logged: the candidate is
 * kept with the previous resume (deleted only after a successful upload).
 */
async function replaceResume(
  file: File,
  candidateId: string,
  previousUrl: string | null,
  when: string,
) {
  try {
    const resumeUrl = await uploadResumeToR2(file, candidateId);
    await prisma.candidate.update({
      where: { id: candidateId },
      data: { resumeUrl },
    });
  } catch (error) {
    storageLogger.error(`Failed to upload resume during ${when}`, {
      error,
      candidateId,
    });
    return;
  }
  if (previousUrl) {
    await discardResume(previousUrl, candidateId, `after ${when}`);
  }
}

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
  applications: {
    create: positionIds.map((positionId) => ({ positionId })),
  },
});

/** A candidate added from the dashboard, with its applications. */
export async function createCandidate(
  actor: Actor,
  payload: CandidateFormData,
  resumeFile: File | null,
) {
  const positionIds = [...new Set(payload.positionIds)];
  await assertEmailFree(payload.email);
  await assertPositions(positionIds, { openOnly: false });

  // Created first: the resume file is named after the candidate id
  const candidate = await prisma.candidate.create({
    data: newCandidateData(payload, positionIds, actor.userId),
    select: { id: true },
  });

  if (resumeFile) {
    const validation = validateResumeFile(resumeFile);
    if (!validation.valid) {
      await prisma.candidate.delete({ where: { id: candidate.id } });
      throw new UserError(validation.error || "File non valido");
    }
    await replaceResume(resumeFile, candidate.id, null, "candidate creation");
  }

  return {
    candidateId: candidate.id,
    positionIds,
    responsibles: await otherResponsibleNames(prisma, positionIds, actor.userId),
  };
}

/**
 * Public application. The candidate is matched on the email; the outcome is
 * the same whether it exists or not, so it never reveals it. An existing
 * candidate only gains the positions without an application: name and date
 * of birth never change, nothing is reopened. `null` when nothing was written.
 */
export async function applyAsCandidate(
  payload: CandidateFormData,
  resumeFile: File | null,
): Promise<CandidateChange | null> {
  const positionIds = [...new Set(payload.positionIds)];
  await assertPositions(positionIds, { openOnly: true });
  // Validated before the email lookup: the error never depends on it
  assertValidResume(resumeFile);

  const existing = await prisma.candidate.findUnique({
    where: { email: payload.email },
    select: {
      id: true,
      resumeUrl: true,
      applications: { select: { positionId: true } },
    },
  });

  if (!existing) {
    const candidate = await prisma.candidate.create({
      data: newCandidateData(payload, positionIds, null),
      select: { id: true },
    });
    if (resumeFile) {
      await replaceResume(resumeFile, candidate.id, null, "candidate creation");
    }
    return { candidateId: candidate.id, positionIds };
  }

  const applied = new Set(existing.applications.map((a) => a.positionId));
  const newPositionIds = positionIds.filter((id) => !applied.has(id));
  if (newPositionIds.length === 0) return null;

  await prisma.candidate.update({
    where: { id: existing.id },
    data: {
      applications: {
        create: newPositionIds.map((positionId) => ({ positionId })),
      },
    },
  });

  if (resumeFile) {
    await replaceResume(
      resumeFile,
      existing.id,
      existing.resumeUrl,
      "public application",
    );
  }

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

  const data: Prisma.CandidateUpdateInput = {};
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

  await prisma.candidate.update({ where: { id }, data });

  if (discardPrevious && previousUrl) {
    await discardResume(previousUrl, id, "after update");
  }

  return {
    candidateId: id,
    positionIds: candidate.applications.map((a) => a.positionId),
  };
}

/** Deletes a candidate, its resume and, by cascade, its applications. */
export async function deleteCandidate(id: string): Promise<CandidateChange> {
  const candidate = await findCandidateOrThrow(id);
  if (candidate.resumeUrl) {
    await discardResume(candidate.resumeUrl, id, "during candidate deletion");
  }
  await prisma.candidate.delete({ where: { id } });
  return {
    candidateId: id,
    positionIds: candidate.applications.map((a) => a.positionId),
  };
}
