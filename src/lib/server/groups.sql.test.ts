/**
 * The SQL behind restoring an archived group (groups.ts), built on a drizzle instance with no
 * connection. Restore must find exactly the rows the latest archive ended, inside the gym.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('./db', async () => {
	const { drizzle } = await import('drizzle-orm/postgres-js');
	const schema = await import('./db/schema');
	return { db: drizzle.mock({ schema }) };
});

const { db } = await import('./db');
const { archivedRoster, inOtherClass } = await import('./groups');

describe('archived roster SQL', () => {
	const q = archivedRoster(db, 'g1', 'grp1').toSQL();

	it("matches rows marked with the group's current archive, not a leave date", () => {
		expect(q.sql).toContain('"group_member"."archived_at" = "gym_group"."archived_at"');
		expect(q.sql.split(' where ')[1]).not.toContain('left_on');
	});

	it('is scoped to the group and to athletes of the gym', () => {
		expect(q.sql).toMatch(
			/"group_member"\."group_id" = \$1 and "gym_group"\."gym_id" = \$2 and "athlete"\."gym_id" = \$3/
		);
		expect(q.params).toEqual(['grp1', 'g1', 'g1']);
	});
});

describe('in another class SQL', () => {
	const q = inOtherClass(db, 'g1', 'grp1', 'p1', ['a1', 'a2']).toSQL();

	it('looks only at current members of other active classes in the same program', () => {
		expect(q.sql).toContain('"gym_group"."kind" = $2');
		expect(q.sql).toContain('"gym_group"."archived_at" is null');
		expect(q.sql).toContain('"level"."program_id" = $3');
		expect(q.sql).toContain('"gym_group"."id" <> $4');
		expect(q.sql).toContain('"group_member"."left_on" is null');
		expect(q.params).toEqual(['g1', 'class', 'p1', 'grp1', 'a1', 'a2']);
	});
});
