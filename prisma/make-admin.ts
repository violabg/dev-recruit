import "./load-env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/prisma/client.js";
import { logger } from "../lib/services/logger";
import {
  ensureMicrosoftDirectoryUser,
  getDirectoryEmployeeByEmail,
  isMicrosoftDirectoryConfigured,
} from "../lib/services/microsoft-directory";
import { makeAdmin } from "../lib/services/users";

/**
 * Sets the first administrator of a database. When Microsoft Entra ID is
 * configured, it resolves the active employee in Graph first, ensures the
 * immutable OID binding (refusing unlinked email collisions), and promotes
 * that exact bound account.
 *
 * Usage: pnpm user:make-admin <email>
 * DATABASE_URL decides the database (.env.local wins over .env).
 */
async function main() {
  const email = process.argv[2];
  if (!email || email.startsWith("--")) {
    logger.error("Uso: pnpm user:make-admin <email>");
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

  // Host only: never log the user or the password of the connection string
  logger.warn("Database di destinazione", { host: new URL(databaseUrl).host });

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter });

  try {
    let targetEmail = normalizedEmail;

    if (isMicrosoftDirectoryConfigured()) {
      const employee = await getDirectoryEmployeeByEmail(normalizedEmail);
      if (!employee) {
        throw new Error(
          `Dipendente Spindox non trovato o non attivo per ${normalizedEmail}`,
        );
      }

      const provisioned = await ensureMicrosoftDirectoryUser(
        prisma,
        employee.oid,
      );
      if (provisioned.created) {
        logger.warn("Utente pre-registrato da Microsoft Entra ID", {
          email: employee.email,
        });
      }

      const boundUser = await prisma.user.findUnique({
        where: { id: provisioned.userId },
        select: { email: true },
      });
      if (!boundUser) {
        throw new Error("Account collegato non trovato dopo la verifica Entra");
      }
      targetEmail = boundUser.email;
    }

    const result = await makeAdmin(prisma, targetEmail);
    if (result.status === "promoted") {
      logger.warn(
        "Utente promosso ad amministratore (email verificata, account attivo)",
        { email: result.email },
      );
    } else {
      logger.warn("L'utente era già amministratore", { email: result.email });
    }
  } catch (error) {
    logger.error("Impossibile impostare l'amministratore", {
      email: normalizedEmail,
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
