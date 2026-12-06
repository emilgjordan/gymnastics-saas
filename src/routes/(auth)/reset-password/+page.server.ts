import { resetPassword } from '$lib/server/authActions';
import type { Actions, PageServerLoad } from './$types';

// Better Auth sends the user here from the emailed link: with ?token=… when the
// token is valid, or ?error=INVALID_TOKEN when it's unknown, used or expired.
export const load: PageServerLoad = ({ url }) => {
	const token = url.searchParams.get('token');
	return { token: url.searchParams.has('error') ? null : token };
};

export const actions: Actions = { default: resetPassword };
