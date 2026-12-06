import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DbClient = PostgresJsDatabase<typeof schema>;

let cachedClient: ReturnType<typeof postgres> | null = null;
let cachedDb: DbClient | null = null;

/**
 * Lazily initialize and return the Drizzle PostgreSQL instance.
 */
export function getDb(): DbClient {
  if (cachedDb) {
    return cachedDb;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is not set");
  }

  cachedClient = postgres(databaseUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 5,
  });
  cachedDb = drizzle(cachedClient, { schema });
  return cachedDb;
}

export type DbHealthStatus =
  { status: "connected" } | { status: "unconfigured" } | { status: "error"; message: string };

/**
 * Verify PostgreSQL connectivity for the /api/health endpoint.
 */
export async function checkDbHealth(): Promise<DbHealthStatus> {
  if (!process.env.DATABASE_URL) {
    return { status: "unconfigured" };
  }

  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return { status: "connected" };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Database connection failed",
    };
  }
}
