import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

const globalForPool = globalThis as unknown as { databasePool?: Pool };

function createPool() {
  // Neon recommends TCP (node-postgres) + a pool on Vercel Fluid compute:
  // warm instances reuse connections instead of paying the handshake per request.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  // Lets Vercel close idle connections gracefully before an instance is
  // suspended (no leaked connections). No-op outside Vercel.
  attachDatabasePool(pool);

  return pool;
}

/** The one connection pool of the app, shared by both Prisma clients. */
export const databasePool = globalForPool.databasePool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForPool.databasePool = databasePool;
}
