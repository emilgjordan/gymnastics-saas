/**
 * The athlete ("self") invite flow. The database is a recorder: every query chain it sees is kept,
 * so a test can check exactly what was written. The under-13 path must write nothing except the
 * invite's refusal mark, and the date of birth must not appear anywhere.
 */
import type { Cookies } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { method: string; args: unknown[] };
const rec = vi.hoisted(() => ({ chains: [] as Call[][], rows: [] as unknown[] }));

vi.mock('$lib/server/db', () => {
	function start(method: string, args: unknown[]) {
		const calls: Call[] = [{ method, args }];
		rec.chains.push(calls);
		const chain: object = new Proxy(
			{},
			{
				get(_t, key) {
					if (key === 'then')
						return (res: (v: unknown) => unknown) => Promise.resolve(rec.rows).then(res);
					return (...a: unknown[]) => {
						calls.push({ method: String(key), args: a });
						return chain;
					};
				}
			}
		);
		return chain;
	}
	const db = new Proxy(
		{},
		{
			get(_t, key) {
				if (key === 'transaction') return async (fn: (tx: unknown) => unknown) => fn(db);
				return (...a: unknown[]) => start(String(key), a);
			}
		}
	);
	return { db };
});
vi.mock('$env/dynamic/private', () => ({ env: { BETTER_AUTH_SECRET: 'test-secret' } }));
vi.mock('$lib/server/auth', () => ({ auth: {} }));

const NOW = new Date('2026-06-15T12:00:00Z');
const UNDER_13 = '2015-03-04';
const OVER_13 = '2010-03-04';

function fakeCookies() {
	const jar = new Map<string, string>();
	const cookies = {
		get: (n: string) => jar.get(n),
		set: vi.fn((n: string, v: string) => void jar.set(n, v)),
		delete: vi.fn((n: string) => void jar.delete(n))
	};
	return { jar, cookies: cookies as unknown as Cookies & typeof cookies };
}

const writes = () =>
	rec.chains.filter((c) => ['insert', 'update', 'delete', 'execute'].includes(c[0].method));
/** Every string and number reachable from the recorded queries (values, SQL params). */
function everything() {
	const out: string[] = [];
	const seen = new Set<unknown>();
	const walk = (v: unknown) => {
		if (typeof v === 'string' || typeof v === 'number') out.push(String(v));
		else if (v instanceof Date) out.push(v.toISOString());
		else if (v && typeof v === 'object' && !seen.has(v)) {
			seen.add(v);
			for (const x of Object.values(v)) walk(x);
		}
	};
	walk(rec.chains);
	return out.join('|');
}

/** A row as findOpenInvite's select returns it. */
function inviteRow(over: Record<string, unknown> = {}) {
	return {
		invite: {
			id: 'inv1',
			gymId: 'g1',
			token: 'tok',
			role: 'student',
			athleteId: 'a1',
			relation: 'self',
			createdBy: 'u-coach',
			ageConfirmedBy: null,
			ageConfirmedAt: null,
			refusedAt: null,
			expiresAt: new Date('2030-01-01'),
			usedAt: null,
			usedBy: null,
			createdAt: NOW,
			...over
		},
		athleteName: 'Mia Brown',
		birthYear: 2010
	};
}

beforeEach(() => {
	rec.chains = [];
	rec.rows = [];
});

describe('answerBirthDate', () => {
	it('under 13: only marks the invite refused; no account, cookie or date is stored', async () => {
		const { answerBirthDate } = await import('./inviteAge');
		const { cookies, jar } = fakeCookies();
		const r = await answerBirthDate({
			inviteId: 'inv1',
			input: UNDER_13,
			cookies,
			secure: false,
			now: NOW
		});
		expect(r).toBe('under_13');
		const w = writes();
		expect(w).toHaveLength(1);
		expect(w[0][0]).toMatchObject({ method: 'update' });
		const set = w[0].find((c) => c.method === 'set');
		expect(Object.keys(set!.args[0] as object)).toEqual(['refusedAt']);
		expect(rec.chains.some((c) => c[0].method === 'insert')).toBe(false);
		expect(cookies.set).not.toHaveBeenCalled();
		expect(jar.size).toBe(0);
		// The walk does see query parameters (the invite id), and no part of the date.
		expect(everything()).toContain('inv1');
		expect(everything()).not.toContain('2015');
	});

	it('13 or older: no database writes; a signed cookie without the date', async () => {
		const { answerBirthDate, hasAgePass } = await import('./inviteAge');
		const { cookies, jar } = fakeCookies();
		const r = await answerBirthDate({
			inviteId: 'inv1',
			input: OVER_13,
			cookies,
			secure: false,
			now: NOW
		});
		expect(r).toBe('ok');
		expect(rec.chains).toHaveLength(0);
		expect([...jar.values()].join()).not.toContain('2010');
		expect(hasAgePass(cookies, 'inv1', NOW.getTime())).toBe(true);
		// The pass is for this invite only.
		jar.set('invite_age_inv2', [...jar.values()][0]);
		expect(hasAgePass(cookies, 'inv2', NOW.getTime())).toBe(false);
	});

	it('an invalid date writes nothing', async () => {
		const { answerBirthDate } = await import('./inviteAge');
		const { cookies } = fakeCookies();
		const r = await answerBirthDate({
			inviteId: 'inv1',
			input: '2015-02-30',
			cookies,
			secure: false
		});
		expect(r).toBe('invalid');
		expect(rec.chains).toHaveLength(0);
		expect(cookies.set).not.toHaveBeenCalled();
	});

	it('a forged or expired pass is rejected', async () => {
		const { hasAgePass } = await import('./inviteAge');
		const { cookies, jar } = fakeCookies();
		const future = NOW.getTime() + 60_000;
		jar.set('invite_age_inv1', `${future}.forged`);
		expect(hasAgePass(cookies, 'inv1', NOW.getTime())).toBe(false);
		jar.set('invite_age_inv1', `${NOW.getTime() - 1}.x`);
		expect(hasAgePass(cookies, 'inv1', NOW.getTime())).toBe(false);
	});
});

describe('invite page', () => {
	const page = () => import('../../routes/invite/[token]/+page.server');
	function event(opts: { form?: Record<string, string>; user?: { id: string } }) {
		const body = new FormData();
		for (const [k, v] of Object.entries(opts.form ?? {})) body.set(k, v);
		const { cookies } = fakeCookies();
		return {
			params: { token: 'tok' },
			url: new URL('http://localhost/invite/tok'),
			request: new Request('http://localhost/invite/tok', { method: 'POST', body }),
			locals: { user: opts.user ?? null },
			cookies
		} as never;
	}

	it('a refused link cannot be retried with another date', async () => {
		rec.rows = [inviteRow({ refusedAt: NOW })];
		const { actions } = await page();
		const r = await actions.age(event({ form: { birthDate: OVER_13 } }));
		expect(r).toMatchObject({ status: 400 });
		expect(writes()).toHaveLength(0);
	});

	it('the under-13 answer through the page writes only the refusal', async () => {
		rec.rows = [inviteRow()];
		const { actions } = await page();
		await actions.age(event({ form: { birthDate: UNDER_13 } }));
		const w = writes();
		expect(w).toHaveLength(1);
		expect(w[0][0].method).toBe('update');
		expect(everything()).not.toContain('2015');
	});

	it('accepting a self invite without passing the age question does nothing', async () => {
		rec.rows = [inviteRow()];
		const { actions } = await page();
		// Not signed in: no redirect to sign-up either.
		await expect(actions.accept(event({}))).resolves.toMatchObject({ status: 400 });
		await expect(actions.accept(event({ user: { id: 'u1' } }))).resolves.toMatchObject({
			status: 400
		});
		expect(writes()).toHaveLength(0);
	});

	it('a self invite for an athlete now under 13 by birth year cannot be answered', async () => {
		rec.rows = [{ ...inviteRow(), birthYear: 2016 }];
		const { actions } = await page();
		const r = await actions.age(event({ form: { birthDate: OVER_13 } }));
		expect(r).toMatchObject({ status: 400 });
		expect(writes()).toHaveLength(0);
	});

	it('a parent must confirm they are the parent or guardian and 18+', async () => {
		rec.rows = [inviteRow({ relation: 'guardian' })];
		const { actions } = await page();
		const r = await actions.accept(event({ user: { id: 'u1' } }));
		expect(r).toMatchObject({ status: 400 });
		expect(writes()).toHaveLength(0);
	});
});

describe('sign-up gate', () => {
	it('sends sign-up back to a self invite whose age question is unanswered', async () => {
		rec.rows = [inviteRow()];
		const { selfInviteGate } = await import('./inviteAge');
		const { cookies } = fakeCookies();
		const e = { url: new URL('http://localhost/signup?next=/invite/tok'), cookies } as never;
		expect(await selfInviteGate(e)).toBe('/invite/tok');
	});

	it('lets sign-up go ahead for a parent invite or no invite', async () => {
		const { selfInviteGate } = await import('./inviteAge');
		const { cookies } = fakeCookies();
		rec.rows = [inviteRow({ relation: 'guardian' })];
		const e = { url: new URL('http://localhost/signup?next=/invite/tok'), cookies } as never;
		expect(await selfInviteGate(e)).toBeNull();
		const plain = { url: new URL('http://localhost/signup?next=/app'), cookies } as never;
		expect(await selfInviteGate(plain)).toBeNull();
	});
});
