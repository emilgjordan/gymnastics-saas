import { requestPasswordReset } from '$lib/server/authActions';
import type { Actions } from './$types';

export const actions: Actions = { default: requestPasswordReset };
