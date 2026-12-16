/**
 * The SQL behind the family access rule (family.ts), built on a drizzle instance with no
 * connection. Every lookup must filter on both the login and the gym.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('./db', async () => {
	const { drizzle } = await import('drizzle-orm/postgres-js');
	const schema = await import('./db/schema');
	return { db: drizzle.mock({ schema }) };
});

describe('family access SQL', () => {
	it("filters on the login and the athlete's gym", async () => {
		const { linkedAthletes } = await import('./family');
		const q = linkedAthletes('g1', 'u1').toSQL();
		expect(q.sql).toContain('from "athlete_login" inner join "athlete"');
		expect(q.sql).toMatch(/"athlete_login"\."user_id" = \$1 and "athlete"\."gym_id" = \$2/);
		expect(q.params).toEqual(['u1', 'g1']);
	});

	it('a single athlete lookup also pins the athlete id', async () => {
		const { linkedQueryForTest } = await import('./family');
		const q = linkedQueryForTest('g1', 'u1', 'a1').toSQL();
		expect(q.sql).toMatch(
			/"athlete_login"\."user_id" = \$1 and "athlete"\."gym_id" = \$2 and "athlete_login"\."athlete_id" = \$3/
		);
		expect(q.params).toEqual(['u1', 'g1', 'a1']);
	});

	it("an athlete's logins are scoped to the gym", async () => {
		const { loginsForAthlete } = await import('./family');
		const q = loginsForAthlete('g1', 'a1').toSQL();
		expect(q.sql).toMatch(/"athlete_login"\."athlete_id" = \$1 and "athlete"\."gym_id" = \$2/);
	});
});
