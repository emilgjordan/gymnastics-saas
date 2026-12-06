import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { auth } from './auth';
import { safeNext, str } from './util';

export async function signInSocial(event: RequestEvent) {
	const next = safeNext(event.url.searchParams.get('next'));
	const result = await auth.api.signInSocial({ body: { provider: 'github', callbackURL: next } });
	if (result.url) redirect(303, result.url);
	return fail(400, { message: 'GitHub sign-in failed' });
}

export async function signInEmail(event: RequestEvent) {
	const form = await event.request.formData();
	const email = str(form, 'email');
	try {
		await auth.api.signInEmail({
			body: { email, password: form.get('password')?.toString() ?? '' }
		});
	} catch (e) {
		if (e instanceof APIError) return fail(400, { email, message: 'Invalid email or password' });
		throw e;
	}
	redirect(303, safeNext(event.url.searchParams.get('next')));
}

export async function signUpEmail(event: RequestEvent) {
	const form = await event.request.formData();
	const email = str(form, 'email');
	const name = str(form, 'name');
	const password = form.get('password')?.toString() ?? '';
	if (!name) return fail(400, { email, name, message: 'Please enter your name' });
	if (password.length < 8)
		return fail(400, { email, name, message: 'Password must be at least 8 characters' });
	try {
		await auth.api.signUpEmail({ body: { email, password, name } });
	} catch (e) {
		if (e instanceof APIError)
			return fail(400, { email, name, message: e.message || 'Sign up failed' });
		throw e;
	}
	redirect(303, safeNext(event.url.searchParams.get('next')));
}

/**
 * Call a Better Auth endpoint through auth.handler, as the browser would, so its
 * built-in rate limiting (keyed on the client IP) applies. auth.api.* calls skip it.
 */
async function authRequest(event: RequestEvent, path: string, body: Record<string, unknown>) {
	const res = await auth.handler(
		new Request(`${event.url.origin}/api/auth${path}`, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				origin: event.url.origin,
				'x-forwarded-for': event.getClientAddress()
			},
			body: JSON.stringify(body)
		})
	);
	const data = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
	return { status: res.status, code: data?.code, message: data?.message };
}

const TOO_MANY = 'Too many attempts. Please wait a minute and try again.';

export async function requestPasswordReset(event: RequestEvent) {
	const form = await event.request.formData();
	const email = str(form, 'email');
	if (!email) return fail(400, { email, message: 'Please enter your email' });

	const next = event.url.searchParams.get('next');
	const redirectTo = next
		? `/reset-password?next=${encodeURIComponent(safeNext(next))}`
		: '/reset-password';
	const res = await authRequest(event, '/request-password-reset', { email, redirectTo });

	if (res.status === 429) return fail(429, { email, message: TOO_MANY });
	if (res.status === 400 && res.code === 'VALIDATION_ERROR')
		return fail(400, { email, message: 'Please enter a valid email address' });
	if (res.status !== 200) {
		console.error('[auth] request-password-reset failed', res.status, res.code);
		return fail(500, { email, message: 'Something went wrong. Please try again.' });
	}
	// Same answer whether or not the account exists.
	return { sent: true, email };
}

export async function resetPassword(event: RequestEvent) {
	const form = await event.request.formData();
	const token = str(form, 'token');
	const password = form.get('password')?.toString() ?? '';
	const confirm = form.get('confirm')?.toString() ?? '';

	if (!token) return fail(400, { invalidToken: true, message: '' });
	if (password.length < 8) return fail(400, { message: 'Password must be at least 8 characters' });
	if (password.length > 128)
		return fail(400, { message: 'Password must be at most 128 characters' });
	if (password !== confirm) return fail(400, { message: "Passwords don't match" });

	const res = await authRequest(event, '/reset-password', { token, newPassword: password });
	if (res.status === 429) return fail(429, { message: TOO_MANY });
	if (res.code === 'INVALID_TOKEN') return fail(400, { invalidToken: true, message: '' });
	if (res.status !== 200) return fail(400, { message: res.message || 'Could not update password' });

	const next = event.url.searchParams.get('next');
	redirect(
		303,
		next ? `/login?reset=1&next=${encodeURIComponent(safeNext(next))}` : '/login?reset=1'
	);
}
