import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from './db';
import { athlete, skill, skillLog, user, level, type SkillStatus, program } from './db/schema';
import { levelLabelSql } from './levelLabel';

/** Recent status changes (not notes) for the dashboard-style activity list. */
export async function recentActivity(
	gymId: string,
	opts: { athleteId?: string; limit?: number } = {}
) {
	return db
		.select({
			id: skillLog.id,
			athleteId: athlete.id,
			athleteName: athlete.name,
			skillName: skill.name,
			levelName: levelLabelSql,
			from: sql<SkillStatus>`${skillLog.fromStatus}`,
			to: sql<SkillStatus>`${skillLog.toStatus}`,
			by: user.name,
			at: skillLog.createdAt
		})
		.from(skillLog)
		.innerJoin(athlete, eq(athlete.id, skillLog.athleteId))
		.innerJoin(skill, eq(skill.id, skillLog.skillId))
		.innerJoin(level, eq(level.id, skill.levelId))
		.innerJoin(program, eq(program.id, level.programId))
		.leftJoin(user, eq(user.id, skillLog.byUserId))
		.where(
			and(
				eq(skillLog.gymId, gymId),
				eq(skillLog.type, 'status_change'),
				opts.athleteId ? eq(skillLog.athleteId, opts.athleteId) : undefined
			)
		)
		.orderBy(desc(skillLog.createdAt))
		.limit(opts.limit ?? 15);
}

export async function masteredSince(gymId: string, since: Date) {
	const [row] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(skillLog)
		.where(
			and(
				eq(skillLog.gymId, gymId),
				eq(skillLog.toStatus, 'mastered'),
				gte(skillLog.createdAt, since)
			)
		);
	return row?.n ?? 0;
}
