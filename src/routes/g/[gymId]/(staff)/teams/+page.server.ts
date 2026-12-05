import { createGroupAction, loadGroupList } from '$lib/server/groups';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadGroupList(event, 'team');

export const actions: Actions = { create: createGroupAction('team') };
