import { staffHistoryActions } from '$lib/server/historyRoutes';
import { loadAthleteHistory } from '$lib/server/historyPages';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadAthleteHistory(event, 'staff');

// Notes can be edited/deleted from the feed. Adding happens on the skill board or skill page.
export const actions: Actions = {
	editNote: staffHistoryActions.editNote,
	deleteNote: staffHistoryActions.deleteNote
};
