import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { databasePool } from "./db-pool";
import type { Contract } from "./prisma8/contract";
import contractJson from "./prisma8/contract.json" with { type: "json" };

/** The Prisma 8 client: query models through `db.orm.public.<Model>`. */
export const db = postgres({
  contract: contractFromJson<Contract>(contractJson),
  pg: databasePool,
});
