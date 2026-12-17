import { fail, redirect } from '@sveltejs/kit';
import { createGym } from '$lib/server/gyms';
import { isTimeZone } from '$lib/schedule';
import { str } from '$lib/server/util';
import { starterPrograms } from '$lib/server/template';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/onboarding');
	return {
		starters: starterPrograms.map((p) => ({ key: p.key, name: p.name, blurb: p.blurb }))
	};
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const name = str(form, 'name');
		if (!name) return fail(400, { message: 'Please give your gym a name' });
		// Prefilled from the browser; without JavaScript it may be empty, which falls back to device time.
		const timeZone = str(form, 'timeZone');
		if (timeZone && !isTimeZone(timeZone))
			return fail(400, { message: 'Pick a time zone from the list' });
		const g = await createGym({
			name,
			timeZone: timeZone || null,
			ownerUserId: locals.user.id,
			programs: form.getAll('programs').map(String)
		});
		redirect(303, `/g/${g.id}`);
	},
	join: async ({ request }) => {
		const form = await request.formData();
		const raw = str(form, 'invite');
		const tok = raw.split('/invite/').pop()?.split(/[?#]/)[0] ?? '';
		if (!tok) return fail(400, { joinMessage: 'Paste the invite link you were sent' });
		redirect(303, `/invite/${encodeURIComponent(tok)}`);
	}
};
