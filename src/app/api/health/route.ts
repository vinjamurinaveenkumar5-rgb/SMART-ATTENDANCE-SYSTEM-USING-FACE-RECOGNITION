import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db, databaseUrl, usingFallbackUrl, describeDbError } from "@/db";
import { ensureSchema } from "@/db/ensure";

export const dynamic = "force-dynamic";

function safeUrl(url: string) {
  return url.replace(/:\/\/([^:]+):[^@]*@/, "://$1:****@");
}

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    await ensureSchema();
    return NextResponse.json({
      ok: true,
      database: { connected: true, url: safeUrl(databaseUrl), usingFallbackUrl },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        database: {
          connected: false,
          url: safeUrl(databaseUrl),
          usingFallbackUrl,
          error: describeDbError(error),
        },
      },
      { status: 503 },
    );
  }
}
