CREATE TYPE "public"."skill_event_type" AS ENUM('status_change', 'note');--> statement-breakpoint
DROP INDEX "skill_log_athlete_idx";--> statement-breakpoint
ALTER TABLE "skill_log" ALTER COLUMN "from_status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "skill_log" ALTER COLUMN "to_status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "skill_log" ADD COLUMN "seq" bigint NOT NULL GENERATED ALWAYS AS IDENTITY (sequence name "skill_log_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1);--> statement-breakpoint
ALTER TABLE "skill_log" ADD COLUMN "type" "skill_event_type" DEFAULT 'status_change' NOT NULL;--> statement-breakpoint
ALTER TABLE "skill_log" ADD COLUMN "body" text;--> statement-breakpoint
ALTER TABLE "skill_log" ADD COLUMN "edited_at" timestamp;--> statement-breakpoint
CREATE INDEX "skill_log_athlete_time_idx" ON "skill_log" USING btree ("athlete_id","created_at","seq");--> statement-breakpoint
CREATE INDEX "skill_log_athlete_skill_time_idx" ON "skill_log" USING btree ("athlete_id","skill_id","created_at","seq");--> statement-breakpoint
ALTER TABLE "skill_log" ADD CONSTRAINT "skill_log_shape_check" CHECK (("skill_log"."type" = 'status_change' and "skill_log"."from_status" is not null and "skill_log"."to_status" is not null and "skill_log"."body" is null) or ("skill_log"."type" = 'note' and "skill_log"."body" is not null and "skill_log"."from_status" is null and "skill_log"."to_status" is null));