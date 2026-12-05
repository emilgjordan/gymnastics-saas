import { groupActions, loadGroupPage } from '$lib/server/groups';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadGroupPage(event, 'team');

export const actions: Actions = groupActions('team');
