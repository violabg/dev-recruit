import {
  defineConfig as defineOrmConfig,
  postgres17,
  postgresDriver,
  prisma7Schema,
} from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";
import "./prisma/load-env";

// Prisma 8 reads the same schema file as Prisma 7 (prisma7.config.ts), which
// owns the migrations until every query has moved.
export default definePrismaConfig({
  orm: defineOrmConfig({
    contract: prisma7Schema("prisma/schema.prisma", {
      requiredCapabilities: [...postgres17, ...postgresDriver],
    }),
    output: "lib/prisma8",
    db: { connection: process.env.DATABASE_URL },
  }),
});
