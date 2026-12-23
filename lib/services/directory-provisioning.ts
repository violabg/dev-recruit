import type { Prisma, PrismaClient } from "@/lib/prisma/client";
import { UserError } from "@/lib/services/user-error";
import {
  ENTRA_ID_PREFIX,
  GUID_REGEX,
  isEntraRef,
  parseEntraRef,
  type DirectoryEmployee,
  type DirectorySearchResult,
} from "@/lib/utils/entra";

export {
  ENTRA_ID_PREFIX,
  GUID_REGEX,
  isEntraRef,
  parseEntraRef,
  type DirectoryEmployee,
  type DirectorySearchResult,
};

export type EmployeeLookup = (oid: string) => Promise<DirectoryEmployee | null>;

type ProvisionResult = { userId: string; created: boolean; banned: boolean };
type DbReader = Prisma.TransactionClient | PrismaClient;

const INVALID_OID_MESSAGE = "Utente Spindox non valido";
const EMPLOYEE_NOT_FOUND_MESSAGE = "Dipendente Spindox non trovato o non attivo";
const UNLINKED_EMAIL_MESSAGE =
  "Esiste già un account locale con questa email non collegato a questo profilo Spindox";
const INVALID_REF_MESSAGE = "Uno o più intervistatori Spindox non sono validi";
const BANNED_INTERVIEWER_MESSAGE =
  "Uno o più intervistatori risultano bloccati nell'app";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

async function findMicrosoftAccount(
  db: DbReader,
  accountId: string,
): Promise<ProvisionResult | undefined> {
  const existing = await db.account.findUnique({
    where: { providerId_accountId: { providerId: "microsoft", accountId } },
    select: { userId: true, user: { select: { banned: true } } },
  });
  if (!existing) return;
  return {
    userId: existing.userId,
    created: false,
    banned: existing.user.banned,
  };
}

async function lookupVerifiedEmployee(
  lookupEmployee: EmployeeLookup,
  normalizedOid: string,
): Promise<DirectoryEmployee> {
  const employee = await lookupEmployee(normalizedOid);
  if (!employee || employee.oid.trim().toLowerCase() !== normalizedOid) {
    throw new UserError(EMPLOYEE_NOT_FOUND_MESSAGE);
  }
  return employee;
}

/** Creates the user of an employee whose Microsoft account is not linked yet. */
async function createEmployeeInTx(
  tx: Prisma.TransactionClient,
  accountId: string,
  employee: DirectoryEmployee,
): Promise<ProvisionResult> {
  // Never attach a directory oid to an existing unlinked local email.
  const email = employee.email.trim().toLowerCase();
  const emailOwner = await tx.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (emailOwner) {
    const linkedAfter = await findMicrosoftAccount(tx, accountId);
    if (linkedAfter) return linkedAfter;
    throw new UserError(UNLINKED_EMAIL_MESSAGE);
  }

  const createdUser = await tx.user.create({
    data: {
      name: employee.displayName,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email,
      emailVerified: true,
      actor: "interviewer",
      role: "user",
      jobTitle: employee.jobTitle,
      department: employee.department,
    },
    select: { id: true },
  });

  await tx.account.create({
    data: {
      providerId: "microsoft",
      accountId,
      userId: createdUser.id,
    },
  });

  return { userId: createdUser.id, created: true, banned: false };
}

export async function ensureDirectoryUser(
  db: PrismaClient,
  oid: string,
  lookupEmployee: EmployeeLookup,
): Promise<ProvisionResult> {
  const normalizedOid = oid.trim().toLowerCase();
  if (!GUID_REGEX.test(normalizedOid)) {
    throw new UserError(INVALID_OID_MESSAGE);
  }

  const employee = await lookupVerifiedEmployee(lookupEmployee, normalizedOid);

  const existing = await findMicrosoftAccount(db, normalizedOid);
  if (existing) return existing;

  try {
    return await db.$transaction(
      async (tx) =>
        (await findMicrosoftAccount(tx, normalizedOid)) ??
        (await createEmployeeInTx(tx, normalizedOid, employee)),
    );
  } catch (error) {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }

    const winner = await findMicrosoftAccount(db, normalizedOid);
    if (winner) return winner;

    throw new UserError(UNLINKED_EMAIL_MESSAGE);
  }
}

export async function resolveInterviewerRefs(
  db: PrismaClient,
  refs: string[],
  lookupEmployee: EmployeeLookup,
): Promise<{ ids: string[]; provisionedAny: boolean }> {
  const uniqueRefs = [...new Set(refs)];
  const employeesByOid = new Map<string, DirectoryEmployee>();
  const resolvedByOid = new Map<string, ProvisionResult>();
  const pendingOids: string[] = [];

  for (const ref of uniqueRefs) {
    if (!isEntraRef(ref)) continue;

    const oid = parseEntraRef(ref);
    if (!oid) {
      throw new UserError(INVALID_REF_MESSAGE);
    }

    if (employeesByOid.has(oid)) continue;

    const employee = await lookupVerifiedEmployee(lookupEmployee, oid);
    employeesByOid.set(oid, employee);

    const existing = await findMicrosoftAccount(db, oid);
    if (existing) {
      if (existing.banned) {
        throw new UserError(BANNED_INTERVIEWER_MESSAGE);
      }
      resolvedByOid.set(oid, existing);
    } else {
      pendingOids.push(oid);
    }
  }

  let provisionedAny = false;
  if (pendingOids.length > 0) {
    const runBatch = () =>
      db.$transaction(async (tx) => {
        // A blocked interviewer is the reason to give, whatever else is wrong
        const pending: Array<[string, ProvisionResult | undefined]> = [];
        for (const oid of pendingOids) {
          pending.push([oid, await findMicrosoftAccount(tx, oid)]);
        }
        if (pending.some(([, account]) => account?.banned)) {
          throw new UserError(BANNED_INTERVIEWER_MESSAGE);
        }

        const entries: Array<[string, ProvisionResult]> = [];
        let createdAny = false;
        for (const [oid, account] of pending) {
          const result =
            account ??
            (await createEmployeeInTx(tx, oid, employeesByOid.get(oid)!));
          if (result.banned) {
            throw new UserError(BANNED_INTERVIEWER_MESSAGE);
          }
          if (result.created) {
            createdAny = true;
          }
          entries.push([oid, result]);
        }
        return { entries, createdAny };
      });

    let batch: {
      entries: Array<[string, ProvisionResult]>;
      createdAny: boolean;
    };
    try {
      batch = await runBatch();
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
      try {
        batch = await runBatch();
      } catch (retryError) {
        if (!isUniqueConstraintError(retryError)) {
          throw retryError;
        }
        throw new UserError(UNLINKED_EMAIL_MESSAGE);
      }
    }

    for (const [oid, result] of batch.entries) {
      resolvedByOid.set(oid, result);
    }
    provisionedAny = batch.createdAny;
  }

  const resolvedIds: string[] = [];
  const seenIds = new Set<string>();
  for (const ref of uniqueRefs) {
    const localId = isEntraRef(ref)
      ? resolvedByOid.get(parseEntraRef(ref)!)!.userId
      : ref;

    if (!seenIds.has(localId)) {
      seenIds.add(localId);
      resolvedIds.push(localId);
    }
  }

  return { ids: resolvedIds, provisionedAny };
}
