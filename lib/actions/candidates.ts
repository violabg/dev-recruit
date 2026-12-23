"use server";

import {
  candidateEmailSchema,
  proposedResumeSchema,
  type ProposedResumeInput,
} from "../schemas/candidate";
import { findExistingCandidate } from "../services/candidates";
import { requireUser } from "../auth-server";
import {
  CandidateFormData,
  candidateFormSchema,
  candidateUpdateSchema,
} from "../schemas";
import { toActor } from "../services/actor";
import {
  applyAsCandidate,
  createCandidate,
  deleteCandidate,
  settleProposedResume,
  updateCandidate,
} from "../services/candidates";
import { invalidateCandidateCache } from "../utils/cache-utils";
import { routes } from "../routes";
import { runAction, UserError } from "./run-action";

const readFormValue = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
};

const readBoolean = (formData: FormData, key: string) => {
  const value = readFormValue(formData, key);
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
};

const parsePositionIds = (raw: string | undefined) => {
  if (!raw) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    throw new UserError("Formato posizioni non valido");
  }
};

/** The resume file of the form data, when one was sent */
const readResumeFile = (formData: FormData) => {
  const resumeFile = formData.get("resumeFile");
  return resumeFile instanceof File && resumeFile.size > 0 ? resumeFile : null;
};

/** Parse the create / apply form data with the shared schema */
const parseCandidateForm = (formData: FormData): CandidateFormData => {
  const dateOfBirthRaw = readFormValue(formData, "dateOfBirth");

  return candidateFormSchema.parse({
    firstName: readFormValue(formData, "firstName"),
    lastName: readFormValue(formData, "lastName"),
    email: readFormValue(formData, "email"),
    positionIds:
      parsePositionIds(readFormValue(formData, "positionIds")) ?? [],
    dateOfBirth: dateOfBirthRaw ? new Date(dateOfBirthRaw) : undefined,
  });
};

async function requireCandidateManager() {
  const user = await requireUser();
  if (user.actor === "interviewer") throw new UserError("Accesso non disponibile");
  return user;
}

// Candidate actions

/** Add a candidate from the dashboard. */
export async function createCandidateAction(formData: FormData) {
  return runAction("createCandidateAction", async () => {
    const user = await requireCandidateManager();
    const { responsibles, uploadFailed, ...change } = await createCandidate(
      toActor(user),
      parseCandidateForm(formData),
      readResumeFile(formData),
    );
    invalidateCandidateCache(change);
    return { candidateId: change.candidateId, responsibles, uploadFailed };
  });
}

/**
 * Public application from /recruiting. No signed-in user: the service never
 * reveals whether the email already exists.
 */
export async function applyAsCandidateAction(formData: FormData) {
  return runAction("applyAsCandidateAction", async () => {
    const change = await applyAsCandidate(
      parseCandidateForm(formData),
      readResumeFile(formData),
    );
    if (change) invalidateCandidateCache(change);
  });
}

export async function updateCandidateAction(id: string, formData: FormData) {
  return runAction("updateCandidateAction", async () => {
    await requireCandidateManager();

    const dateOfBirthRaw = readFormValue(formData, "dateOfBirth");
    const doNotContactNoteRaw = readFormValue(formData, "doNotContactNote");

    const payload = candidateUpdateSchema.parse({
      firstName: readFormValue(formData, "firstName"),
      lastName: readFormValue(formData, "lastName"),
      email: readFormValue(formData, "email"),
      dateOfBirth: dateOfBirthRaw ? new Date(dateOfBirthRaw) : undefined,
      doNotContact: readBoolean(formData, "doNotContact"),
      doNotContactNote:
        doNotContactNoteRaw === undefined
          ? undefined
          : doNotContactNoteRaw.trim() || null,
      removeResume: readFormValue(formData, "removeResume") === "true",
    });

    invalidateCandidateCache(
      await updateCandidate(id, payload, readResumeFile(formData)),
    );
  });
}

/** Accepts or throws away the CV a known candidate sent through the public form. */
export async function settleProposedResumeAction(input: ProposedResumeInput) {
  return runAction("settleProposedResumeAction", async () => {
    await requireCandidateManager();
    const { candidateId, ...choice } = proposedResumeSchema.parse(input);
    invalidateCandidateCache(await settleProposedResume(candidateId, choice));
  });
}

export async function deleteCandidateAction(id: string) {
  return runAction("deleteCandidateAction", async () => {
    const user = await requireUser();
    if (user.actor !== "admin") throw new UserError("Eliminazione riservata agli amministratori");
    const change = await deleteCandidate(id);
    // deleted: true expires exercise attempts, evaluations and sessions removed by cascade
    invalidateCandidateCache({ ...change, deleted: true });
  });
}

export async function findExistingCandidateAction(email: string) {
  return runAction("findExistingCandidateAction", async () => {
    await requireCandidateManager();
    return { candidate: await findExistingCandidate(candidateEmailSchema.parse(email)) };
  });
}
