-- Copy each existing per-skill note into the history as its first note entry,
-- dated at the row's last update and attributed to whoever last updated it.
-- athlete_skill.note is left in place (deprecated) and dropped in a later migration.
INSERT INTO "skill_log" ("id", "gym_id", "athlete_id", "skill_id", "type", "body", "by_user_id", "created_at")
SELECT gen_random_uuid()::text, a."gym_id", s."athlete_id", s."skill_id", 'note', btrim(s."note"), s."updated_by", s."updated_at"
FROM "athlete_skill" s
JOIN "athlete" a ON a."id" = s."athlete_id"
WHERE nullif(btrim(s."note"), '') IS NOT NULL;
