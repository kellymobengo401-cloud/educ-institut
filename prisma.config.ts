import "dotenv/config";
import { defineConfig, env } from "prisma/config";

/** Configuration Prisma 7 : l'adresse de la base vient de DATABASE_URL (.env, jamais versionné). */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
