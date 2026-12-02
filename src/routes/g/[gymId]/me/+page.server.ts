import { redirect } from '@sveltejs/kit';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { athlete, athleteSkill, team } from '$lib/server/db/schema';
import { getCurriculum } from '$lib/server/athletes';
import { getHistory, latestNotes } from '$lib/server/history';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => {
	if (locals.membership!.role !== 'student') redirect(303, `/g/${params.gymId}`);
	return { me: loadMe(params.gymId, locals.user!.id) };
};

async function loadMe(gymId: string, userId: string) {
	const profilesP = db
		.select({
			id: athlete.id,
			name: athlete.name,
			levelId: athlete.levelId,
			teamName: team.name
		})
		.from(athlete)
		.leftJoin(team, eq(team.id, athlete.teamId))
		.where(and(eq(athlete.gymId, gymId), eq(athlete.userId, userId)));

	const [curriculum, profiles] = await Promise.all([getCurriculum(gymId), profilesP]);
	const ids = profiles.map((p) => p.id);
	const [skillRows, notes, histories] = await Promise.all([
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
		)
	]);

	return {
		curriculum,
		profiles: profiles.map((a, i) => ({
			athlete: a,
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
