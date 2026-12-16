/**
 * Family view access. Who may see an athlete's read-only family view (`/g/[gymId]/me/…`) is decided
 * by athlete_login links, read only through family.ts. Here family.ts is replaced by an in-memory
 * link store, and the database by a stub whose every query returns no rows, so these tests check
 * the rules in the guards, the pages and the actions. family.sql.test.ts checks family.ts's SQL.
 */
import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Link = {
	gymId: string;
	athleteId: string;
	name: string;
	userId: string;
	relation: 'guardian' | 'self';
};
const store = vi.hoisted(() => ({ links: [] as Link[], dbRows: [] as unknown[] }));

vi.mock('$lib/server/db', () => {
	// Any query chain resolves to store.dbRows (the hook's membership query, mostly).
	const chain: Record<string | symbol, unknown> = new Proxy(
		{},
		{
			get(_t, key) {
				if (key === 'then')
					return (res: (v: unknown) => unknown) => Promise.resolve(store.dbRows).then(res);
				return () => chain;
			}
		}
	);
	return { db: chain };
});
vi.mock('$lib/server/family', () => {
	const mine = (gymId: string, userId: string) =>
		store.links.filter((l) => l.gymId === gymId && l.userId === userId);
	return {
		linkedAthletes: async (gymId: string, userId: string) =>
			mine(gymId, userId).map((l) => ({ id: l.athleteId, name: l.name, relation: l.relation })),
		linkedAthlete: async (gymId: string, userId: string, athleteId: string) => {
			const l = mine(gymId, userId).find((x) => x.athleteId === athleteId);
			return l ? { id: l.athleteId, name: l.name, relation: l.relation } : null;
		},
		loginsForAthlete: async () => [],
		removeLink: vi.fn(async (gymId: string, athleteId: string, userId: string) => {
			const before = store.links.length;
			store.links = store.links.filter(
				(l) => !(l.gymId === gymId && l.athleteId === athleteId && l.userId === userId)
			);
			return store.links.length < before;
		})
	};
});
vi.mock('$lib/server/athletes', () => ({
	getCurriculum: async () => ({ programs: [], levels: [], apparatus: [], skills: [] }),
	getAthleteInGym: async (gymId: string, id: string) =>
		gymId === 'g1' ? { id, gymId, name: id, birthYear: 2012 } : null,
	getAthleteSkills: async () => new Map(),
	setAthleteLevel: vi.fn(),
	setSkillStatus: vi.fn(),
	recordSkillUpdate: vi.fn()
}));
vi.mock('$lib/server/history', async (orig) => ({
	...(await orig<typeof import('./history')>()),
	getHistory: async () => ({ entries: [], next: null }),
	latestNotes: async () => new Map()
}));
vi.mock('$lib/server/auth', () => ({ auth: {} }));
vi.mock('better-auth/svelte-kit', () => ({ svelteKitHandler: vi.fn() }));

// Kate is Emma's parent; Wei is a coach and Leo's parent; Ana is a student login with no links.
const KATE = 'u-kate';
const WEI = 'u-wei';
const ANA = 'u-ana';
const MIA = 'u-mia';

function event(opts: {
	userId: string;
	role: 'owner' | 'coach' | 'student';
	route: string;
	athleteId?: string;
	form?: Record<string, string>;
}) {
	const body = new FormData();
	for (const [k, v] of Object.entries(opts.form ?? {})) body.set(k, v);
	return {
		params: { gymId: 'g1', athleteId: opts.athleteId },
		route: { id: opts.route },
		url: new URL('http://localhost/g/g1'),
		request: new Request('http://localhost/g/g1', {
			method: opts.form ? 'POST' : 'GET',
			body: opts.form ? body : undefined
		}),
		locals: {
			user: { id: opts.userId },
			gym: { id: 'g1', name: 'Gym' },
			membership: { id: 'm-' + opts.userId, role: opts.role }
		}
	} as unknown as RequestEvent;
}

const run = <T>(f: () => T) => Promise.resolve().then(f);
const mePage = () => import('../../routes/g/[gymId]/me/+page.server');
const historyEntries = () =>
	import('../../routes/g/[gymId]/me/[athleteId]/history/entries/+server');
const athletePage = () =>
	import('../../routes/g/[gymId]/(staff)/athletes/[athleteId]/+page.server');
const ME = '/g/[gymId]/me';
const ME_ENTRIES = '/g/[gymId]/me/[athleteId]/history/entries';

async function meProfiles(userId: string, role: 'owner' | 'coach' | 'student') {
	const { load } = await mePage();
	const data = (await load(event({ userId, role, route: ME }) as never)) as {
		me: Promise<{ profiles: { athlete: { id: string } }[] }>;
	};
	return (await data.me).profiles.map((p) => p.athlete.id);
}

describe('family view access', () => {
	beforeEach(() => {
		store.dbRows = [];
		store.links = [
			{ gymId: 'g1', athleteId: 'emma', name: 'Emma', userId: KATE, relation: 'guardian' },
			{ gymId: 'g1', athleteId: 'leo', name: 'Leo', userId: WEI, relation: 'guardian' },
			// Kate also follows a child at another gym; never shown at g1.
			{ gymId: 'g2', athleteId: 'zed', name: 'Zed', userId: KATE, relation: 'guardian' },
			// Mia has her own login (13+).
			{ gymId: 'g1', athleteId: 'mia', name: 'Mia', userId: MIA, relation: 'self' }
		];
	});

	it('a linked login sees only its own athletes', async () => {
		expect(await meProfiles(KATE, 'student')).toEqual(['emma']);
	});

	it('a linked login opens its own athlete and gets a 404 for any other', async () => {
		const { GET } = await historyEntries();
		const mine = event({ userId: KATE, role: 'student', route: ME_ENTRIES, athleteId: 'emma' });
		await expect(GET(mine as never)).resolves.toBeInstanceOf(Response);
		for (const other of ['leo', 'zed', 'nobody']) {
			const e = event({ userId: KATE, role: 'student', route: ME_ENTRIES, athleteId: other });
			await expect(run(() => GET(e as never))).rejects.toMatchObject({ status: 404 });
		}
	});

	it('an unlinked student login sees no athletes and no athlete page', async () => {
		expect(await meProfiles(ANA, 'student')).toEqual([]);
		const { GET } = await historyEntries();
		const e = event({ userId: ANA, role: 'student', route: ME_ENTRIES, athleteId: 'emma' });
		await expect(run(() => GET(e as never))).rejects.toMatchObject({ status: 404 });
	});

	it('a removed link loses access at once', async () => {
		const { actions } = await athletePage();
		const unlink = event({
			userId: 'u-owner',
			role: 'owner',
			route: '/g/[gymId]/(staff)/athletes/[athleteId]',
			athleteId: 'emma',
			form: { userId: KATE }
		});
		await expect(actions.unlink(unlink as never)).resolves.toEqual({ unlinked: true });
		expect(await meProfiles(KATE, 'student')).toEqual([]);
		const { GET } = await historyEntries();
		const e = event({ userId: KATE, role: 'student', route: ME_ENTRIES, athleteId: 'emma' });
		await expect(run(() => GET(e as never))).rejects.toMatchObject({ status: 404 });
	});

	it('a coach cannot remove a link', async () => {
		const { actions } = await athletePage();
		const unlink = event({
			userId: WEI,
			role: 'coach',
			route: '/g/[gymId]/(staff)/athletes/[athleteId]',
			athleteId: 'emma',
			form: { userId: KATE }
		});
		await expect(run(() => actions.unlink(unlink as never))).rejects.toMatchObject({
			status: 403
		});
		expect(store.links.some((l) => l.userId === KATE && l.athleteId === 'emma')).toBe(true);
	});

	it("a staff guardian sees their own child's family view", async () => {
		expect(await meProfiles(WEI, 'coach')).toEqual(['leo']);
		const { GET } = await historyEntries();
		const e = event({ userId: WEI, role: 'coach', route: ME_ENTRIES, athleteId: 'leo' });
		await expect(GET(e as never)).resolves.toBeInstanceOf(Response);
	});

	it("a coach can't see the family view of other kids", async () => {
		const { GET } = await historyEntries();
		const e = event({ userId: WEI, role: 'coach', route: ME_ENTRIES, athleteId: 'emma' });
		// Sent to the staff page for that athlete instead; no family data is returned.
		await expect(run(() => GET(e as never))).rejects.toMatchObject({
			status: 303,
			location: '/g/g1/athletes/emma/history'
		});
	});

	it('a coach with no linked child is sent from the family page to the dashboard', async () => {
		const { load } = await mePage();
		const e = event({ userId: 'u-carlos', role: 'coach', route: ME });
		await expect(run(() => load(e as never))).rejects.toMatchObject({
			status: 303,
			location: '/g/g1'
		});
	});

	it('the gym layout offers "My family" only to staff with a linked child', async () => {
		const { load } = await import('../../routes/g/[gymId]/+layout.server');
		type L = { staffFamily: boolean; familyLabel: string; roleLabel: string };
		const layout = async (userId: string, role: 'coach' | 'student') =>
			(await load(event({ userId, role, route: '/g/[gymId]' }) as never)) as L;
		expect(await layout(WEI, 'coach')).toMatchObject({
			staffFamily: true,
			familyLabel: 'My family',
			roleLabel: 'Coach'
		});
		expect((await layout('u-carlos', 'coach')).staffFamily).toBe(false);
		// Parents get "My family"; an athlete's own login gets "My progress".
		expect(await layout(KATE, 'student')).toMatchObject({
			staffFamily: false,
			familyLabel: 'My family',
			roleLabel: 'Family'
		});
		expect(await layout(MIA, 'student')).toMatchObject({
			familyLabel: 'My progress',
			roleLabel: 'Athlete'
		});
	});

	it('the hook keeps a family login out of staff pages', async () => {
		store.dbRows = [{ gymId: 'g1', gymName: 'Gym', memberId: 'm1', role: 'student' }];
		const { handleGymAccess } = await import('../../hooks.server');
		const resolve = vi.fn();
		const e = event({
			userId: KATE,
			role: 'student',
			route: '/g/[gymId]/(staff)/athletes/[athleteId]',
			athleteId: 'emma'
		});
		await expect(run(() => handleGymAccess({ event: e, resolve } as never))).rejects.toMatchObject({
			status: 303,
			location: '/g/g1/me'
		});
		expect(resolve).not.toHaveBeenCalled();
	});
});
