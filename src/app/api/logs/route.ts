import { NextResponse } from "next/server";
import { db } from "@/db";
import { recognitionLogs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { apiHandler, readJson } from "@/lib/api-route";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async () => {
  const logs = await db
    .select()
    .from(recognitionLogs)
    .orderBy(desc(recognitionLogs.createdAt))
    .limit(60);

  return NextResponse.json({
    logs: logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
  });
});

/** Log an unknown / unregistered face detection. */
export const POST = apiHandler(async (request: Request) => {
  const body = await readJson<{ label?: string; distance?: number; device?: string }>(
    request,
  );

  const [log] = await db
    .insert(recognitionLogs)
    .values({
      studentId: null,
      label: body?.label?.trim() || "Unknown face",
      distance: typeof body?.distance === "number" ? body.distance : null,
      outcome: "unknown",
      device: body?.device?.trim() || "laptop-camera",
    })
    .returning();

  return NextResponse.json({ ok: true, log });
});
