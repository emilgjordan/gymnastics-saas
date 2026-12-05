-- Copy the old one-ladder, one-team model into programs and groups. Nothing is dropped here:
-- athlete.level_id, athlete.team_id, team and team_coach stay (unused) until a follow-up migration.

-- Every gym gets one program, "Gymnastics", holding all of its existing levels.
INSERT INTO "program" ("id", "gym_id", "name", "sort_order")
SELECT gen_random_uuid()::text, g."id", 'Gymnastics', 0
FROM "gym" g
WHERE NOT EXISTS (SELECT 1 FROM "program" p WHERE p."gym_id" = g."id");
--> statement-breakpoint
UPDATE "level" l
SET "program_id" = p."id"
FROM "program" p
WHERE p."gym_id" = l."gym_id" AND l."program_id" IS NULL;
--> statement-breakpoint
-- athlete.level_id -> athlete_level in that program.
INSERT INTO "athlete_level" ("athlete_id", "program_id", "level_id")
SELECT a."id", l."program_id", l."id"
FROM "athlete" a
JOIN "level" l ON l."id" = a."level_id" AND l."gym_id" = a."gym_id"
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- team -> gym_group (kind 'team'), keeping the ids so /teams/<id> links still work.
INSERT INTO "gym_group" ("id", "gym_id", "kind", "name", "description", "created_at")
SELECT t."id", t."gym_id", 'team', t."name", t."description", t."created_at"
FROM "team" t
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "group_coach" ("group_id", "member_id")
SELECT tc."team_id", tc."member_id"
FROM "team_coach" tc
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- athlete.team_id -> current group membership, joined on the athlete's creation date.
INSERT INTO "group_member" ("id", "group_id", "athlete_id", "joined_on")
SELECT gen_random_uuid()::text, a."team_id", a."id", a."created_at"::date
FROM "athlete" a
WHERE a."team_id" IS NOT NULL;
