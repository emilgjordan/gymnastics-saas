import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from './db';
import { athlete } from './db/schema';
import { getAthleteInGym } from './athletes';

export function staff(event: RequestEvent) {
	const m = event.locals.membership;
	if (!m || m.role === 'student') error(403, 'Coaches only');
	return {
		gymId: event.locals.gym!.id,
		userId: event.locals.user!.id,
		memberId: m.id,
		role: m.role
	};
}

export function owner(event: RequestEvent) {
	const s = staff(event);
	if (s.role !== 'owner') error(403, 'Owners only');
	return s;
}

/** Staff member of this gym looking at one of its athletes. 404 if the athlete isn't in the gym. */
export async function staffAthlete(event: RequestEvent, athleteId: string) {
	const s = staff(event);
	const a = await getAthleteInGym(s.gymId, athleteId);
	if (!a) error(404, 'Athlete not found');
	return { ...s, a };
}

/**
 * Athlete/parent login looking at an athlete linked to that login.
 * Any other athlete id gives a 404 (not 403) so it doesn't reveal that the athlete exists.
 * Staff are sent to the matching staff page instead.
 */
export async function ownAthlete(event: RequestEvent, athleteId: string, staffPath: string) {
	const m = event.locals.membership;
	const gymId = event.locals.gym!.id;
	if (!m) error(404, 'Not found');
	if (m.role !== 'student') redirect(303, `/g/${gymId}/athletes/${athleteId}${staffPath}`);
	const userId = event.locals.user!.id;
	const [a] = await db
		.select({ id: athlete.id, name: athlete.name, levelId: athlete.levelId })
		.from(athlete)
		.where(and(eq(athlete.id, athleteId), eq(athlete.gymId, gymId), eq(athlete.userId, userId)))
		.limit(1);
	if (!a) error(404, 'Not found');
	return { gymId, userId, role: m.role, a };
}
