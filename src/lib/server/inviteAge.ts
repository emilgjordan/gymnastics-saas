/**
 * The "When were you born?" step of a self (athlete) invite. It runs before any sign-up, so a child
 * under 13 never gives a name, email or password.
 * - 13 or older: a signed cookie records that this invite passed (no date in it). Sign-up and accept
 *   need it, so the answer is tied to this browser.
 * - Under 13: the invite is marked refused, the only write. Nothing about the person is stored and
 *   the same link can't be tried again with another date.
 * The date itself is never stored or logged.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { checkBirthDate } from '$lib/age';
import { findOpenInvite, refuseInvite } from './invites';

const COOKIE = 'invite_age';
const MAX_AGE = 60 * 60; // an hour to sign up after answering

function secret() {
	const s = env.BETTER_AUTH_SECRET;
	if (!s) throw new Error('BETTER_AUTH_SECRET is not set');
	return s;
}

function sign(inviteId: string, expires: number) {
	return createHmac('sha256', secret())
		.update(`invite-age:${inviteId}:${expires}`)
		.digest('base64url');
}

function cookieName(inviteId: string) {
	return `${COOKIE}_${inviteId}`;
}

export function hasAgePass(cookies: Cookies, inviteId: string, now = Date.now()) {
	const v = cookies.get(cookieName(inviteId));
	if (!v) return false;
	const [exp, sig] = v.split('.');
	const expires = Number(exp);
	if (!expires || expires < now || !sig) return false;
	const want = Buffer.from(sign(inviteId, expires));
	const got = Buffer.from(sig);
	return want.length === got.length && timingSafeEqual(want, got);
}

export function clearAgePass(cookies: Cookies, inviteId: string) {
	cookies.delete(cookieName(inviteId), { path: '/' });
}

export type AgeAnswer = 'ok' | 'under_13' | 'invalid';

/**
 * Handle the answer for one self invite. The caller has checked the invite is open, a self invite,
 * still usable and not already refused.
 */
export async function answerBirthDate(opts: {
	inviteId: string;
	input: string;
	cookies: Cookies;
	secure: boolean;
	now?: Date;
}): Promise<AgeAnswer> {
	const now = opts.now ?? new Date();
	const result = checkBirthDate(opts.input, now);
	if (result === 'invalid') return 'invalid';
	if (result === 'under_13') {
		clearAgePass(opts.cookies, opts.inviteId);
		await refuseInvite(opts.inviteId);
		return 'under_13';
	}
	const expires = now.getTime() + MAX_AGE * 1000;
	opts.cookies.set(cookieName(opts.inviteId), `${expires}.${sign(opts.inviteId, expires)}`, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: opts.secure,
		maxAge: MAX_AGE
	});
	return 'ok';
}

/**
 * Sign-up gate: if sign-up is on its way back to a self invite (`?next=/invite/<token>`) whose age
 * question hasn't been answered 13+ in this browser, return the invite path to send the person
 * back to, so no account is made first. Null when sign-up may go ahead.
 */
export async function selfInviteGate(event: RequestEvent): Promise<string | null> {
	const next = event.url.searchParams.get('next') ?? '';
	const match = /^\/invite\/([A-Za-z0-9_-]+)$/.exec(next);
	if (!match) return null;
	const inv = await findOpenInvite(match[1]);
	if (!inv || inv.relation !== 'self') return null;
	return hasAgePass(event.cookies, inv.id) ? null : next;
}
