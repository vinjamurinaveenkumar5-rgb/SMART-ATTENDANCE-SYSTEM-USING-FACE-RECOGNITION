import { NextResponse } from "next/server";
import { db } from "@/db";
import { students, faceSamples } from "@/db/schema";
import { eq } from "drizzle-orm";
import { apiHandler, readJson } from "@/lib/api-route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type IncomingSample = { descriptor: number[]; sourceFile?: string };
type IncomingPerson = {
  name: string;
  rollNo?: string;
  className?: string;
  email?: string;
  thumbnail?: string;
  samples: IncomingSample[];
};

function slugRoll(name: string) {
  return (
    name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "STUDENT"
  );
}

export const POST = apiHandler(async (request: Request) => {
  const body = await readJson<{ people?: IncomingPerson[] }>(request);
  const people = Array.isArray(body?.people) ? body.people : [];

  if (people.length === 0) {
    return NextResponse.json(
      { error: "No people supplied for enrollment." },
      { status: 400 },
    );
  }

  const enrolled: {
    name: string;
    rollNo: string;
    studentId: number;
    added: number;
    created: boolean;
  }[] = [];

  for (const person of people) {
    const name = String(person?.name ?? "").trim();
    if (!name) continue;

    const validSamples = (person.samples ?? []).filter(
      (s) =>
        Array.isArray(s?.descriptor) &&
        s.descriptor.length === 128 &&
        s.descriptor.every((n) => typeof n === "number" && Number.isFinite(n)),
    );

    const rollNo = person.rollNo?.trim() || slugRoll(name);
    const className = person.className?.trim() || "General";

    let student = (
      await db.select().from(students).where(eq(students.rollNo, rollNo)).limit(1)
    )[0];

    let created = false;
    if (!student) {
      student = (
        await db
          .insert(students)
          .values({
            name,
            rollNo,
            className,
            email: person.email?.trim() || null,
            thumbnail: person.thumbnail ?? null,
          })
          .returning()
      )[0];
      created = true;
    } else if (person.thumbnail && !student.thumbnail) {
      await db
        .update(students)
        .set({ thumbnail: person.thumbnail })
        .where(eq(students.id, student.id));
    }

    if (validSamples.length > 0) {
      // Insert in chunks so very large datasets don't exceed parameter limits.
      const chunkSize = 50;
      for (let i = 0; i < validSamples.length; i += chunkSize) {
        await db.insert(faceSamples).values(
          validSamples.slice(i, i + chunkSize).map((s) => ({
            studentId: student.id,
            descriptor: s.descriptor,
            sourceFile: s.sourceFile ?? null,
          })),
        );
      }
    }

    enrolled.push({
      name: student.name,
      rollNo: student.rollNo,
      studentId: student.id,
      added: validSamples.length,
      created,
    });
  }

  return NextResponse.json({ ok: true, enrolled });
});
