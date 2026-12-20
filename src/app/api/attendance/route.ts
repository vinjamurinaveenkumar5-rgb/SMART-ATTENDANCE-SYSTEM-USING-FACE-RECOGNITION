import { NextResponse } from "next/server";
import { db } from "@/db";
import { students, attendance, recognitionLogs } from "@/db/schema";
import { and, eq, sql, asc } from "drizzle-orm";
import { todayISO, isValidDay } from "@/lib/date";
import { apiHandler, readJson } from "@/lib/api-route";
import type { AttendanceRow, AttendanceStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

async function rowsForDay(day: string): Promise<AttendanceRow[]> {
  const rows = await db
    .select({
      id: attendance.id,
      studentId: students.id,
      name: students.name,
      rollNo: students.rollNo,
      className: students.className,
      thumbnail: students.thumbnail,
      markedAt: attendance.markedAt,
      status: attendance.status,
      confidence: attendance.confidence,
      method: attendance.method,
    })
    .from(students)
    .leftJoin(
      attendance,
      and(eq(attendance.studentId, students.id), eq(attendance.day, day)),
    )
    .orderBy(asc(students.name));

  return rows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    name: r.name,
    rollNo: r.rollNo,
    className: r.className,
    thumbnail: r.thumbnail,
    day,
    markedAt: r.markedAt ? r.markedAt.toISOString() : null,
    status: (r.status as AttendanceStatus) ?? "absent",
    confidence: r.confidence,
    method: r.method ?? "—",
  }));
}

export const GET = apiHandler(async (request: Request) => {
  const url = new URL(request.url);
  const dayParam = url.searchParams.get("day");
  const day = isValidDay(dayParam) ? dayParam : todayISO();
  const status = url.searchParams.get("status");
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();

  let rows = await rowsForDay(day);
  if (status === "present" || status === "absent") {
    rows = rows.filter((r) => r.status === status);
  }
  if (q) {
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.rollNo.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q),
    );
  }

  return NextResponse.json({ day, rows });
});

/** Mark a recognized student present (idempotent per day). */
export const POST = apiHandler(async (request: Request) => {
  const body = await readJson<{
    studentId?: number;
    day?: string;
    status?: string;
    method?: string;
    confidence?: number;
    distance?: number;
    log?: boolean;
  }>(request);

  const studentId = Number(body?.studentId);
  if (!Number.isFinite(studentId)) {
    return NextResponse.json({ error: "studentId is required." }, { status: 400 });
  }

  const day = isValidDay(body?.day) ? body.day : todayISO();
  const status: AttendanceStatus = body?.status === "absent" ? "absent" : "present";
  const method = body?.method?.trim() || "laptop-camera";
  const confidence =
    typeof body?.confidence === "number" && Number.isFinite(body.confidence)
      ? Math.max(0, Math.min(1, body.confidence))
      : null;

  const student = (
    await db.select().from(students).where(eq(students.id, studentId)).limit(1)
  )[0];

  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const existing = (
    await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.studentId, studentId), eq(attendance.day, day)))
      .limit(1)
  )[0];

  let alreadyMarked = false;
  let record;

  if (existing) {
    if (existing.status === "present" && status === "present") {
      alreadyMarked = true;
      record = existing;
    } else {
      record = (
        await db
          .update(attendance)
          .set({ status, method, confidence, markedAt: new Date() })
          .where(eq(attendance.id, existing.id))
          .returning()
      )[0];
    }
  } else {
    record = (
      await db
        .insert(attendance)
        .values({ studentId, day, status, method, confidence })
        .returning()
    )[0];
  }

  if (body?.log !== false) {
    await db.insert(recognitionLogs).values({
      studentId,
      label: `${student.name} (${student.rollNo})`,
      distance: typeof body?.distance === "number" ? body.distance : null,
      outcome: "matched",
      device: method,
    });
  }

  return NextResponse.json({
    ok: true,
    alreadyMarked,
    record: record
      ? { ...record, markedAt: record.markedAt.toISOString() }
      : null,
    student: { id: student.id, name: student.name, rollNo: student.rollNo },
  });
});

/** Finalize the day: everyone without a record becomes absent. */
export const PUT = apiHandler(async (request: Request) => {
  const body = await readJson<{ day?: string }>(request);
  const day = isValidDay(body?.day) ? body.day : todayISO();

  const inserted = await db.execute(sql`
    insert into attendance (student_id, day, status, method, marked_at)
    select s.id, ${day}::date, 'absent', 'auto', now()
    from students s
    where not exists (
      select 1 from attendance a where a.student_id = s.id and a.day = ${day}::date
    )
    returning id
  `);

  const rows = await rowsForDay(day);
  return NextResponse.json({
    ok: true,
    day,
    markedAbsent: inserted.rowCount ?? 0,
    rows,
  });
});
