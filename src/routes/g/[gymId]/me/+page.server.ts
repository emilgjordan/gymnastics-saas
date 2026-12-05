import { redirect } from '@sveltejs/kit';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	athlete,
	athleteLevel,
	athleteSkill,
	group,
	groupCoach,
	groupMeeting,
	groupMember,
	member,
	user
} from '$lib/server/db/schema';
import { getCurriculum } from '$lib/server/athletes';
import { getHistory, latestNotes } from '$lib/server/history';
import { sortMeetings } from '$lib/schedule';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => {
	if (locals.membership!.role !== 'student') redirect(303, `/g/${params.gymId}`);
	return { me: loadMe(params.gymId, locals.user!.id) };
};

/**
 * Everything here is scoped to athletes linked to this login: every query joins `athlete` and
 * filters on `athlete.user_id = userId` (or uses ids that came from such a query).
 */
async function loadMe(gymId: string, userId: string) {
	const mine = and(eq(athlete.gymId, gymId), eq(athlete.userId, userId));
	const profilesP = db
		.select({ id: athlete.id, name: athlete.name })
		.from(athlete)
		.where(mine)
		.orderBy(asc(athlete.name));
	const levelsP = db
		.select({
			athleteId: athleteLevel.athleteId,
			programId: athleteLevel.programId,
			levelId: athleteLevel.levelId
		})
		.from(athleteLevel)
		.innerJoin(athlete, eq(athlete.id, athleteLevel.athleteId))
		.where(mine);
	const groupsP = db
		.select({
			athleteId: groupMember.athleteId,
			id: group.id,
			kind: group.kind,
			name: group.name,
			levelId: group.levelId
		})
		.from(groupMember)
		.innerJoin(athlete, eq(athlete.id, groupMember.athleteId))
		.innerJoin(group, eq(group.id, groupMember.groupId))
		.where(and(mine, eq(group.gymId, gymId), isNull(groupMember.leftOn), isNull(group.archivedAt)))
		.orderBy(asc(group.kind), asc(group.name));

	const [curriculum, profiles, levelRows, groupRows] = await Promise.all([
		getCurriculum(gymId),
		profilesP,
		levelsP,
		groupsP
	]);
	const ids = profiles.map((p) => p.id);
	const groupIds = [...new Set(groupRows.map((g) => g.id))];
	const [skillRows, notes, histories, meetings, coaches] = await Promise.all([
		ids.length
			? db
					.select({
						athleteId: athleteSkill.athleteId,
						skillId: athleteSkill.skillId,
						status: athleteSkill.status,
						masteredAt: athleteSkill.masteredAt
					})
					.from(athleteSkill)
					.where(inArray(athleteSkill.athleteId, ids))
			: [],
		latestNotes(ids),
		Promise.all(
			ids.map((id) => getHistory({ gymId, athleteId: id, limit: 5 }, { userId, role: 'student' }))
		),
		groupIds.length
			? db
					.select({
						groupId: groupMeeting.groupId,
						weekday: groupMeeting.weekday,
						startTime: groupMeeting.startTime,
						durationMinutes: groupMeeting.durationMinutes
					})
					.from(groupMeeting)
					.where(inArray(groupMeeting.groupId, groupIds))
			: [],
		groupIds.length
			? db
					.select({ groupId: groupCoach.groupId, name: user.name })
					.from(groupCoach)
					.innerJoin(member, eq(member.id, groupCoach.memberId))
					.innerJoin(user, eq(user.id, member.userId))
					.where(and(inArray(groupCoach.groupId, groupIds), eq(member.gymId, gymId)))
					.orderBy(asc(user.name))
			: []
	]);

	return {
		curriculum,
		profiles: profiles.map((a, i) => ({
			athlete: a,
			levels: Object.fromEntries(
				levelRows.filter((r) => r.athleteId === a.id).map((r) => [r.programId, r.levelId])
			),
			groups: groupRows
				.filter((g) => g.athleteId === a.id)
				.map((g) => ({
					id: g.id,
					kind: g.kind,
					name: g.name,
					levelId: g.levelId,
					meetings: sortMeetings(meetings.filter((m) => m.groupId === g.id)),
					coaches: coaches.filter((c) => c.groupId === g.id).map((c) => c.name)
				})),
			statuses: Object.fromEntries(
				skillRows
					.filter((r) => r.athleteId === a.id)
					.map((r) => [r.skillId, { status: r.status, masteredAt: r.masteredAt }])
			),
			latestNotes: notes.get(a.id) ?? {},
			history: histories[i]
		}))
	};
}
