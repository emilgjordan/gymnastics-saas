-- Teams moved to gym_group/group_coach and levels to athlete_level in 0004/0005; nothing reads these any more.
ALTER TABLE "athlete" DROP CONSTRAINT IF EXISTS "athlete_team_id_team_id_fk";--> statement-breakpoint
ALTER TABLE "athlete" DROP CONSTRAINT IF EXISTS "athlete_level_id_level_id_fk";--> statement-breakpoint
ALTER TABLE "athlete" DROP COLUMN IF EXISTS "team_id";--> statement-breakpoint
ALTER TABLE "athlete" DROP COLUMN IF EXISTS "level_id";--> statement-breakpoint
DROP TABLE IF EXISTS "team_coach";--> statement-breakpoint
DROP TABLE IF EXISTS "team";
