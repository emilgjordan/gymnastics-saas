import { sql } from 'drizzle-orm';
import { level, program } from './db/schema';

/**
 * A level's display name in SQL: "Program · Level" when the gym has more than one program
 * (level names can repeat across programs), else just the level name.
 * The query must join `program` on `level.program_id`.
 */
export const levelLabelSql = sql<string>`case when (select count(*) from ${program} p2 where p2.gym_id = ${level.gymId}) > 1 then ${program.name} || ' · ' || ${level.name} else ${level.name} end`;
