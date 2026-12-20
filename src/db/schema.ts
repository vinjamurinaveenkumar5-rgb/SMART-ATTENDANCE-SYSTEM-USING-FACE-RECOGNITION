import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  real,
  jsonb,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const students = pgTable(
  "students",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    rollNo: text("roll_no").notNull(),
    className: text("class_name").default("General").notNull(),
    email: text("email"),
    thumbnail: text("thumbnail"), // small base64 preview of enrolled face
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("students_roll_no_unique").on(t.rollNo)],
);

export const faceSamples = pgTable(
  "face_samples",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    descriptor: jsonb("descriptor").$type<number[]>().notNull(),
    sourceFile: text("source_file"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("face_samples_student_idx").on(t.studentId)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    markedAt: timestamp("marked_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    status: text("status").notNull().default("absent"), // present | absent
    confidence: real("confidence"),
    method: text("method").notNull().default("laptop-camera"), // laptop-camera | esp32-cam | manual | auto
  },
  (t) => [uniqueIndex("attendance_student_day_unique").on(t.studentId, t.day)],
);

export const recognitionLogs = pgTable("recognition_logs", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").references(() => students.id, {
    onDelete: "set null",
  }),
  label: text("label").notNull(),
  distance: real("distance"),
  outcome: text("outcome").notNull(), // matched | unknown
  device: text("device").notNull().default("laptop-camera"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Student = typeof students.$inferSelect;
export type Attendance = typeof attendance.$inferSelect;
export type RecognitionLog = typeof recognitionLogs.$inferSelect;
