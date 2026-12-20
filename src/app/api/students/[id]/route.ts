import { NextResponse } from "next/server";
import { db } from "@/db";
import { students } from "@/db/schema";
import { eq } from "drizzle-orm";
import { apiHandler, readJson } from "@/lib/api-route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = apiHandler<Ctx>(async (_request, { params }) => {
  const { id } = await params;
  const studentId = Number(id);
  if (!Number.isFinite(studentId)) {
    return NextResponse.json({ error: "Invalid student id." }, { status: 400 });
  }
  await db.delete(students).where(eq(students.id, studentId));
  return NextResponse.json({ ok: true });
});

export const PATCH = apiHandler<Ctx>(async (request, { params }) => {
  const { id } = await params;
  const studentId = Number(id);
  if (!Number.isFinite(studentId)) {
    return NextResponse.json({ error: "Invalid student id." }, { status: 400 });
  }

  const body = await readJson<{
    name?: string;
    rollNo?: string;
    className?: string;
    email?: string;
  }>(request);

  const patch: Record<string, string | null> = {};
  if (body?.name?.trim()) patch.name = body.name.trim();
  if (body?.rollNo?.trim()) patch.rollNo = body.rollNo.trim();
  if (body?.className?.trim()) patch.className = body.className.trim();
  if (typeof body?.email === "string") patch.email = body.email.trim() || null;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  const [updated] = await db
    .update(students)
    .set(patch)
    .where(eq(students.id, studentId))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  return NextResponse.json({ student: updated });
});
