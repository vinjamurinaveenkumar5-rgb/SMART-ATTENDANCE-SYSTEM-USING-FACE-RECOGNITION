import { db } from "@/db";
import { students, attendance } from "@/db/schema";
import { and, eq, asc, gte, lte } from "drizzle-orm";
import { todayISO, isValidDay } from "@/lib/date";
import { ensureSchema } from "@/db/ensure";
import { describeDbError } from "@/db";

export const dynamic = "force-dynamic";

function csvEscape(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export async function GET(request: Request) {
  try {
    await ensureSchema();

    const url = new URL(request.url);
    const dayParam = url.searchParams.get("day");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");

    const lines = [
      "Student Name,Roll No,Class,Date,Time,Status,Confidence,Device",
    ];

    if (isValidDay(from) && isValidDay(to)) {
      const rows = await db
        .select({
          name: students.name,
          rollNo: students.rollNo,
          className: students.className,
          day: attendance.day,
          markedAt: attendance.markedAt,
          status: attendance.status,
          confidence: attendance.confidence,
          method: attendance.method,
        })
        .from(attendance)
        .innerJoin(students, eq(students.id, attendance.studentId))
        .where(and(gte(attendance.day, from), lte(attendance.day, to)))
        .orderBy(asc(attendance.day), asc(students.name));

      for (const r of rows) {
        lines.push(
          [
            csvEscape(r.name),
            csvEscape(r.rollNo),
            csvEscape(r.className),
            r.day,
            r.markedAt ? r.markedAt.toLocaleTimeString("en-US") : "",
            r.status,
            r.confidence != null ? `${Math.round(r.confidence * 100)}%` : "",
            r.method,
          ].join(","),
        );
      }
    } else {
      const day = isValidDay(dayParam) ? dayParam : todayISO();
      const rows = await db
        .select({
          name: students.name,
          rollNo: students.rollNo,
          className: students.className,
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

      for (const r of rows) {
        lines.push(
          [
            csvEscape(r.name),
            csvEscape(r.rollNo),
            csvEscape(r.className),
            day,
            r.markedAt ? r.markedAt.toLocaleTimeString("en-US") : "",
            r.status ?? "absent",
            r.confidence != null ? `${Math.round(r.confidence * 100)}%` : "",
            r.method ?? "-",
          ].join(","),
        );
      }
    }

    return new Response(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="attendance-${dayParam ?? todayISO()}.csv"`,
      },
    });
  } catch (error) {
    return Response.json(
      { error: describeDbError(error), code: "EXPORT_FAILED" },
      { status: 503 },
    );
  }
}
