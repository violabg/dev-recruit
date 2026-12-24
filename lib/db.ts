import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { databasePool } from "./db-pool";
import type { Contract } from "./prisma/contract";
import contractJson from "./prisma/contract.json" with { type: "json" };

/** The database client: query models through `db.orm.public.<Model>`. */
export const db = postgres({
  contract: contractFromJson<Contract>(contractJson),
  pg: databasePool,
});

/** The client itself, for the functions that open their own transaction */
export type Database = typeof db;

/** The client a `db.transaction` callback receives: its writes stand or fall together */
export type DbTransaction = Parameters<
  Parameters<Database["transaction"]>[0]
>[0];

/** The client or an open transaction, for the functions that run on either */
export type DbExecutor = Pick<Database, "orm"> | Pick<DbTransaction, "orm">;
