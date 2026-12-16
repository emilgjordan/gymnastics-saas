/**
 * Roster import is owner-only. Two layers are checked: the gym access hook (refuses any `(owner)`
 * route to coaches and athletes) and the page's own load and actions (owner() again).
 * The database is mocked; a call that got past the checks would reach it and fail the test.
 */
import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbRole = vi.hoisted(() => ({ role: 'coach' as string }));

vi.mock('$lib/server/db', () => {
	// The hook's membership query: select().from().innerJoin().where().limit() → one row.
	const chain: Record<string, unknown> = {};
	for (const m of ['select', 'from', 'innerJoin', 'where']) chain[m] = () => chain;
	chain.limit = async () => [{ gymId: 'g1', gymName: 'Gym', memberId: 'm1', role: dbRole.role }];
	return {
		db: new Proxy(chain, {
			get(target, key) {
				if (key in target) return target[key as string];
				throw new Error(`database touched: db.${String(key)}`);
			}
		})
	};
});
vi.mock('$lib/server/auth', () => ({ auth: {} }));
vi.mock('better-auth/svelte-kit', () => ({ svelteKitHandler: vi.fn() }));

const ROUTE = '/g/[gymId]/(staff)/(owner)/athletes/import';

function event(role: string | null, method = 'GET') {
	const body = new FormData();
	body.set('rows', JSON.stringify([{ line: 2, fullName: 'Emma Johnson' }]));
	return {
		params: { gymId: 'g1' },
		route: { id: ROUTE },
		url: new URL('http://localhost/g/g1/athletes/import'),
		request: new Request('http://localhost/g/g1/athletes/import?/import', {
			method,
			body: method === 'POST' ? body : undefined
		}),
		locals: {
			user: { id: 'u1' },
			gym: { id: 'g1', name: 'Gym' },
			membership: role ? { id: 'm1', role } : undefined
		}
	} as unknown as RequestEvent;
}

const page = () => import('../../routes/g/[gymId]/(staff)/(owner)/athletes/import/+page.server');

describe('roster import permissions', () => {
	beforeEach(() => vi.clearAllMocks());

	it.each(['coach', 'student'])('the hook refuses a %s with 403', async (role) => {
		dbRole.role = role;
		const { handleGymAccess } = await import('../../hooks.server');
		const resolve = vi.fn();
		const run = handleGymAccess({ event: event(role), resolve } as never);
		if (role === 'student') {
			// Athletes are sent to their own page before the owner check.
			await expect(run).rejects.toMatchObject({ status: 303, location: '/g/g1/me' });
		} else {
			await expect(run).rejects.toMatchObject({ status: 403 });
		}
		expect(resolve).not.toHaveBeenCalled();
	});

	it('the hook lets an owner through', async () => {
		dbRole.role = 'owner';
		const { handleGymAccess } = await import('../../hooks.server');
		const resolve = vi.fn(async () => new Response('ok'));
		await handleGymAccess({ event: event('owner'), resolve } as never);
		expect(resolve).toHaveBeenCalledOnce();
	});

	it.each(['coach', 'student'])('load refuses a %s with 403', async (role) => {
		const { load } = await page();
		await expect(Promise.resolve().then(() => load(event(role) as never))).rejects.toMatchObject({
			status: 403
		});
	});

	it.each([
		['preview', 'coach'],
		['preview', 'student'],
		['import', 'coach'],
		['import', 'student']
	] as const)('the %s action refuses a %s with 403', async (action, role) => {
		const { actions } = await page();
		await expect(
			Promise.resolve().then(() => actions[action](event(role, 'POST') as never))
		).rejects.toMatchObject({ status: 403 });
	});

	it('refuses a request with no gym membership', async () => {
		const { actions } = await page();
		await expect(
			Promise.resolve().then(() => actions.import(event(null, 'POST') as never))
		).rejects.toMatchObject({ status: 403 });
	});
});
