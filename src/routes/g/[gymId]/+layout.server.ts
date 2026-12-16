import { linkedAthletes } from '$lib/server/family';
import type { LayoutServerLoad } from './$types';

// Access is enforced in hooks.server.ts; locals.gym/membership are guaranteed here.
export const load: LayoutServerLoad = async ({ locals }) => {
	const role = locals.membership!.role;
	const links = await linkedAthletes(locals.gym!.id, locals.user!.id);
	// Athletes with their own login see "My progress"; parents (and staff who are parents) "My family".
	const ownOnly = links.length > 0 && links.every((l) => l.relation === 'self');
	return {
		gym: locals.gym!,
		role,
		roleLabel:
			role === 'owner' ? 'Owner' : role === 'coach' ? 'Coach' : ownOnly ? 'Athlete' : 'Family',
		memberId: locals.membership!.id,
		familyLabel: ownOnly ? 'My progress' : 'My family',
		// Staff who are also a parent here (linked to an athlete) get a link to the family view.
		staffFamily: role !== 'student' && links.length > 0
	};
};
