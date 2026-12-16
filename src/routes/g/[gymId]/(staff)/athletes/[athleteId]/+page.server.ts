import { error, fail, redirect } from '@sveltejs/kit';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { athlete, athleteLevel, group, groupMember, level, program } from '$lib/server/db/schema';
import {
	getAthleteInGym,
	getAthleteSkills,
	getCurriculum,
	setAthleteLevel,
	setSkillStatus
} from '$lib/server/athletes';
import { addToGroup, moveUpActions, removeFromGroup } from '$lib/server/groups';
import { getHistory, latestNotes, type Viewer } from '$lib/server/history';
import { staffHistoryActions } from '$lib/server/historyRoutes';
import {
	athleteInvites,
	createAthleteInvite,
	currentYear,
	revokeAthleteInvite
} from '$lib/server/invites';
import { loginsForAthlete, removeLink } from '$lib/server/family';
import { owner, staff } from '$lib/server/guards';
import { selfInviteRule } from '$lib/age';
import { str } from '$lib/server/util';
import { isStatus } from '$lib/progress';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { params, url } = event;
	const { gymId, athleteId } = params;
	const { userId, role } = staff(event);
	// Header data (name, groups, levels) blocks navigation so a bad id still 404s;
	// everything else streams in behind a skeleton.
	const headerP = db
		.select({
			id: athlete.id,
			name: athlete.name,
			birthYear: athlete.birthYear,
			notes: athlete.notes
		})
		.from(athlete)
		.where(and(eq(athlete.id, athleteId), eq(athlete.gymId, gymId)))
		.limit(1)
		.then((r) => r[0] ?? null);
	const groupsP = athleteGroups(gymId, athleteId);
	const levelsP = athleteLevelNames(gymId, athleteId);
	const view = loadAthleteView(gymId, athleteId, headerP, url.origin, { userId, role });
	const year = currentYear();
	const [a, groups, levels] = await Promise.all([headerP, groupsP, levelsP]);
	if (!a) {
		view.catch(() => {});
		error(404, 'Athlete not found');
	}
	return {
		athlete: {
			id: a.id,
			name: a.name,
			birthYear: a.birthYear,
			notes: a.notes,
			levels,
			selfInvite: selfInviteRule(a.birthYear, year),
			groups: groups.filter((g) => !g.leftOn && !g.archivedAt),
			pastGroups: groups.filter((g) => g.leftOn)
		},
		view
	};
};

/** The athlete's level in each program, with names, in program order. */
function athleteLevelNames(gymId: string, athleteId: string) {
	return db
		.select({
			programId: program.id,
			programName: program.name,
			levelId: level.id,
			levelName: level.name
		})
		.from(athleteLevel)
		.innerJoin(level, eq(level.id, athleteLevel.levelId))
		.innerJoin(program, eq(program.id, athleteLevel.programId))
		.where(and(eq(athleteLevel.athleteId, athleteId), eq(program.gymId, gymId)))
		.orderBy(asc(program.sortOrder), asc(program.name));
}

/** Every group membership of the athlete (current and past), gym-scoped in the WHERE. */
function athleteGroups(gymId: string, athleteId: string) {
	return db
		.select({
			id: group.id,
			kind: group.kind,
			name: group.name,
			archivedAt: group.archivedAt,
			joinedOn: groupMember.joinedOn,
			leftOn: groupMember.leftOn
		})
		.from(groupMember)
		.innerJoin(group, eq(group.id, groupMember.groupId))
		.innerJoin(athlete, eq(athlete.id, groupMember.athleteId))
		.where(
			and(eq(groupMember.athleteId, athleteId), eq(group.gymId, gymId), eq(athlete.gymId, gymId))
		)
		.orderBy(asc(group.kind), desc(groupMember.joinedOn), asc(group.name));
}

async function loadAthleteView(
	gymId: string,
	athleteId: string,
	headerP: Promise<unknown>,
	origin: string,
	viewer: Viewer
) {
	const [curriculum, st, groups, history, notes, logins, invites] = await Promise.all([
		getCurriculum(gymId),
		getAthleteSkills(athleteId),
		db
			.select({ id: group.id, name: group.name, kind: group.kind, levelId: group.levelId })
			.from(group)
			.where(and(eq(group.gymId, gymId), isNull(group.archivedAt)))
			.orderBy(asc(group.name)),
		getHistory({ gymId, athleteId, limit: 5 }, viewer),
		latestNotes([athleteId]),
		// Names and emails of family logins are for owners only; coaches see how many there are.
		headerP.then(() => loginsForAthlete(gymId, athleteId)),
		athleteInvites(gymId, athleteId)
	]);
	const statuses = Object.fromEntries(
		[...st].map(([k, v]) => [k, { status: v.status, masteredAt: v.masteredAt }])
	);

	return {
		curriculum,
		statuses,
		groups,
		history,
		latestNotes: notes.get(athleteId) ?? {},
		loginCount: logins.length,
		logins:
			viewer.role === 'owner'
				? logins.map((l) => ({
						userId: l.userId,
						name: l.name,
						email: l.email,
						relation: l.relation,
						// false only for links made before confirmations existed (migrated)
						confirmed: !!l.confirmedAt
					}))
				: [],
		invites: invites.map((i) => ({
			id: i.id,
			relation: i.relation,
			expiresAt: i.expiresAt,
			refused: !!i.refusedAt,
			url: i.refusedAt ? null : `${origin}/invite/${i.token}`
		})),
		refusal: invites.some((i) => i.refusedAt)
	};
}

async function load404(event: Parameters<Actions[string]>[0]) {
	const s = staff(event);
	const a = await getAthleteInGym(s.gymId, event.params.athleteId!);
	if (!a) error(404, 'Athlete not found');
	return { ...s, a };
}

export const actions: Actions = {
	setStatus: async (event) => {
		const { gymId, userId, a } = await load404(event);
		const form = await event.request.formData();
		const status = form.get('status');
		if (!isStatus(status)) return fail(400, { message: 'Invalid status' });
		const ok = await setSkillStatus({
			gymId,
			athleteId: a.id,
			skillId: str(form, 'skillId'),
			status,
			byUserId: userId
		});
		if (!ok) return fail(400, { message: 'Unknown skill' });
	},
	...staffHistoryActions,
	update: async (event) => {
		const { gymId, a } = await load404(event);
		const form = await event.request.formData();
		const name = str(form, 'name');
		if (!name) return fail(400, { message: 'Name is required' });
		await db
			.update(athlete)
			.set({
				name,
				birthYear: Number(str(form, 'birthYear')) || null,
				notes: str(form, 'notes') || null
			})
			.where(and(eq(athlete.id, a.id), eq(athlete.gymId, gymId)));
		// One level select per program, named `level:<programId>`.
		const { programs } = await getCurriculum(gymId);
		for (const p of programs) {
			const key = `level:${p.id}`;
			if (!form.has(key)) continue;
			const ok = await setAthleteLevel({
				gymId,
				athleteIds: [a.id],
				programId: p.id,
				levelId: str(form, key) || null
			});
			if (!ok) return fail(400, { message: 'Unknown level' });
		}
		return { saved: true };
	},
	...moveUpActions(),
	joinGroup: async (event) => {
		const { gymId, a } = await load404(event);
		const ok = await addToGroup(gymId, str(await event.request.formData(), 'groupId'), [a.id]);
		if (!ok) return fail(400, { message: 'That group is archived' });
	},
	leaveGroup: async (event) => {
		const { gymId, a } = await load404(event);
		await removeFromGroup(gymId, str(await event.request.formData(), 'groupId'), [a.id]);
	},
	invite: async (event) => {
		const { gymId, userId, a } = await load404(event);
		const form = await event.request.formData();
		const relation = str(form, 'relation') === 'self' ? 'self' : 'guardian';
		const r = await createAthleteInvite({
			gymId,
			athleteId: a.id,
			birthYear: a.birthYear,
			relation,
			createdBy: userId,
			staffConfirmed13: form.get('confirm13') === 'on',
			year: currentYear()
		});
		if (!r.ok) return fail(400, { message: r.message });
		return { invited: true };
	},
	revokeInvite: async (event) => {
		const { gymId, role, a } = await load404(event);
		const id = str(await event.request.formData(), 'id');
		const ok = await revokeAthleteInvite(gymId, a.id, id, role === 'owner');
		if (!ok) return fail(400, { message: 'Only an owner can clear that.' });
	},
	/** Owners only: remove one login's link to this athlete. */
	unlink: async (event) => {
		const { gymId } = owner(event);
		const a = await getAthleteInGym(gymId, event.params.athleteId!);
		if (!a) error(404, 'Athlete not found');
		const ok = await removeLink(gymId, a.id, str(await event.request.formData(), 'userId'));
		if (!ok) return fail(404, { message: 'That login is not linked to this athlete' });
		return { unlinked: true };
	},
	delete: async (event) => {
		const { gymId, a } = await load404(event);
		await db.delete(athlete).where(eq(athlete.id, a.id));
		redirect(303, `/g/${gymId}/athletes`);
	}
};
