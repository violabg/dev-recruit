import "./load-env";
import { db } from "../lib/db";
import { databasePool } from "../lib/db-pool";
import { logger } from "../lib/services/logger";
import {
  getDirectoryEmployeeByEmail,
  isMicrosoftDirectoryConfigured,
} from "../lib/services/microsoft-directory";

/**
 * Explicitly links an existing local user account to its real Microsoft Entra
 * ID employee (preserving actor, role, banned status and all domain records),
 * replacing legacy non-Microsoft accounts and revoking legacy sessions.
 *
 * Usage: pnpm user:link-entra <email>
 */
async function main() {
  const email = process.argv[2];
  if (!email || email.startsWith("--")) {
    logger.error("Uso: pnpm user:link-entra <email>");
    process.exitCode = 1;
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.error("DATABASE_URL non impostata");
    process.exitCode = 1;
    return;
  }
  if (!isMicrosoftDirectoryConfigured()) {
    logger.error("Directory Microsoft Entra ID non configurata");
    process.exitCode = 1;
    return;
  }

  // Host only: never log credentials from the connection string
  logger.warn("Database di destinazione", { host: new URL(databaseUrl).host });

  try {
    const employee = await getDirectoryEmployeeByEmail(normalizedEmail);
    if (!employee) {
      throw new Error(
        `Dipendente Spindox non trovato o non attivo per ${normalizedEmail}`,
      );
    }

    const result = await db.transaction(async (tx) => {
      const localUser = await tx.orm.public.User.where({
        email: normalizedEmail,
      })
        .select("id", "email", "actor")
        .include("accounts", (a) => a.select("id", "providerId", "accountId"))
        .first();
      if (!localUser) {
        throw new Error(`Nessun utente locale con email ${normalizedEmail}`);
      }

      const existingMs = localUser.accounts.find(
        (acc) => acc.providerId === "microsoft",
      );
      if (existingMs) {
        if (existingMs.accountId.toLowerCase() === employee.oid) {
          return {
            status: "already-linked" as const,
            userId: localUser.id,
            email: localUser.email,
            actor: localUser.actor,
            removedLegacyAccounts: 0,
            removedSessions: 0,
          };
        }
        throw new Error(
          `L'utente ${normalizedEmail} è già collegato a un altro oid Microsoft`,
        );
      }

      const oidOwner = await tx.orm.public.Account.where({
        providerId: "microsoft",
        accountId: employee.oid,
      })
        .select("userId")
        .first();
      if (oidOwner && oidOwner.userId !== localUser.id) {
        throw new Error(
          `L'oid Microsoft ${employee.oid} è già collegato a un altro utente (${oidOwner.userId})`,
        );
      }

      const deletedAccounts = await tx.orm.public.Account.where({
        userId: localUser.id,
      })
        .where((a) => a.providerId.neq("microsoft"))
        .deleteAndCount();
      const deletedSessions = await tx.orm.public.Session.where({
        userId: localUser.id,
      }).deleteAndCount();

      await tx.orm.public.Account.create({
        providerId: "microsoft",
        accountId: employee.oid,
        userId: localUser.id,
      });

      await tx.orm.public.User.where({ id: localUser.id }).updateFirst({
        name: employee.displayName,
        firstName: employee.firstName,
        lastName: employee.lastName,
        jobTitle: employee.jobTitle,
        department: employee.department,
        email: employee.email,
        emailVerified: true,
      });

      return {
        status: "linked" as const,
        userId: localUser.id,
        email: employee.email,
        actor: localUser.actor,
        removedLegacyAccounts: deletedAccounts,
        removedSessions: deletedSessions,
      };
    });

    logger.warn("Risultato collegamento Entra ID", result);
  } catch (error) {
    logger.error("Impossibile collegare l'account a Entra ID", {
      email: normalizedEmail,
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  } finally {
    await databasePool.end();
  }
}

main();
