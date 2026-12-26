CREATE TABLE "attendance" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"day" date NOT NULL,
	"marked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'absent' NOT NULL,
	"confidence" real,
	"method" text DEFAULT 'laptop-camera' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "face_samples" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"descriptor" jsonb NOT NULL,
	"source_file" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recognition_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer,
	"label" text NOT NULL,
	"distance" real,
	"outcome" text NOT NULL,
	"device" text DEFAULT 'laptop-camera' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"roll_no" text NOT NULL,
	"class_name" text DEFAULT 'General' NOT NULL,
	"email" text,
	"thumbnail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "face_samples" ADD CONSTRAINT "face_samples_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recognition_logs" ADD CONSTRAINT "recognition_logs_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_student_day_unique" ON "attendance" USING btree ("student_id","day");--> statement-breakpoint
CREATE INDEX "face_samples_student_idx" ON "face_samples" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "students_roll_no_unique" ON "students" USING btree ("roll_no");