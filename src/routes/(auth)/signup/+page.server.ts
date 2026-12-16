import { redirect, type RequestEvent } from '@sveltejs/kit';
import { safeNext } from '$lib/server/util';
import { signInSocial, signUpEmail } from '$lib/server/authActions';
import { selfInviteGate } from '$lib/server/inviteAge';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	if (event.locals.user) redirect(303, safeNext(event.url.searchParams.get('next')));
	await gate(event);
};

/** An athlete invite asks the date of birth before any account is made. */
async function gate(event: RequestEvent) {
	const back = await selfInviteGate(event);
	if (back) redirect(303, back);
}

export const actions: Actions = {
	email: async (event) => {
		await gate(event);
		return signUpEmail(event);
	},
	github: async (event) => {
		await gate(event);
		return signInSocial(event);
	}
};
