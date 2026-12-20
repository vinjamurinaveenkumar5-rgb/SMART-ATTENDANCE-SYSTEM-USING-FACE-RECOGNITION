import { NextResponse } from "next/server";
import { db } from "@/db";
import { students, faceSamples } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { apiHandler } from "@/lib/api-route";
import type { LabeledDescriptor } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async () => {
  const rows = await db
    .select({
      studentId: students.id,
      name: students.name,
      rollNo: students.rollNo,
      descriptor: faceSamples.descriptor,
    })
    .from(faceSamples)
    .innerJoin(students, eq(students.id, faceSamples.studentId))
    .orderBy(asc(students.id));

  const map = new Map<number, LabeledDescriptor>();
  for (const row of rows) {
    const entry = map.get(row.studentId) ?? {
      studentId: row.studentId,
      name: row.name,
      rollNo: row.rollNo,
      descriptors: [],
    };
    const descriptor = row.descriptor as number[];
    if (Array.isArray(descriptor) && descriptor.length === 128) {
      entry.descriptors.push(descriptor);
    }
    map.set(row.studentId, entry);
  }

  return NextResponse.json({
    labeled: Array.from(map.values()).filter((l) => l.descriptors.length > 0),
  });
});
