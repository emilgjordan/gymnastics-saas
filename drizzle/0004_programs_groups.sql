CREATE TYPE "public"."group_kind" AS ENUM('team', 'class');--> statement-breakpoint
CREATE TABLE "athlete_level" (
	"athlete_id" text NOT NULL,
	"program_id" text NOT NULL,
	"level_id" text NOT NULL,
	CONSTRAINT "athlete_level_athlete_id_program_id_pk" PRIMARY KEY("athlete_id","program_id")
);
--> statement-breakpoint
CREATE TABLE "gym_group" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"kind" "group_kind" NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"level_id" text,
	"min_age" smallint,
	"max_age" smallint,
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_coach" (
	"group_id" text NOT NULL,
	"member_id" text NOT NULL,
	CONSTRAINT "group_coach_group_id_member_id_pk" PRIMARY KEY("group_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "group_meeting" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"weekday" smallint NOT NULL,
	"start_time" time NOT NULL,
	"duration_minutes" integer NOT NULL,
	CONSTRAINT "group_meeting_weekday_check" CHECK ("group_meeting"."weekday" between 1 and 7),
	CONSTRAINT "group_meeting_duration_check" CHECK ("group_meeting"."duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "group_member" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"athlete_id" text NOT NULL,
	"joined_on" date DEFAULT current_date NOT NULL,
	"left_on" date
);
--> statement-breakpoint
CREATE TABLE "program" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "level" ADD COLUMN "program_id" text;--> statement-breakpoint
-- Moved up by hand: the unique constraint must exist before athlete_level's composite FK.
ALTER TABLE "level" ADD CONSTRAINT "level_id_program_unique" UNIQUE("id","program_id");--> statement-breakpoint
ALTER TABLE "athlete_level" ADD CONSTRAINT "athlete_level_athlete_id_athlete_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athlete"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_level" ADD CONSTRAINT "athlete_level_program_id_program_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."program"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_level" ADD CONSTRAINT "athlete_level_level_program_fk" FOREIGN KEY ("level_id","program_id") REFERENCES "public"."level"("id","program_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gym_group" ADD CONSTRAINT "gym_group_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gym_group" ADD CONSTRAINT "gym_group_level_id_level_id_fk" FOREIGN KEY ("level_id") REFERENCES "public"."level"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_coach" ADD CONSTRAINT "group_coach_group_id_gym_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."gym_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_coach" ADD CONSTRAINT "group_coach_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_meeting" ADD CONSTRAINT "group_meeting_group_id_gym_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."gym_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_group_id_gym_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."gym_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_athlete_id_athlete_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athlete"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program" ADD CONSTRAINT "program_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "athlete_level_level_idx" ON "athlete_level" USING btree ("level_id");--> statement-breakpoint
CREATE INDEX "gym_group_gym_kind_idx" ON "gym_group" USING btree ("gym_id","kind");--> statement-breakpoint
CREATE INDEX "group_meeting_group_idx" ON "group_meeting" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_member_current_idx" ON "group_member" USING btree ("group_id","athlete_id") WHERE "group_member"."left_on" is null;--> statement-breakpoint
CREATE INDEX "group_member_athlete_idx" ON "group_member" USING btree ("athlete_id");--> statement-breakpoint
CREATE INDEX "program_gym_idx" ON "program" USING btree ("gym_id");--> statement-breakpoint
ALTER TABLE "level" ADD CONSTRAINT "level_program_id_program_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."program"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "level_program_idx" ON "level" USING btree ("program_id");
