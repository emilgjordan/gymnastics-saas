import { redirect } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { athlete, member } from '$lib/server/db/schema';
import { levelProgressFor } from '$lib/server/athletes';
import { listGroups } from '$lib/server/groups';
import { masteredSince, recentActivity } from '$lib/server/activity';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => {
	if (locals.membership!.role === 'student') redirect(303, `/g/${params.gymId}/me`);
	// Streamed: navigation commits immediately and the page shows a skeleton until this resolves.
	return { dashboard: loadDashboard(params.gymId, locals.membership!.id) };
};

async function loadDashboard(gymId: string, memberId: string) {
	const [athletes, coachCount, activity, mastered30, g] = await Promise.all([
		db.select({ id: athlete.id, name: athlete.name }).from(athlete).where(eq(athlete.gymId, gymId)),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(member)
			.where(and(eq(member.gymId, gymId), sql`${member.role} <> 'student'`)),
		recentActivity(gymId, { limit: 12 }),
		masteredSince(gymId, new Date(Date.now() - 30 * 86400_000)),
		listGroups(gymId, { archived: false, memberId })
	]);
	const { curriculum, athleteLevels, statuses, groups } = g;
	const multi = curriculum.programs.length > 1;
	const levelById = new Map(curriculum.levels.map((l) => [l.id, l]));

	// One entry per athlete per program they're ready to move up in.
	const ready = athletes.flatMap((a) =>
		Object.entries(athleteLevels.get(a.id) ?? {}).flatMap(([, levelId]) => {
			const p = levelProgressFor(a.id, levelId, curriculum, statuses);
			if (!p?.readyToMoveUp) return [];
			const lvl = levelById.get(levelId)!;
			return [
				{
					key: `${a.id}:${lvl.programId}`,
					id: a.id,
					name: a.name,
					level: multi ? lvl.label : lvl.name,
					next: p.nextLevel!.name
				}
			];
		})
	);

	const classes = groups.filter((x) => x.kind === 'class');
	const teams = groups
		.filter((x) => x.kind === 'team')
		.sort((a, b) => Number(b.mine) - Number(a.mine));

	return {
		stats: {
			athletes: athletes.length,
			classes: classes.length,
			teams: teams.length,
			coaches: coachCount[0]?.n ?? 0,
			mastered30,
			skills: curriculum.skills.length
		},
		ready,
		activity,
		myClasses: classes.filter((x) => x.mine),
		/** Every active class; the page shows today's when the viewer coaches none. */
		classes,
		teams,
		unassigned: athletes.filter((a) => !athleteLevels.get(a.id)).length
	};
}
