import { NextResponse } from "next/server";
import { db } from "@/db";
import { students, attendance, faceSamples, recognitionLogs } from "@/db/schema";
import { and, eq, sql, desc } from "drizzle-orm";
import { todayISO, isValidDay } from "@/lib/date";
import { apiHandler } from "@/lib/api-route";
import type { DashboardStats } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async (request: Request) => {
  const url = new URL(request.url);
  const dayParam = url.searchParams.get("day");
  const day = isValidDay(dayParam) ? dayParam : todayISO();

  const [studentCount] = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(students);
  const [sampleCount] = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(faceSamples);
  const [presentCount] = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(attendance)
    .where(and(eq(attendance.day, day), eq(attendance.status, "present")));

  const logs = await db
    .select()
    .from(recognitionLogs)
    .orderBy(desc(recognitionLogs.createdAt))
    .limit(12);

  const weeklyRaw = await db.execute<{
    day: string;
    present: number;
    absent: number;
  }>(sql`
    select to_char(d.day, 'YYYY-MM-DD') as day,
           cast(coalesce(sum(case when a.status = 'present' then 1 else 0 end), 0) as int) as present,
           cast(coalesce(sum(case when a.status = 'absent' then 1 else 0 end), 0) as int) as absent
    from generate_series(${day}::date - interval '6 day', ${day}::date, interval '1 day') as d(day)
    left join attendance a on a.day = d.day
    group by d.day
    order by d.day
  `);

  const totalStudents = Number(studentCount?.count ?? 0);
  const present = Number(presentCount?.count ?? 0);
  const absent = Math.max(totalStudents - present, 0);

  const stats: DashboardStats = {
    day,
    totalStudents,
    present,
    absent,
    attendanceRate:
      totalStudents > 0 ? Math.round((present / totalStudents) * 100) : 0,
    totalSamples: Number(sampleCount?.count ?? 0),
    recentLogs: logs.map((l) => ({
      id: l.id,
      label: l.label,
      distance: l.distance,
      outcome: l.outcome,
      device: l.device,
      createdAt: l.createdAt.toISOString(),
    })),
    weekly: (weeklyRaw.rows ?? []).map((r) => ({
      day: r.day,
      present: Number(r.present),
      absent: Number(r.absent),
    })),
  };

  return NextResponse.json(stats);
});
