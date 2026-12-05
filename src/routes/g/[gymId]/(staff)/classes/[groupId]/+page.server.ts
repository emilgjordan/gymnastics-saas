import { groupActions, loadGroupPage } from '$lib/server/groups';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadGroupPage(event, 'class');

export const actions: Actions = groupActions('class');
