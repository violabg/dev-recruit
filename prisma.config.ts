import { defineConfig as defineOrmConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";
import "./prisma/load-env";

export default definePrismaConfig({
  orm: defineOrmConfig({
    contract: "prisma/contract.prisma",
    output: "lib/prisma",
    migrations: { dir: "prisma/migrations" },
    db: { connection: process.env.DATABASE_URL },
  }),
});
