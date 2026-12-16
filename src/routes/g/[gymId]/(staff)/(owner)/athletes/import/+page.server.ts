import { fail } from '@sveltejs/kit';
import { owner } from '$lib/server/guards';
import {
	StaleImportError,
	importOptions,
	parseImportForm,
	previewImport,
	runImport
} from '$lib/server/rosterImport';
import type { Actions, PageServerLoad } from './$types';

// Owner only: hooks.server.ts refuses non-owners for any (owner) route; owner() checks again here.

export const load: PageServerLoad = async (event) => {
	const { gymId } = owner(event);
	return importOptions(gymId);
};

export const actions: Actions = {
	preview: async (event) => {
		const { gymId } = owner(event);
		const req = parseImportForm(await event.request.formData());
		if (typeof req === 'string') return fail(400, { message: req });
		const result = await previewImport(gymId, req);
		if ('error' in result) return fail(400, { message: result.error });
		return { preview: result };
	},
	import: async (event) => {
		const { gymId } = owner(event);
		const req = parseImportForm(await event.request.formData());
		if (typeof req === 'string') return fail(400, { message: req });
		try {
			const result = await runImport(gymId, req);
			if ('error' in result) return fail(400, { message: result.error });
			return { imported: result };
		} catch (e) {
			if (e instanceof StaleImportError)
				return fail(409, {
					stale: true,
					message:
						'Athletes in Chalkboard changed since this preview, so nothing was imported. Check the updated preview and import again.'
				});
			throw e;
		}
	}
};
