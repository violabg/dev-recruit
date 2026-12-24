import { PrismaPg } from "@prisma/adapter-pg";
import { databasePool } from "./db-pool";
import { PrismaClient } from "./prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaCtor?: typeof PrismaClient;
};

function createPrismaClient() {
  return new PrismaClient({ adapter: new PrismaPg(databasePool) });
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
