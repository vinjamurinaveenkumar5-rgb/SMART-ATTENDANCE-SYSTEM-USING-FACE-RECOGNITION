import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * Never throw at import time — a throw here makes Next.js render an HTML error
 * page for API routes, which breaks `response.json()` on the client with
 * "Unexpected token '<'". Instead we fall back to the standard local URL and
 * surface a friendly JSON error from the route handler.
 */
export const DEFAULT_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

export const databaseUrl = process.env.DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;

export const usingFallbackUrl = !process.env.DATABASE_URL?.trim();

const globalForDb = globalThis as typeof globalThis & {
  __smartAttendancePool?: Pool;
};

export const pool =
  globalForDb.__smartAttendancePool ??
  new Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 30000,
  });

// A pool-level error listener prevents unhandled 'error' events from crashing
// the Node process when Postgres drops an idle client.
pool.on("error", (err) => {
  console.error("[db] idle client error:", err.message);
});

if (process.env.NODE_ENV !== "production") {
  globalForDb.__smartAttendancePool = pool;
}

export const db = drizzle(pool);

export function describeDbError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string } | null)?.code;

  if (code === "ECONNREFUSED" || message.includes("ECONNREFUSED")) {
    return `Cannot reach PostgreSQL at ${databaseUrl.replace(/:[^:@/]*@/, ":****@")}. Start your PostgreSQL server (or Docker container) and refresh.`;
  }
  if (code === "28P01" || message.includes("password authentication failed")) {
    return "PostgreSQL rejected the username/password. Update DATABASE_URL in your .env file.";
  }
  if (code === "3D000" || message.includes("does not exist")) {
    return 'The database does not exist yet. Create it with: createdb app_db  (or  psql -U postgres -c "CREATE DATABASE app_db;")';
  }
  if (code === "ENOTFOUND") {
    return "The database host in DATABASE_URL could not be resolved. Check the hostname.";
  }
  return message || "Unknown database error.";
}
