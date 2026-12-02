import { staffHistoryActions } from '$lib/server/historyRoutes';
import { loadSkillHistory } from '$lib/server/historyPages';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadSkillHistory(event, 'staff');

export const actions: Actions = staffHistoryActions;
