import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { PrismaClient } from "./prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaCtor?: typeof PrismaClient;
};

function createPrismaClient() {
  // Neon recommends TCP (node-postgres) + a pool on Vercel Fluid compute:
  // warm instances reuse connections instead of paying the handshake per request.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  // Lets Vercel close idle connections gracefully before an instance is
  // suspended (no leaked connections). No-op outside Vercel.
  attachDatabasePool(pool);

  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

// Recreate the cached dev client after `prisma generate` swaps the generated class
if (
  process.env.NODE_ENV !== "production" &&
  globalForPrisma.prisma !== undefined &&
  globalForPrisma.prismaCtor !== PrismaClient
) {
  void globalForPrisma.prisma.$disconnect().catch(() => {});
  globalForPrisma.prisma = undefined;
}

const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaCtor = PrismaClient;
}

export default prisma;
