import { redirect } from '@sveltejs/kit';
import { safeNext } from '$lib/server/util';
import { signInEmail, signInSocial } from '$lib/server/authActions';
import { selfInviteGate } from '$lib/server/inviteAge';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, safeNext(url.searchParams.get('next')));
};

export const actions: Actions = {
	email: signInEmail,
	// GitHub sign-in creates an account for a new user, so an athlete invite's age question comes first.
	github: async (event) => {
		const back = await selfInviteGate(event);
		if (back) redirect(303, back);
		return signInSocial(event);
	}
};
