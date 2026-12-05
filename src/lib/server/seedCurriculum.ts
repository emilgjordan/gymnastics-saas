// No $lib / $env imports here so this can be used from scripts/seed.ts too.
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { apparatus, level, program, skill } from './db/schema';
import { starterEvents, starterPrograms } from './template';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<PgQueryResultHKT, any>;

/**
 * Seeds a new gym with the chosen starter programs (keys from `starterPrograms`), in that order.
 * With no programs it still creates one empty "Gymnastics" program: every gym has at least one,
 * so new levels always have a ladder to go in. `names` optionally renames programs by key.
 * Returns program ids by key.
 */
export async function seedCurriculum(
	tx: Db,
	gymId: string,
	keys: string[],
	names: Record<string, string> = {}
) {
	const chosen = starterPrograms.filter((p) => keys.includes(p.key));
	if (!chosen.length) {
		await tx.insert(program).values({ gymId, name: 'Gymnastics', sortOrder: 0 });
		return {};
	}
	const events = await tx
		.insert(apparatus)
		.values(starterEvents.map((name, i) => ({ gymId, name, sortOrder: i })))
		.returning();
	const eventId = Object.fromEntries(events.map((e) => [e.name, e.id]));

	const ids: Record<string, string> = {};
	for (const [pi, prog] of chosen.entries()) {
		const [p] = await tx
			.insert(program)
			.values({ gymId, name: names[prog.key] ?? prog.name, sortOrder: pi })
			.returning();
		ids[prog.key] = p.id;
		for (const [i, lvl] of prog.levels.entries()) {
			const [l] = await tx
				.insert(level)
				.values({ gymId, programId: p.id, name: lvl.name, sortOrder: i })
				.returning();
			const rows = Object.entries(lvl.skills).flatMap(([event, skillNames]) =>
				(skillNames ?? []).map((name, j) => ({
					gymId,
					levelId: l.id,
					apparatusId: eventId[event],
					name,
					sortOrder: j
				}))
			);
			if (rows.length) await tx.insert(skill).values(rows);
		}
	}
	return ids;
}
