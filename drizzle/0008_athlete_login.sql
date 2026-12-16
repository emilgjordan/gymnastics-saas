-- Several logins per athlete: athlete.user_id (at most one login) becomes the athlete_login table.
-- Existing links become 'guardian' links with confirmed_at null ("linked before confirmations"):
-- the old invite was for the athlete "or their parent", and the login is meant to be the parent's.
-- Open athlete invites become parent invites; student invites without an athlete (never created by
-- the app) are removed.
--
-- To reverse by hand (keeps one login per athlete, the newest link):
--   ALTER TABLE "athlete" ADD COLUMN "user_id" text REFERENCES "user"("id") ON DELETE set null;
--   UPDATE "athlete" a SET "user_id" = l."user_id" FROM (
--     SELECT DISTINCT ON ("athlete_id") "athlete_id", "user_id" FROM "athlete_login"
--     ORDER BY "athlete_id", "created_at" DESC) l WHERE l."athlete_id" = a."id";
--   CREATE INDEX "athlete_user_idx" ON "athlete" ("user_id");
--   DROP TABLE "athlete_login"; then drop the four new invite columns, the two checks and
--   "invite_athlete_idx", and the type "athlete_login_relation".
CREATE TYPE "public"."athlete_login_relation" AS ENUM('guardian', 'self');--> statement-breakpoint
CREATE TABLE "athlete_login" (
	"athlete_id" text NOT NULL,
	"user_id" text NOT NULL,
	"relation" "athlete_login_relation" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	"invited_by" text,
	"age_confirmed_by" text,
	"age_confirmed_at" timestamp,
	CONSTRAINT "athlete_login_athlete_id_user_id_pk" PRIMARY KEY("athlete_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "athlete" DROP CONSTRAINT "athlete_user_id_user_id_fk";
--> statement-breakpoint
DROP INDEX "athlete_user_idx";--> statement-breakpoint
ALTER TABLE "invite" ADD COLUMN "relation" "athlete_login_relation";--> statement-breakpoint
ALTER TABLE "invite" ADD COLUMN "age_confirmed_by" text;--> statement-breakpoint
ALTER TABLE "invite" ADD COLUMN "age_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "invite" ADD COLUMN "refused_at" timestamp;--> statement-breakpoint
ALTER TABLE "athlete_login" ADD CONSTRAINT "athlete_login_athlete_id_athlete_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athlete"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_login" ADD CONSTRAINT "athlete_login_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_login" ADD CONSTRAINT "athlete_login_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_login" ADD CONSTRAINT "athlete_login_age_confirmed_by_user_id_fk" FOREIGN KEY ("age_confirmed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "athlete_login_user_idx" ON "athlete_login" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_age_confirmed_by_user_id_fk" FOREIGN KEY ("age_confirmed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invite_athlete_idx" ON "invite" USING btree ("athlete_id");--> statement-breakpoint
INSERT INTO "athlete_login" ("athlete_id", "user_id", "relation", "created_at")
SELECT "id", "user_id", 'guardian', now() FROM "athlete" WHERE "user_id" IS NOT NULL;--> statement-breakpoint
UPDATE "invite" SET "relation" = 'guardian' WHERE "athlete_id" IS NOT NULL;--> statement-breakpoint
DELETE FROM "invite" WHERE "athlete_id" IS NULL AND "role" = 'student';--> statement-breakpoint
ALTER TABLE "athlete" DROP COLUMN "user_id";--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_relation_check" CHECK (("invite"."athlete_id" is null and "invite"."relation" is null and "invite"."role" <> 'student') or ("invite"."athlete_id" is not null and "invite"."relation" is not null and "invite"."role" = 'student'));--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_self_only_check" CHECK ("invite"."relation" = 'self' or ("invite"."age_confirmed_at" is null and "invite"."refused_at" is null));