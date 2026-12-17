import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from './db';
import {
	apparatus,
	athlete,
	athleteLevel,
	athleteSkill,
	group,
	groupMember,
	gym,
	level,
	program,
	skill,
	skillLog
} from './db/schema';
import { nextLevelOf, summarize, type SkillStatus } from '$lib/progress';
import { localDate } from '$lib/schedule';

/** The database or an open transaction: helpers that take this can run inside the caller's transaction. */
export type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Create athletes (pasted names or a roster import), optionally at a level and in a class or team.
 * The one place athletes are created. The caller must have checked that the level and group belong
 * to `gymId` and that the group isn't archived. Returns the new ids in the order of `people`.
 */
export async function createAthletes(
	tx: DbOrTx,
	gymId: string,
	people: { name: string; birthYear: number | null }[],
	opts: { level?: { id: string; programId: string } | null; groupId?: string | null } = {}
) {
	if (!people.length) return [];
	const rows = await tx
		.insert(athlete)
		.values(people.map((p) => ({ gymId, name: p.name, birthYear: p.birthYear })))
		.returning({ id: athlete.id });
	const ids = rows.map((r) => r.id);
	const { level: lvl, groupId } = opts;
	if (lvl)
		await tx
			.insert(athleteLevel)
			.values(ids.map((athleteId) => ({ athleteId, programId: lvl.programId, levelId: lvl.id })));
	if (groupId) await addGroupMembers(tx, groupId, ids);
	return ids;
}

/**
 * Today's date ("2026-12-17") in the time zone of the gym that owns `groupId`: the day roster joins
 * and leaves are recorded on. Falls back to the database's own day (`current_date`, usually UTC) for a
 * gym with no time zone set. Worked out here rather than with Postgres `at time zone`, since Postgres
 * builds don't all know the older zone names browsers report (e.g. "Asia/Calcutta").
 */
export async function gymToday(tx: DbOrTx, groupId: string) {
	const [row] = await tx
		.select({ timeZone: gym.timeZone, dbToday: sql<string>`current_date::text` })
		.from(group)
		.innerJoin(gym, eq(gym.id, group.gymId))
		.where(eq(group.id, groupId));
	if (!row) throw new Error(`No group ${groupId}`);
	return localDate(row.timeZone) ?? row.dbToday;
}

/**
 * Add athletes to a group's current roster, joining on the gym's today; athletes already in it are
 * left as they are. Returns how many were added.
 */
export async function addGroupMembers(tx: DbOrTx, groupId: string, athleteIds: string[]) {
	if (!athleteIds.length) return 0;
	const joinedOn = await gymToday(tx, groupId);
	const added = await tx
		.insert(groupMember)
		.values(athleteIds.map((athleteId) => ({ groupId, athleteId, joinedOn })))
		.onConflictDoNothing()
		.returning({ id: groupMember.id });
	return added.length;
}

export async function getCurriculum(gymId: string) {
	const [programs, lvls, events, skills] = await Promise.all([
		db
			.select({ id: program.id, name: program.name })
			.from(program)
			.where(eq(program.gymId, gymId))
			.orderBy(asc(program.sortOrder), asc(program.name)),
		db
			.select({ id: level.id, name: level.name, programId: level.programId })
			.from(level)
			.innerJoin(program, eq(program.id, level.programId))
			.where(eq(level.gymId, gymId))
			.orderBy(asc(program.sortOrder), asc(program.name), asc(level.sortOrder), asc(level.name)),
		db
			.select({ id: apparatus.id, name: apparatus.name })
			.from(apparatus)
			.where(eq(apparatus.gymId, gymId))
			.orderBy(asc(apparatus.sortOrder), asc(apparatus.name)),
		db
			.select({
				id: skill.id,
				name: skill.name,
				description: skill.description,
				levelId: skill.levelId,
				apparatusId: skill.apparatusId
			})
			.from(skill)
			.where(eq(skill.gymId, gymId))
			.orderBy(asc(skill.sortOrder), asc(skill.name))
	]);
	// A gym with one program never sees the word: its levels are labelled by name alone.
	const multi = programs.length > 1;
	const programName = Object.fromEntries(programs.map((p) => [p.id, p.name]));
	const levels = lvls.map((l) => ({
		...l,
		label: multi ? `${programName[l.programId]} · ${l.name}` : l.name
	}));
	return { programs, levels, events, skills };
}

export type Curriculum = Awaited<ReturnType<typeof getCurriculum>>;

/** Map of skillId -> status record for one athlete. */
export async function getAthleteSkills(athleteId: string) {
	const rows = await db.select().from(athleteSkill).where(eq(athleteSkill.athleteId, athleteId));
	return new Map(rows.map((r) => [r.skillId, r]));
}

type StatusRow = { athleteId: string; skillId: string; status: SkillStatus };

function toStatusMap(rows: StatusRow[]) {
	const map = new Map<string, Map<string, SkillStatus>>();
	for (const r of rows) {
		let m = map.get(r.athleteId);
		if (!m) map.set(r.athleteId, (m = new Map()));
		m.set(r.skillId, r.status);
	}
	return map;
}

/**
 * Map athleteId -> (skillId -> status) for every athlete of a gym (or a group's current
 * members), scoped by a join so it can run in parallel with the athlete query.
 */
export async function getStatusesForGym(gymId: string, opts: { groupId?: string } = {}) {
	const base = db
		.select({
			athleteId: athleteSkill.athleteId,
			skillId: athleteSkill.skillId,
			status: athleteSkill.status
		})
		.from(athleteSkill)
		.innerJoin(athlete, eq(athlete.id, athleteSkill.athleteId));
	const rows = opts.groupId
		? await base
				.innerJoin(
					groupMember,
					and(
						eq(groupMember.athleteId, athlete.id),
						eq(groupMember.groupId, opts.groupId),
						isNull(groupMember.leftOn)
					)
				)
				.where(eq(athlete.gymId, gymId))
		: await base.where(eq(athlete.gymId, gymId));
	return toStatusMap(rows);
}

/** athleteId -> (programId -> levelId), for the whole gym or some of its athletes. */
export async function getAthleteLevels(gymId: string, athleteIds?: string[]) {
	if (athleteIds && !athleteIds.length) return new Map<string, Record<string, string>>();
	const rows = await db
		.select({
			athleteId: athleteLevel.athleteId,
			programId: athleteLevel.programId,
			levelId: athleteLevel.levelId
		})
		.from(athleteLevel)
		.innerJoin(athlete, eq(athlete.id, athleteLevel.athleteId))
		.where(
			and(
				eq(athlete.gymId, gymId),
				athleteIds ? inArray(athleteLevel.athleteId, athleteIds) : undefined
			)
		);
	const map = new Map<string, Record<string, string>>();
	for (const r of rows) {
		let m = map.get(r.athleteId);
		if (!m) map.set(r.athleteId, (m = {}));
		m[r.programId] = r.levelId;
	}
	return map;
}

export type AthleteLevels = Awaited<ReturnType<typeof getAthleteLevels>>;

/**
 * Set (or clear, with levelId null) the level of some athletes in one program.
 * Athletes, program and level are all checked against the gym in the WHERE clauses.
 * Returns false when the program or level isn't in this gym.
 */
export async function setAthleteLevel(opts: {
	gymId: string;
	athleteIds: string[];
	programId: string;
	levelId: string | null;
}) {
	const { gymId, programId, levelId } = opts;
	if (!opts.athleteIds.length) return true;
	const [p] = await db
		.select({ id: program.id })
		.from(program)
		.where(and(eq(program.id, programId), eq(program.gymId, gymId)));
	if (!p) return false;
	if (levelId) {
		const [l] = await db
			.select({ id: level.id })
			.from(level)
			.where(and(eq(level.id, levelId), eq(level.programId, programId), eq(level.gymId, gymId)));
		if (!l) return false;
	}
	const ids = (
		await db
			.select({ id: athlete.id })
			.from(athlete)
			.where(and(eq(athlete.gymId, gymId), inArray(athlete.id, opts.athleteIds)))
	).map((r) => r.id);
	if (!ids.length) return true;
	if (levelId) {
		await db
			.insert(athleteLevel)
			.values(ids.map((athleteId) => ({ athleteId, programId, levelId })))
			.onConflictDoUpdate({
				target: [athleteLevel.athleteId, athleteLevel.programId],
				set: { levelId }
			});
	} else {
		await db
			.delete(athleteLevel)
			.where(and(eq(athleteLevel.programId, programId), inArray(athleteLevel.athleteId, ids)));
	}
	return true;
}

/** Move one athlete to the next level in a program. Returns the new level, or null. */
export async function moveUp(gymId: string, athleteId: string, programId: string) {
	const [cur, curriculum] = await Promise.all([
		getAthleteLevels(gymId, [athleteId]),
		getCurriculum(gymId)
	]);
	const next = nextLevelOf(curriculum.levels, cur.get(athleteId)?.[programId]);
	if (!next) return null;
	await setAthleteLevel({ gymId, athleteIds: [athleteId], programId, levelId: next.id });
	return next;
}

/** Progress of an athlete through one level (their level in some program), plus the next level. */
export function levelProgressFor(
	athleteId: string,
	levelId: string | null | undefined,
	curriculum: Curriculum,
	statuses: Map<string, Map<string, SkillStatus>>
) {
	if (!levelId) return null;
	const skills = curriculum.skills.filter((s) => s.levelId === levelId);
	const st = statuses.get(athleteId);
	const progress = summarize(skills.map((s) => st?.get(s.id) ?? 'not_started'));
	const nextLevel = nextLevelOf(curriculum.levels, levelId);
	return { ...progress, nextLevel, readyToMoveUp: progress.complete && nextLevel !== null };
}

/**
 * The program a group's progress is measured in for one athlete: the group's own program when
 * it has a level, otherwise the athlete's first program (by order) where they have a level.
 */
export function programFor(
	groupLevelId: string | null,
	athleteLevels: Record<string, string> | undefined,
	curriculum: Curriculum
) {
	if (groupLevelId) {
		const l = curriculum.levels.find((x) => x.id === groupLevelId);
		if (l) return l.programId;
	}
	return curriculum.programs.find((p) => athleteLevels?.[p.id])?.id ?? null;
}

export async function getAthleteInGym(gymId: string, athleteId: string) {
	const [a] = await db
		.select()
		.from(athlete)
		.where(and(eq(athlete.id, athleteId), eq(athlete.gymId, gymId)))
		.limit(1);
	return a ?? null;
}

/** Set a skill status for an athlete and record a history entry. */
export async function setSkillStatus(opts: {
	gymId: string;
	athleteId: string;
	skillId: string;
	status: SkillStatus;
	byUserId: string;
}) {
	return recordSkillUpdate(opts);
}

/**
 * Change an athlete's skill status and/or add a coach note, in one transaction.
 * Both entries get the same timestamp; the status change is written first, so its `seq` is
 * lower and the note sorts directly above it in newest-first timelines.
 * The caller must have checked that the athlete belongs to `gymId`.
 * Returns false when the skill isn't in this gym.
 */
export async function recordSkillUpdate(opts: {
	gymId: string;
	athleteId: string;
	skillId: string;
	byUserId: string;
	status?: SkillStatus;
	note?: string;
}) {
	const [sk] = await db
		.select({ id: skill.id })
		.from(skill)
		.where(and(eq(skill.id, opts.skillId), eq(skill.gymId, opts.gymId)))
		.limit(1);
	if (!sk) return false;

	await db.transaction(async (tx) => {
		const now = new Date();
		if (opts.status) {
			const [existing] = await tx
				.select({ status: athleteSkill.status, masteredAt: athleteSkill.masteredAt })
				.from(athleteSkill)
				.where(
					and(eq(athleteSkill.athleteId, opts.athleteId), eq(athleteSkill.skillId, opts.skillId))
				)
				.limit(1)
				.for('update');
			const from = existing?.status ?? 'not_started';
			const masteredAt =
				opts.status === 'mastered'
					? from === 'mastered'
						? (existing?.masteredAt ?? now)
						: now
					: null;

			await tx
				.insert(athleteSkill)
				.values({
					athleteId: opts.athleteId,
					skillId: opts.skillId,
					status: opts.status,
					masteredAt,
					updatedAt: now,
					updatedBy: opts.byUserId
				})
				.onConflictDoUpdate({
					target: [athleteSkill.athleteId, athleteSkill.skillId],
					set: { status: opts.status, masteredAt, updatedAt: now, updatedBy: opts.byUserId }
				});

			if (from !== opts.status) {
				await tx.insert(skillLog).values({
					gymId: opts.gymId,
					athleteId: opts.athleteId,
					skillId: opts.skillId,
					type: 'status_change',
					fromStatus: from,
					toStatus: opts.status,
					byUserId: opts.byUserId,
					createdAt: now
				});
			}
		}
		if (opts.note) {
			await tx.insert(skillLog).values({
				gymId: opts.gymId,
				athleteId: opts.athleteId,
				skillId: opts.skillId,
				type: 'note',
				body: opts.note,
				byUserId: opts.byUserId,
				createdAt: now
			});
		}
	});
	return true;
}
