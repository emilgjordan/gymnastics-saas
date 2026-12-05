import { createGroupAction, loadGroupList } from '$lib/server/groups';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadGroupList(event, 'class');

export const actions: Actions = { create: createGroupAction('class') };
