import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { gym } from '$lib/server/db/schema';
import { owner } from '$lib/server/guards';
import { str } from '$lib/server/util';
import { isTimeZone } from '$lib/schedule';
import type { Actions } from './$types';

export const actions: Actions = {
	general: async (event) => {
		const { gymId } = owner(event);
		const form = await event.request.formData();
		const name = str(form, 'name');
		const timeZone = str(form, 'timeZone');
		if (!name) return fail(400, { message: 'Name is required' });
		// Empty keeps a gym that never set one on device time; a gym can't unset a zone it has.
		if (!timeZone && event.locals.gym!.timeZone)
			return fail(400, { message: 'Pick a time zone from the list' });
		if (timeZone && !isTimeZone(timeZone))
			return fail(400, { message: 'Pick a time zone from the list' });
		await db
			.update(gym)
			.set({ name, timeZone: timeZone || null })
			.where(eq(gym.id, gymId));
		return { saved: true };
	},
	delete: async (event) => {
		const { gymId } = owner(event);
		const confirmName = str(await event.request.formData(), 'confirm');
		if (confirmName !== event.locals.gym!.name)
			return fail(400, { deleteMessage: 'Type the gym name exactly to confirm.' });
		await db.delete(gym).where(eq(gym.id, gymId));
		redirect(303, '/app');
	}
};
