import { db } from './db';
import { gym, member } from './db/schema';
import { seedCurriculum } from './seedCurriculum';

export async function createGym(opts: {
	name: string;
	/** IANA time zone; null falls back to each viewer's device time. */
	timeZone: string | null;
	ownerUserId: string;
	/** Starter program keys from `starterPrograms`; none gives one empty program. */
	programs: string[];
}) {
	return db.transaction(async (tx) => {
		const [g] = await tx
			.insert(gym)
			.values({ name: opts.name, timeZone: opts.timeZone })
			.returning();
		await tx.insert(member).values({ gymId: g.id, userId: opts.ownerUserId, role: 'owner' });
		await seedCurriculum(tx, g.id, opts.programs);
		return g;
	});
}
