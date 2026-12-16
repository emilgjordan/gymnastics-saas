import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { getAthleteInGym } from './athletes';
import { linkedAthlete } from './family';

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
 * Family view (read-only) of an athlete linked to this login, through `athlete_login`.
 * Students: any other athlete id gives a 404 (not 403) so it doesn't reveal that the athlete exists.
 * Staff who are linked (a coach's own child) get the family view too; for any other athlete they
 * are sent to the matching staff page, never the family view.
 * The returned role is always 'student': the family view shows what families see, even to staff.
 */
export async function ownAthlete(event: RequestEvent, athleteId: string, staffPath: string) {
	const m = event.locals.membership;
	const gymId = event.locals.gym!.id;
	if (!m) error(404, 'Not found');
	const userId = event.locals.user!.id;
	const a = await linkedAthlete(gymId, userId, athleteId);
	if (!a) {
		if (m.role !== 'student') redirect(303, `/g/${gymId}/athletes/${athleteId}${staffPath}`);
		error(404, 'Not found');
	}
	return { gymId, userId, role: 'student' as const, a };
}
