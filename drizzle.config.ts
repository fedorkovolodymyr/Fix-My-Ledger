import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/services/repositories/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/fix_my_ledger",
  },
  strict: true,
  verbose: true,
});
