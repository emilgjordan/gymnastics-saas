import { fail } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { athlete, athleteLevel, group, groupMember, level } from '$lib/server/db/schema';
import {
	getAthleteLevels,
	getCurriculum,
	getStatusesForGym,
	levelProgressFor,
	setAthleteLevel
} from '$lib/server/athletes';
import { addToGroup, parseNames, removeFromGroup } from '$lib/server/groups';
import { staff } from '$lib/server/guards';
import { str } from '$lib/server/util';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => ({ list: loadAthletes(params.gymId) });

async function loadAthletes(gymId: string) {
	const [rows, groups, memberships, curriculum, levels, statuses] = await Promise.all([
		db.select().from(athlete).where(eq(athlete.gymId, gymId)).orderBy(asc(athlete.name)),
		db
			.select({ id: group.id, name: group.name, kind: group.kind })
			.from(group)
			.where(and(eq(group.gymId, gymId), isNull(group.archivedAt)))
			.orderBy(asc(group.name)),
		db
			.select({ athleteId: groupMember.athleteId, groupId: groupMember.groupId })
			.from(groupMember)
			.innerJoin(group, eq(group.id, groupMember.groupId))
			.where(and(eq(group.gymId, gymId), isNull(groupMember.leftOn), isNull(group.archivedAt))),
		getCurriculum(gymId),
		getAthleteLevels(gymId),
		getStatusesForGym(gymId)
	]);
	return {
		groups,
		programs: curriculum.programs,
		levels: curriculum.levels.map((l) => ({ id: l.id, name: l.name, programId: l.programId })),
		athletes: rows.map((a) => {
			const lv = levels.get(a.id) ?? {};
			return {
				id: a.id,
				name: a.name,
				birthYear: a.birthYear,
				hasLogin: !!a.userId,
				groupIds: memberships.filter((m) => m.athleteId === a.id).map((m) => m.groupId),
				levels: lv,
				progress: Object.fromEntries(
					Object.entries(lv).map(([pid, lid]) => [
						pid,
						levelProgressFor(a.id, lid, curriculum, statuses)
					])
				)
			};
		})
	};
}

async function levelOf(gymId: string, levelId: string) {
	if (!levelId) return null;
	const [l] = await db
		.select({ id: level.id, programId: level.programId })
		.from(level)
		.where(and(eq(level.id, levelId), eq(level.gymId, gymId)));
	return l ?? null;
}

export const actions: Actions = {
	create: async (event) => {
		const { gymId } = staff(event);
		const form = await event.request.formData();
		const names = parseNames(form);
		if (!names.length) return fail(400, { message: 'Enter at least one name' });
		if (names.length > 200) return fail(400, { message: 'Add at most 200 athletes at a time' });
		const by = Number(str(form, 'birthYear')) || null;
		const lvl = await levelOf(gymId, str(form, 'levelId'));
		const groupId = str(form, 'groupId');
		const created = await db.transaction(async (tx) => {
			const rows = await tx
				.insert(athlete)
				.values(names.map((name) => ({ gymId, name, birthYear: by })))
				.returning({ id: athlete.id });
			if (lvl)
				await tx
					.insert(athleteLevel)
					.values(
						rows.map((r) => ({ athleteId: r.id, programId: lvl.programId, levelId: lvl.id }))
					);
			return rows.map((r) => r.id);
		});
		if (groupId) await addToGroup(gymId, groupId, created);
		return { created: names.length };
	},
	/**
	 * field = level  → value is a level id, or `none:<programId>` to clear that program's level
	 * field = addGroup / removeGroup → value is a group id
	 */
	bulkUpdate: async (event) => {
		const { gymId } = staff(event);
		const form = await event.request.formData();
		const ids = form.getAll('ids').map(String);
		if (!ids.length) return fail(400, { message: 'Select athletes first' });
		const field = str(form, 'field');
		const value = str(form, 'value');
		if (field === 'level') {
			if (value.startsWith('none:')) {
				const ok = await setAthleteLevel({
					gymId,
					athleteIds: ids,
					programId: value.slice(5),
					levelId: null
				});
				if (!ok) return fail(400, { message: 'Unknown level' });
			} else {
				const lvl = await levelOf(gymId, value);
				if (!lvl) return fail(400, { message: 'Pick a level' });
				await setAthleteLevel({
					gymId,
					athleteIds: ids,
					programId: lvl.programId,
					levelId: lvl.id
				});
			}
		} else if (field === 'addGroup') {
			if (!(await addToGroup(gymId, value, ids)))
				return fail(400, { message: 'That group is archived' });
		} else if (field === 'removeGroup') {
			await removeFromGroup(gymId, value, ids);
		} else return fail(400, { message: 'Unknown field' });
		// Every helper above re-checks the athlete ids against the gym in its WHERE clause.
		return { updated: ids.length };
	}
};
