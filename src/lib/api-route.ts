import { NextResponse } from "next/server";
import { ensureSchema, resetSchemaCache, isMissingTableError } from "@/db/ensure";
import { describeDbError } from "@/db";

/**
 * Wraps a route handler so that:
 *  - the database schema exists before the handler runs,
 *  - a missing table self-heals (schema is recreated and the handler retried),
 *  - ANY thrown error becomes a JSON response (never an HTML error page),
 *    which is what previously caused
 *    "Failed to execute 'json' on 'Response': Unexpected token '<'".
 */
export function apiHandler<C>(
  handler: (request: Request, context: C) => Promise<Response> | Response,
) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      await ensureSchema();
    } catch (error) {
      console.error("[api] database unavailable:", error);
      return NextResponse.json(
        {
          error: describeDbError(error),
          code: "DB_UNAVAILABLE",
          hint: "Check that PostgreSQL is running and DATABASE_URL in your .env file is correct.",
        },
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }

    try {
      return await handler(request, context);
    } catch (error) {
      // Tables were dropped or never created in this database — rebuild once.
      if (isMissingTableError(error)) {
        try {
          resetSchemaCache();
          await ensureSchema();
          return await handler(request, context);
        } catch (retryError) {
          console.error("[api] retry after schema rebuild failed:", retryError);
          return NextResponse.json(
            { error: describeDbError(retryError), code: "SERVER_ERROR" },
            { status: 500 },
          );
        }
      }

      console.error("[api] handler failed:", error);
      return NextResponse.json(
        { error: describeDbError(error), code: "SERVER_ERROR" },
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }
  };
}

export async function readJson<T = Record<string, unknown>>(
  request: Request,
): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}
