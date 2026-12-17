/**
 * Groups: teams and classes. One table (`gym_group`) with a `kind`; the app shows separate
 * Teams and Classes pages that share everything here.
 *
 * Access rules: only staff of the gym reach these functions (callers use `staff()`), and every
 * query is scoped by gymId in its WHERE clause, so a group, athlete or coach id from another gym
 * matches nothing. Roster rows are never deleted: leaving a group sets `left_on`.
 */
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { and, asc, eq, inArray, isNull, isNotNull, ne, notInArray } from 'drizzle-orm';
import { db } from './db';
import {
	athlete,
	group,
	groupCoach,
	groupMeeting,
	groupMember,
	level,
	member,
	user,
	type GroupKind
} from './db/schema';
import {
	addGroupMembers,
	createAthletes,
	getAthleteInGym,
	getAthleteLevels,
	getCurriculum,
	getStatusesForGym,
	gymToday,
	levelProgressFor,
	moveUp,
	programFor,
	setSkillStatus,
	type Curriculum,
	type DbOrTx
} from './athletes';
import { staff } from './guards';
import { str } from './util';
import { isStatus } from '$lib/progress';
import { sortMeetings, type Meeting } from '$lib/schedule';

import { kindLabel, kindPath, pastOnly } from '$lib/groups';

export async function getGroup(gymId: string, groupId: string, kind?: GroupKind) {
	const [g] = await db
		.select()
		.from(group)
		.where(
			and(eq(group.id, groupId), eq(group.gymId, gymId), kind ? eq(group.kind, kind) : undefined)
		);
	if (!g) error(404, `${kind ? kindLabel[kind] : 'Group'} not found`);
	return g;
}

/** Ids from `ids` that are athletes of this gym. */
export async function athletesInGym(gymId: string, ids: string[]) {
	if (!ids.length) return [];
	const rows = await db
		.select({ id: athlete.id })
		.from(athlete)
		.where(and(eq(athlete.gymId, gymId), inArray(athlete.id, ids)));
	return rows.map((r) => r.id);
}

async function levelInGym(gymId: string, levelId: string) {
	if (!levelId) return null;
	const [l] = await db
		.select({ id: level.id, programId: level.programId })
		.from(level)
		.where(and(eq(level.id, levelId), eq(level.gymId, gymId)));
	return l ?? null;
}

const meetingsOf = (rows: (Meeting & { groupId: string })[], id: string) =>
	sortMeetings(rows.filter((m) => m.groupId === id)).map(
		({ weekday, startTime, durationMinutes }) => ({ weekday, startTime, durationMinutes })
	);

/** Every group of the gym (active or archived) with meetings, coaches and counts. */
async function groupsWithDetails(gymId: string, where: { kind?: GroupKind; archived?: boolean }) {
	const [groups, meetings, coaches] = await Promise.all([
		db
			.select()
			.from(group)
			.where(
				and(
					eq(group.gymId, gymId),
					where.kind ? eq(group.kind, where.kind) : undefined,
					where.archived === undefined
						? undefined
						: where.archived
							? isNotNull(group.archivedAt)
							: isNull(group.archivedAt)
				)
			)
			.orderBy(asc(group.name)),
		db
			.select({
				groupId: groupMeeting.groupId,
				weekday: groupMeeting.weekday,
				startTime: groupMeeting.startTime,
				durationMinutes: groupMeeting.durationMinutes
			})
			.from(groupMeeting)
			.innerJoin(group, eq(group.id, groupMeeting.groupId))
			.where(eq(group.gymId, gymId)),
		db
			.select({ groupId: groupCoach.groupId, memberId: member.id, name: user.name })
			.from(groupCoach)
			.innerJoin(member, eq(member.id, groupCoach.memberId))
			.innerJoin(user, eq(user.id, member.userId))
			.where(eq(member.gymId, gymId))
			.orderBy(asc(user.name))
	]);
	return groups.map((g) => ({
		...g,
		meetings: meetingsOf(meetings, g.id),
		coaches: coaches
			.filter((c) => c.groupId === g.id)
			.map(({ memberId, name }) => ({ memberId, name }))
	}));
}

/** Current members of all of a gym's groups: groupId -> athleteIds. */
async function currentMembers(gymId: string) {
	const rows = await db
		.select({ groupId: groupMember.groupId, athleteId: groupMember.athleteId })
		.from(groupMember)
		.innerJoin(group, eq(group.id, groupMember.groupId))
		.where(and(eq(group.gymId, gymId), isNull(groupMember.leftOn)));
	const map = new Map<string, string[]>();
	for (const r of rows) map.set(r.groupId, [...(map.get(r.groupId) ?? []), r.athleteId]);
	return map;
}

function summarizeGroup(
	g: { levelId: string | null },
	memberIds: string[],
	ctx: {
		curriculum: Curriculum;
		levels: Map<string, Record<string, string>>;
		statuses: Map<string, Map<string, import('$lib/progress').SkillStatus>>;
	}
) {
	const progs = memberIds
		.map((id) => {
			const lv = ctx.levels.get(id);
			const pid = programFor(g.levelId, lv, ctx.curriculum);
			return levelProgressFor(id, pid ? lv?.[pid] : null, ctx.curriculum, ctx.statuses);
		})
		.filter((p) => p !== null);
	return {
		athleteCount: memberIds.length,
		avg: progs.length ? Math.round(progs.reduce((s, p) => s + p.percent, 0) / progs.length) : 0,
		ready: progs.filter((p) => p.readyToMoveUp).length
	};
}

/**
 * Groups for a list page or the dashboard: details plus member count, average progress and
 * ready-to-move-up count, and whether the viewer coaches it.
 */
export async function listGroups(
	gymId: string,
	opts: { kind?: GroupKind; archived?: boolean; memberId?: string } = {}
) {
	const [groups, members, curriculum, levels, statuses] = await Promise.all([
		groupsWithDetails(gymId, { kind: opts.kind, archived: opts.archived }),
		currentMembers(gymId),
		getCurriculum(gymId),
		getAthleteLevels(gymId),
		getStatusesForGym(gymId)
	]);
	const lvl = new Map(curriculum.levels.map((l) => [l.id, l]));
	return {
		curriculum,
		/** Also returned for callers (the dashboard) that need them; list pages drop them. */
		athleteLevels: levels,
		statuses,
		groups: groups.map((g) => ({
			id: g.id,
			kind: g.kind,
			name: g.name,
			description: g.description,
			levelId: g.levelId,
			levelLabel: g.levelId ? (lvl.get(g.levelId)?.label ?? null) : null,
			levelName: g.levelId ? (lvl.get(g.levelId)?.name ?? null) : null,
			programId: g.levelId ? (lvl.get(g.levelId)?.programId ?? null) : null,
			minAge: g.minAge,
			maxAge: g.maxAge,
			archivedAt: g.archivedAt,
			meetings: g.meetings,
			coaches: g.coaches.map((c) => c.name),
			mine: !!opts.memberId && g.coaches.some((c) => c.memberId === opts.memberId),
			...summarizeGroup(g, members.get(g.id) ?? [], { curriculum, levels, statuses })
		}))
	};
}

export type GroupSummary = Awaited<ReturnType<typeof listGroups>>['groups'][number];

/** Staff members (owners and coaches) of the gym, for coach pickers. */
export function staffMembers(gymId: string) {
	return db
		.select({ memberId: member.id, name: user.name })
		.from(member)
		.innerJoin(user, eq(user.id, member.userId))
		.where(and(eq(member.gymId, gymId), ne(member.role, 'student')))
		.orderBy(asc(user.name));
}

/** Everything a team or class page shows below its header. */
export async function groupView(gymId: string, groupId: string) {
	const [g, roster, coaches, staffList, meetings, others, curriculum, statusMap, active] =
		await Promise.all([
			db
				.select({ levelId: group.levelId })
				.from(group)
				.where(and(eq(group.id, groupId), eq(group.gymId, gymId)))
				.then((r) => r[0]),
			db
				.select({
					id: athlete.id,
					name: athlete.name,
					birthYear: athlete.birthYear,
					joinedOn: groupMember.joinedOn,
					leftOn: groupMember.leftOn
				})
				.from(groupMember)
				.innerJoin(athlete, eq(athlete.id, groupMember.athleteId))
				.where(and(eq(groupMember.groupId, groupId), eq(athlete.gymId, gymId)))
				.orderBy(asc(athlete.name)),
			db
				.select({ memberId: member.id, name: user.name, email: user.email })
				.from(groupCoach)
				.innerJoin(member, eq(member.id, groupCoach.memberId))
				.innerJoin(user, eq(user.id, member.userId))
				.where(and(eq(groupCoach.groupId, groupId), eq(member.gymId, gymId)))
				.orderBy(asc(user.name)),
			staffMembers(gymId),
			db
				.select({
					weekday: groupMeeting.weekday,
					startTime: groupMeeting.startTime,
					durationMinutes: groupMeeting.durationMinutes
				})
				.from(groupMeeting)
				.innerJoin(group, eq(group.id, groupMeeting.groupId))
				.where(and(eq(groupMeeting.groupId, groupId), eq(group.gymId, gymId))),
			db
				.select({ id: athlete.id, name: athlete.name })
				.from(athlete)
				.where(
					and(
						eq(athlete.gymId, gymId),
						notInArray(
							athlete.id,
							db
								.select({ id: groupMember.athleteId })
								.from(groupMember)
								.where(and(eq(groupMember.groupId, groupId), isNull(groupMember.leftOn)))
						)
					)
				)
				.orderBy(asc(athlete.name)),
			getCurriculum(gymId),
			getStatusesForGym(gymId, { groupId }),
			db
				.select({ id: group.id, kind: group.kind, name: group.name, levelId: group.levelId })
				.from(group)
				.where(and(eq(group.gymId, gymId), isNull(group.archivedAt)))
				.orderBy(asc(group.name))
		]);
	const current = roster.filter((r) => !r.leftOn);
	const levels = await getAthleteLevels(
		gymId,
		current.map((a) => a.id)
	);
	const statuses: Record<string, Record<string, string>> = {};
	for (const [aid, m] of statusMap) statuses[aid] = Object.fromEntries(m);

	const groupLevelId = g?.levelId ?? null;
	const groupProgramId = groupLevelId
		? (curriculum.levels.find((l) => l.id === groupLevelId)?.programId ?? null)
		: null;

	// Default matrix level: the group's level, else the most common level among members.
	let defaultLevelId = groupLevelId;
	if (!defaultLevelId) {
		const counts = new Map<string, number>();
		for (const a of current)
			for (const l of Object.values(levels.get(a.id) ?? {}))
				counts.set(l, (counts.get(l) ?? 0) + 1);
		defaultLevelId =
			[...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? curriculum.levels[0]?.id ?? null;
	}

	return {
		athletes: current.map((a) => {
			const lv = levels.get(a.id) ?? {};
			const pid = programFor(groupLevelId, lv, curriculum);
			const ownLevelId = pid ? (lv[pid] ?? null) : null;
			return {
				id: a.id,
				name: a.name,
				birthYear: a.birthYear,
				joinedOn: a.joinedOn,
				levels: lv,
				programId: pid,
				ownLevelId,
				/** The athlete's own level in the group's program differs from the group's level. */
				mismatch: !!groupLevelId && ownLevelId !== groupLevelId,
				progress: levelProgressFor(a.id, ownLevelId, curriculum, statusMap)
			};
		}),
		pastMembers: pastOnly(roster, (r) => r.id).sort((a, b) =>
			String(b.leftOn).localeCompare(String(a.leftOn))
		),
		coaches,
		availableCoaches: staffList.filter((s) => !coaches.some((c) => c.memberId === s.memberId)),
		meetings: sortMeetings(meetings),
		otherAthletes: others,
		curriculum,
		statuses,
		defaultLevelId,
		groupProgramId,
		/** Other active groups, for "move selected to…". */
		targets: active.filter((c) => c.id !== groupId)
	};
}

// ---------- membership changes ----------

/** Add athletes (already checked to be in the gym) as current members; skips current members. */
async function join(groupId: string, athleteIds: string[]) {
	await addGroupMembers(db, groupId, athleteIds);
}

async function leave(groupId: string, athleteIds: string[]) {
	if (!athleteIds.length) return;
	await db
		.update(groupMember)
		.set({ leftOn: await gymToday(db, groupId) })
		.where(
			and(
				eq(groupMember.groupId, groupId),
				inArray(groupMember.athleteId, athleteIds),
				isNull(groupMember.leftOn)
			)
		);
}

export async function addToGroup(gymId: string, groupId: string, ids: string[]) {
	const g = await getGroup(gymId, groupId);
	if (g.archivedAt) return false;
	await join(g.id, await athletesInGym(gymId, ids));
	return true;
}

export async function removeFromGroup(gymId: string, groupId: string, ids: string[]) {
	const g = await getGroup(gymId, groupId);
	await leave(g.id, await athletesInGym(gymId, ids));
}

/**
 * Move an athlete into a class after moving up: ends their current membership in other classes
 * of the same program (teams are untouched), then joins the target class.
 */
export async function moveIntoClass(gymId: string, athleteId: string, classId: string) {
	const target = await getGroup(gymId, classId, 'class');
	const tl = target.levelId ? await levelInGym(gymId, target.levelId) : null;
	if (target.archivedAt || !tl) return false;
	if (!(await athletesInGym(gymId, [athleteId])).length) return false;
	const sameProgram = await db
		.select({ id: group.id })
		.from(groupMember)
		.innerJoin(group, eq(group.id, groupMember.groupId))
		.innerJoin(level, eq(level.id, group.levelId))
		.where(
			and(
				eq(group.gymId, gymId),
				eq(group.kind, 'class'),
				eq(level.programId, tl.programId),
				ne(group.id, target.id),
				eq(groupMember.athleteId, athleteId),
				isNull(groupMember.leftOn)
			)
		);
	await db.transaction(async (tx) => {
		// Every class here is in the same gym, so one "today" serves the leaves and the join.
		const today = await gymToday(tx, target.id);
		for (const { id } of sameProgram)
			await tx
				.update(groupMember)
				.set({ leftOn: today })
				.where(
					and(
						eq(groupMember.groupId, id),
						eq(groupMember.athleteId, athleteId),
						isNull(groupMember.leftOn)
					)
				);
		await tx
			.insert(groupMember)
			.values({ groupId: target.id, athleteId, joinedOn: today })
			.onConflictDoNothing();
	});
	return true;
}

// ---------- archive and restore ----------

/**
 * Archive a group: hide it and end every current membership on the gym's today. The ended rows get
 * the group's own `archivedAt`, which is how restoring finds them. A group already archived is left
 * as it is (a second archive would move the group's timestamp away from its rows' marks).
 */
export async function archiveGroup(groupId: string) {
	await db.transaction(async (tx) => {
		const archivedAt = new Date();
		const [done] = await tx
			.update(group)
			.set({ archivedAt })
			.where(and(eq(group.id, groupId), isNull(group.archivedAt)))
			.returning({ id: group.id });
		if (!done) return;
		await tx
			.update(groupMember)
			.set({ leftOn: await gymToday(tx, groupId), archivedAt })
			.where(and(eq(groupMember.groupId, groupId), isNull(groupMember.leftOn)));
	});
}

/**
 * Athletes whose membership the group's latest archive ended. Compared with the group's own
 * `archivedAt` in SQL, so earlier archives and kids removed by hand don't match. Deleted athletes
 * are gone (their rows cascade).
 */
export function archivedRoster(tx: DbOrTx, gymId: string, groupId: string) {
	return tx
		.select({
			id: athlete.id,
			name: athlete.name,
			rowId: groupMember.id,
			leftOn: groupMember.leftOn
		})
		.from(groupMember)
		.innerJoin(group, eq(group.id, groupMember.groupId))
		.innerJoin(athlete, eq(athlete.id, groupMember.athleteId))
		.where(
			and(
				eq(groupMember.groupId, groupId),
				eq(group.gymId, gymId),
				eq(athlete.gymId, gymId),
				eq(groupMember.archivedAt, group.archivedAt)
			)
		)
		.orderBy(asc(athlete.name));
}

/**
 * Of `athleteIds`, those currently in another active class of the program: the same rule as
 * `moveIntoClass`, which keeps one class per program.
 */
export function inOtherClass(
	tx: DbOrTx,
	gymId: string,
	groupId: string,
	programId: string,
	athleteIds: string[]
) {
	return tx
		.selectDistinct({ id: groupMember.athleteId })
		.from(groupMember)
		.innerJoin(group, eq(group.id, groupMember.groupId))
		.innerJoin(level, eq(level.id, group.levelId))
		.where(
			and(
				eq(group.gymId, gymId),
				eq(group.kind, 'class'),
				isNull(group.archivedAt),
				eq(level.programId, programId),
				ne(group.id, groupId),
				inArray(groupMember.athleteId, athleteIds),
				isNull(groupMember.leftOn)
			)
		);
}

/**
 * Restore an archived group with the roster it had when archived. For a class, athletes now in
 * another class of the same program are left out and named. Restored the same gym day it was
 * archived (an undo), the archived memberships are reopened, so history shows no leave; restored
 * later, they're re-added as new memberships joined today and the old rows stay as history.
 * Returns null if the group wasn't archived (already restored).
 */
export async function restoreGroup(gymId: string, groupId: string) {
	return db.transaction(async (tx) => {
		// Row lock: a second restore waits, then finds the group no longer archived.
		const [g] = await tx
			.select({ kind: group.kind, levelId: group.levelId })
			.from(group)
			.where(and(eq(group.id, groupId), eq(group.gymId, gymId), isNotNull(group.archivedAt)))
			.for('update');
		if (!g) return null;
		const roster = await archivedRoster(tx, gymId, groupId);
		const lvl = g.kind === 'class' && g.levelId ? await levelInGym(gymId, g.levelId) : null;
		const ids = roster.map((a) => a.id);
		const elsewhere =
			lvl && ids.length ? await inOtherClass(tx, gymId, groupId, lvl.programId, ids) : [];
		const busy = new Set(elsewhere.map((r) => r.id));
		const back = roster.filter((a) => !busy.has(a.id));
		await tx.update(group).set({ archivedAt: null }).where(eq(group.id, groupId));

		// Every marked row has the archive's leave date, so one check decides undo vs. re-add.
		const today = await gymToday(tx, groupId);
		let restored: number;
		if (back.length && back[0].leftOn === today) {
			const reopened = await tx
				.update(groupMember)
				.set({ leftOn: null, archivedAt: null })
				.where(
					and(
						inArray(
							groupMember.id,
							back.map((a) => a.rowId)
						),
						// Like addGroupMembers, skip anyone already current (the unique index would refuse).
						notInArray(
							groupMember.athleteId,
							tx
								.select({ id: groupMember.athleteId })
								.from(groupMember)
								.where(and(eq(groupMember.groupId, groupId), isNull(groupMember.leftOn)))
						)
					)
				)
				.returning({ id: groupMember.id });
			restored = reopened.length;
		} else {
			restored = await addGroupMembers(
				tx,
				groupId,
				back.map((a) => a.id)
			);
		}
		return { restored, skipped: roster.filter((a) => busy.has(a.id)).map((a) => a.name) };
	});
}

/** Active classes at a level, for the "move into a class at the new level" offer. */
export function classesAtLevel(gymId: string, levelId: string) {
	return db
		.select({ id: group.id, name: group.name })
		.from(group)
		.where(
			and(
				eq(group.gymId, gymId),
				eq(group.kind, 'class'),
				eq(group.levelId, levelId),
				isNull(group.archivedAt)
			)
		)
		.orderBy(asc(group.name));
}

// ---------- form parsing ----------

/** Meetings from parallel `weekday` / `startTime` / `duration` form fields. */
export function parseMeetings(form: FormData): Meeting[] | string {
	const days = form.getAll('weekday').map(String);
	const starts = form.getAll('startTime').map(String);
	const durs = form.getAll('duration').map(String);
	const out: Meeting[] = [];
	for (const [i, d] of days.entries()) {
		if (!d && !starts[i]) continue;
		const weekday = Number(d);
		const startTime = starts[i] ?? '';
		const durationMinutes = Number(durs[i]);
		if (!(weekday >= 1 && weekday <= 7)) return 'Pick a day for each meeting time';
		if (!/^\d\d:\d\d(:\d\d)?$/.test(startTime)) return 'Enter a start time for each meeting';
		if (!(durationMinutes > 0 && durationMinutes <= 600))
			return 'Meeting length must be between 1 and 600 minutes';
		out.push({ weekday, startTime, durationMinutes });
	}
	if (out.length > 14) return 'At most 14 meeting times';
	return out;
}

function parseAge(v: string) {
	if (!v) return null;
	const n = Math.round(Number(v));
	return n >= 0 && n <= 99 ? n : null;
}

/**
 * Validated group fields from a create/edit form. A class needs a level; a team's is optional.
 * Returns an error message string when invalid.
 */
export async function parseGroupForm(gymId: string, kind: GroupKind, form: FormData) {
	const name = str(form, 'name');
	if (!name) return 'Name is required';
	const levelId = str(form, 'levelId');
	const lvl = await levelInGym(gymId, levelId);
	if (levelId && !lvl) return 'Unknown level';
	if (kind === 'class' && !lvl) return 'Pick a level for the class';
	const meetings = parseMeetings(form);
	if (typeof meetings === 'string') return meetings;
	const minAge = parseAge(str(form, 'minAge'));
	const maxAge = parseAge(str(form, 'maxAge'));
	if (minAge !== null && maxAge !== null && minAge > maxAge)
		return 'Minimum age is above the maximum';
	return {
		fields: {
			name,
			description: str(form, 'description') || null,
			levelId: lvl?.id ?? null,
			minAge,
			maxAge
		},
		meetings
	};
}

export async function setMeetings(groupId: string, meetings: Meeting[]) {
	await db.transaction(async (tx) => {
		await tx.delete(groupMeeting).where(eq(groupMeeting.groupId, groupId));
		if (meetings.length)
			await tx.insert(groupMeeting).values(meetings.map((m) => ({ ...m, groupId })));
	});
}

/** Coach member ids from the form that are staff of this gym. */
export async function coachIdsInGym(gymId: string, ids: string[]) {
	if (!ids.length) return [];
	const rows = await db
		.select({ id: member.id })
		.from(member)
		.where(and(eq(member.gymId, gymId), ne(member.role, 'student'), inArray(member.id, ids)));
	return rows.map((r) => r.id);
}

export async function createGroup(gymId: string, kind: GroupKind, form: FormData) {
	const parsed = await parseGroupForm(gymId, kind, form);
	if (typeof parsed === 'string') return parsed;
	const coaches = await coachIdsInGym(gymId, form.getAll('coachIds').map(String));
	return db.transaction(async (tx) => {
		const [g] = await tx
			.insert(group)
			.values({ gymId, kind, ...parsed.fields })
			.returning();
		if (parsed.meetings.length)
			await tx.insert(groupMeeting).values(parsed.meetings.map((m) => ({ ...m, groupId: g.id })));
		if (coaches.length)
			await tx.insert(groupCoach).values(coaches.map((memberId) => ({ groupId: g.id, memberId })));
		return g;
	});
}

/** Names pasted one per line, as on the athletes page. */
export function parseNames(form: FormData) {
	return str(form, 'names')
		.split('\n')
		.map((n) => n.trim())
		.filter(Boolean);
}

// ---------- page actions (shared by /teams/[groupId] and /classes/[groupId]) ----------

export function groupActions(kind: GroupKind) {
	async function ctx(event: RequestEvent) {
		const s = staff(event);
		const g = await getGroup(s.gymId, event.params.groupId!, kind);
		return { ...s, g };
	}
	const ids = (form: FormData) => form.getAll('athleteIds').map(String);

	return {
		update: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			const form = await event.request.formData();
			const parsed = await parseGroupForm(gymId, kind, form);
			if (typeof parsed === 'string') return fail(400, { message: parsed });
			await db.update(group).set(parsed.fields).where(eq(group.id, g.id));
			await setMeetings(g.id, parsed.meetings);
		},
		archive: async (event: RequestEvent) => {
			const { g } = await ctx(event);
			await archiveGroup(g.id);
		},
		/** Restore with the roster it had when archived; see `restoreGroup`. */
		unarchive: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			const r = await restoreGroup(gymId, g.id);
			if (!r) return fail(400, { message: `This ${kind} was already restored` });
			return r;
		},
		/** Only a group that never had members can be deleted; others are archived. */
		delete: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			const [any] = await db
				.select({ id: groupMember.id })
				.from(groupMember)
				.where(eq(groupMember.groupId, g.id))
				.limit(1);
			if (any) return fail(400, { message: 'This has a roster history; archive it instead' });
			await db.delete(group).where(and(eq(group.id, g.id), eq(group.gymId, gymId)));
			redirect(303, `/g/${gymId}/${kindPath[kind]}`);
		},
		addCoach: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			const [m] = await coachIdsInGym(gymId, [str(await event.request.formData(), 'memberId')]);
			if (!m) return fail(400, { message: 'Unknown coach' });
			await db.insert(groupCoach).values({ groupId: g.id, memberId: m }).onConflictDoNothing();
		},
		removeCoach: async (event: RequestEvent) => {
			const { g } = await ctx(event);
			const memberId = str(await event.request.formData(), 'memberId');
			await db
				.delete(groupCoach)
				.where(and(eq(groupCoach.groupId, g.id), eq(groupCoach.memberId, memberId)));
		},
		addAthletes: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			if (g.archivedAt) return fail(400, { message: 'Restore it before adding athletes' });
			const added = await athletesInGym(gymId, ids(await event.request.formData()));
			await join(g.id, added);
			return { added: added.length };
		},
		/** Paste names to create new athletes straight into the group (at its level, if any). */
		createAthletes: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			if (g.archivedAt) return fail(400, { message: 'Restore it before adding athletes' });
			const form = await event.request.formData();
			const names = parseNames(form);
			if (!names.length) return fail(400, { message: 'Enter at least one name' });
			if (names.length > 200) return fail(400, { message: 'Add at most 200 athletes at a time' });
			const lvl = g.levelId ? await levelInGym(gymId, g.levelId) : null;
			const birthYear = Number(str(form, 'birthYear')) || null;
			await db.transaction((tx) =>
				createAthletes(
					tx,
					gymId,
					names.map((name) => ({ name, birthYear })),
					{ level: lvl, groupId: g.id }
				)
			);
			return { created: names.length };
		},
		removeAthletes: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			const list = await athletesInGym(gymId, ids(await event.request.formData()));
			await leave(g.id, list);
			return { removed: list.length };
		},
		/** End-of-session reshuffle: move selected members to another active group. */
		moveAthletes: async (event: RequestEvent) => {
			const { gymId, g } = await ctx(event);
			const form = await event.request.formData();
			const to = await getGroup(gymId, str(form, 'toGroupId'));
			if (to.archivedAt || to.id === g.id) return fail(400, { message: 'Pick another group' });
			const list = await athletesInGym(gymId, ids(form));
			if (!list.length) return fail(400, { message: 'Select athletes first' });
			await db.transaction(async (tx) => {
				const today = await gymToday(tx, g.id);
				await tx
					.update(groupMember)
					.set({ leftOn: today })
					.where(
						and(
							eq(groupMember.groupId, g.id),
							inArray(groupMember.athleteId, list),
							isNull(groupMember.leftOn)
						)
					);
				await tx
					.insert(groupMember)
					.values(list.map((athleteId) => ({ groupId: to.id, athleteId, joinedOn: today })))
					.onConflictDoNothing();
			});
			return { moved: list.length, to: to.name };
		},
		setStatus: async (event: RequestEvent) => {
			const { gymId, userId } = await ctx(event);
			const form = await event.request.formData();
			const status = form.get('status');
			if (!isStatus(status)) return fail(400, { message: 'Invalid status' });
			const a = await getAthleteInGym(gymId, str(form, 'athleteId'));
			if (!a) return fail(404, { message: 'Athlete not found' });
			const ok = await setSkillStatus({
				gymId,
				athleteId: a.id,
				skillId: str(form, 'skillId'),
				status,
				byUserId: userId
			});
			if (!ok) return fail(400, { message: 'Unknown skill' });
		},
		...moveUpActions()
	};
}

/**
 * `moveUp` (next level in a program, then offer classes at that level) and `joinClass`.
 * Used on group pages and the athlete page; the athlete id comes from the form (or the URL),
 * and is checked against the gym.
 */
export function moveUpActions() {
	return {
		moveUp: async (event: RequestEvent) => {
			const { gymId } = staff(event);
			const form = await event.request.formData();
			const a = await getAthleteInGym(gymId, str(form, 'athleteId') || event.params.athleteId!);
			if (!a) return fail(404, { message: 'Athlete not found' });
			const next = await moveUp(gymId, a.id, str(form, 'programId'));
			if (!next) return fail(400, { message: 'No next level' });
			return {
				movedUp: {
					athleteId: a.id,
					athleteName: a.name,
					levelName: next.name,
					classes: await classesAtLevel(gymId, next.id)
				}
			};
		},
		joinClass: async (event: RequestEvent) => {
			const { gymId } = staff(event);
			const form = await event.request.formData();
			const athleteId = str(form, 'athleteId') || event.params.athleteId!;
			const ok = await moveIntoClass(gymId, athleteId, str(form, 'classId'));
			if (!ok) return fail(400, { message: 'Could not move into that class' });
			return { joined: true };
		}
	};
}

// ---------- page loads ----------

/** Teams or Classes list page. `?archived=1` lists archived ones instead. */
export function loadGroupList(event: RequestEvent, kind: GroupKind) {
	const { gymId, memberId } = staff(event);
	const archived = event.url.searchParams.get('archived') === '1';
	return {
		archived,
		list: Promise.all([listGroups(gymId, { kind, archived, memberId }), staffMembers(gymId)]).then(
			([l, coaches]) => ({ curriculum: l.curriculum, groups: l.groups, coaches })
		)
	};
}

export function createGroupAction(kind: GroupKind) {
	return async (event: RequestEvent) => {
		const { gymId } = staff(event);
		const g = await createGroup(gymId, kind, await event.request.formData());
		if (typeof g === 'string') return fail(400, { message: g });
		redirect(303, `/g/${gymId}/${kindPath[kind]}/${g.id}`);
	};
}

/**
 * Team or class page. Only the cheap header lookup blocks navigation (so a bad id 404s);
 * the rest streams. A group opened under the other kind's URL is redirected.
 */
export async function loadGroupPage(event: RequestEvent, kind: GroupKind) {
	const { gymId } = staff(event);
	const groupId = event.params.groupId!;
	const view = groupView(gymId, groupId);
	const g = await getGroup(gymId, groupId).catch((e) => {
		view.catch(() => {});
		throw e;
	});
	if (g.kind !== kind) {
		view.catch(() => {});
		redirect(303, `/g/${gymId}/${kindPath[g.kind]}/${g.id}`);
	}
	const [[lvl], meetings] = await Promise.all([
		g.levelId
			? db
					.select({ name: level.name, programId: level.programId })
					.from(level)
					.where(and(eq(level.id, g.levelId), eq(level.gymId, gymId)))
			: Promise.resolve([]),
		db
			.select({
				weekday: groupMeeting.weekday,
				startTime: groupMeeting.startTime,
				durationMinutes: groupMeeting.durationMinutes
			})
			.from(groupMeeting)
			.where(eq(groupMeeting.groupId, g.id))
	]);
	return {
		group: {
			id: g.id,
			kind: g.kind,
			name: g.name,
			description: g.description,
			levelId: g.levelId,
			levelName: lvl?.name ?? null,
			minAge: g.minAge,
			maxAge: g.maxAge,
			archivedAt: g.archivedAt,
			meetings: sortMeetings(meetings)
		},
		view
	};
}
