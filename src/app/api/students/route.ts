import { NextResponse } from "next/server";
import { db } from "@/db";
import { students, faceSamples } from "@/db/schema";
import { sql, desc, eq } from "drizzle-orm";
import { apiHandler, readJson } from "@/lib/api-route";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async () => {
  const rows = await db
    .select({
      id: students.id,
      name: students.name,
      rollNo: students.rollNo,
      className: students.className,
      email: students.email,
      thumbnail: students.thumbnail,
      createdAt: students.createdAt,
      samples: sql<number>`cast(count(${faceSamples.id}) as int)`,
    })
    .from(students)
    .leftJoin(faceSamples, eq(faceSamples.studentId, students.id))
    .groupBy(students.id)
    .orderBy(desc(students.createdAt));

  return NextResponse.json({
    students: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
  });
});

export const POST = apiHandler(async (request: Request) => {
  const body = await readJson<{
    name?: string;
    rollNo?: string;
    className?: string;
    email?: string;
  }>(request);

  if (!body || typeof body.name !== "string" || !body.name.trim()) {
    return NextResponse.json({ error: "Student name is required." }, { status: 400 });
  }

  const name = body.name.trim();
  const rollNo =
    body.rollNo?.trim() ||
    name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) ||
    "STUDENT";
  const className = body.className?.trim() || "General";

  const existing = await db
    .select()
    .from(students)
    .where(eq(students.rollNo, rollNo))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: `Roll number ${rollNo} already exists.` },
      { status: 409 },
    );
  }

  const [created] = await db
    .insert(students)
    .values({ name, rollNo, className, email: body.email?.trim() || null })
    .returning();

  return NextResponse.json({ student: created }, { status: 201 });
});
