import { hasFamily } from '$lib/server/family';
import type { LayoutServerLoad } from './$types';

// Access is enforced in hooks.server.ts; locals.gym/membership are guaranteed here.
export const load: LayoutServerLoad = async ({ locals }) => {
	const role = locals.membership!.role;
	return {
		gym: locals.gym!,
		role,
		memberId: locals.membership!.id,
		// Staff who are also a parent here (linked to an athlete) get a "My family" link.
		staffFamily: role !== 'student' && (await hasFamily(locals.gym!.id, locals.user!.id))
	};
};
