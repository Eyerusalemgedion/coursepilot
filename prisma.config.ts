// Prisma CLI configuration (Prisma 7). The CLI does not read .env by itself,
// so we load it here. DATABASE_URL points at the database to migrate.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
