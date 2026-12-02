/** Load functions for the per-athlete and per-skill history pages (staff and athlete/parent). */
import type { RequestEvent } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { db } from './db';
import { apparatus } from './db/schema';
import { getHistory, parseTypes } from './history';
import { currentStatus, skillInGym, viewerFor } from './historyRoutes';
import type { TypeFilter } from '$lib/history';

type Area = 'staff' | 'me';

function baseFor(area: Area, gymId: string, athleteId: string) {
	return area === 'staff' ? `/g/${gymId}/athletes/${athleteId}` : `/g/${gymId}/me/${athleteId}`;
}

export async function loadAthleteHistory(event: RequestEvent, area: Area) {
	const { gymId, athlete, viewer } = await viewerFor(event, area, '/history');
	const q = event.url.searchParams;
	const rawType = q.get('type');
	const type: TypeFilter = rawType === 'status' || rawType === 'note' ? rawType : 'all';
	const events = await db
		.select({ id: apparatus.id, name: apparatus.name })
		.from(apparatus)
		.where(eq(apparatus.gymId, gymId))
		.orderBy(asc(apparatus.sortOrder), asc(apparatus.name));
	const rawEvent = q.get('event');
	const eventId = rawEvent && events.some((e) => e.id === rawEvent) ? rawEvent : '';
	return {
		area,
		base: baseFor(area, gymId, athlete.id),
		athlete,
		events,
		filters: { event: eventId, type },
		// streamed: the header and filters render immediately
		page: getHistory(
			{
				gymId,
				athleteId: athlete.id,
				apparatusId: eventId || undefined,
				types: parseTypes(type)
			},
			viewer
		)
	};
}

export async function loadSkillHistory(event: RequestEvent, area: Area) {
	const skillId = event.params.skillId!;
	const { gymId, athlete, viewer } = await viewerFor(event, area, `/skills/${skillId}`);
	const [skill, status] = await Promise.all([
		skillInGym(gymId, skillId),
		currentStatus(athlete.id, skillId)
	]);
	return {
		area,
		base: baseFor(area, gymId, athlete.id),
		athlete,
		skill,
		status,
		canPost: area === 'staff',
		page: getHistory({ gymId, athleteId: athlete.id, skillId }, viewer)
	};
}
