import "./load-env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/prisma/client";
import {
  HR_DEMO_MAIN_POSITION_ID,
  seedHrDemoIfMissing,
} from "../lib/demo/hr-demo-scenario";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const [branch, pdf] = process.argv.slice(2);
  const [target] = await db.$queryRaw<{ branch: string }[]>`
    SELECT current_setting('neon.branch_id', true) AS branch`;
  if (!branch || target.branch !== branch || process.env.POC_MODE !== "true") {
    throw new Error("Verifica il ramo Neon e la modalità POC.");
  }

  const result = await seedHrDemoIfMissing(db, { pdfPath: pdf });
  if (!result.created) {
    console.log("Scenario HR già presente. Nessun dato modificato.");
    return;
  }

  console.log("Scenario HR creato", HR_DEMO_MAIN_POSITION_ID);
}

main()
  .catch((error) => {
    console.error(
      error instanceof Error ? error.message : "Errore scenario HR",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
