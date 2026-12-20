import { sql } from "drizzle-orm";
import { db } from "./index";

/**
 * Creates every table the app needs if they are missing. Runs once per server
 * process (cached promise) so a freshly cloned project works without having to
 * run `drizzle-kit push` manually.
 */
let ensurePromise: Promise<void> | null = null;

async function createSchema(): Promise<void> {
  await db.execute(sql`
    create table if not exists students (
      id serial primary key,
      name text not null,
      roll_no text not null,
      class_name text not null default 'General',
      email text,
      thumbnail text,
      created_at timestamptz not null default now()
    )
  `);
  await db.execute(sql`
    create unique index if not exists students_roll_no_unique on students (roll_no)
  `);

  await db.execute(sql`
    create table if not exists face_samples (
      id serial primary key,
      student_id integer not null references students(id) on delete cascade,
      descriptor jsonb not null,
      source_file text,
      created_at timestamptz not null default now()
    )
  `);
  await db.execute(sql`
    create index if not exists face_samples_student_idx on face_samples (student_id)
  `);

  await db.execute(sql`
    create table if not exists attendance (
      id serial primary key,
      student_id integer not null references students(id) on delete cascade,
      day date not null,
      marked_at timestamptz not null default now(),
      status text not null default 'absent',
      confidence real,
      method text not null default 'laptop-camera'
    )
  `);
  await db.execute(sql`
    create unique index if not exists attendance_student_day_unique
      on attendance (student_id, day)
  `);

  await db.execute(sql`
    create table if not exists recognition_logs (
      id serial primary key,
      student_id integer references students(id) on delete set null,
      label text not null,
      distance real,
      outcome text not null,
      device text not null default 'laptop-camera',
      created_at timestamptz not null default now()
    )
  `);
}

export function ensureSchema(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = createSchema().catch((error) => {
      // Reset so the next request retries (e.g. once Postgres is started).
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
}

/** Forget the cached result so the next call re-creates missing tables. */
export function resetSchemaCache(): void {
  ensurePromise = null;
}

/** Postgres error 42P01 = undefined_table. */
export function isMissingTableError(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } } | null;
  if (err?.code === "42P01" || err?.cause?.code === "42P01") return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /relation ".*" does not exist/i.test(message);
}
