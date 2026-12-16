/**
 * Links between logins and athletes (`athlete_login`): who can see an athlete's read-only family
 * view. The only module that reads or writes that table, so every access rule lives here.
 * Every query is scoped by gym through the athlete row.
 */
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from './db';
import { athlete, athleteLogin, member, user, type AthleteLoginRelation } from './db/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Athletes of this gym linked to this login, by name. */
export function linkedAthletes(gymId: string, userId: string) {
	return db
		.select({ id: athlete.id, name: athlete.name })
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.where(and(eq(athleteLogin.userId, userId), eq(athlete.gymId, gymId)))
		.orderBy(asc(athlete.name));
}

/** The athlete if it's in this gym and linked to this login, else null. */
export async function linkedAthlete(gymId: string, userId: string, athleteId: string) {
	const [a] = await db
		.select({ id: athlete.id, name: athlete.name })
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.where(
			and(
				eq(athleteLogin.userId, userId),
				eq(athleteLogin.athleteId, athleteId),
				eq(athlete.gymId, gymId)
			)
		)
		.limit(1);
	return a ?? null;
}

/** Does this login have any athlete in this gym? (Staff: show "My family".) */
export async function hasFamily(gymId: string, userId: string) {
	const [r] = await db
		.select({ id: athlete.id })
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.where(and(eq(athleteLogin.userId, userId), eq(athlete.gymId, gymId)))
		.limit(1);
	return !!r;
}

/** Logins linked to one athlete of this gym, with names and emails (owners only). */
export function loginsForAthlete(gymId: string, athleteId: string) {
	return db
		.select({
			userId: user.id,
			name: user.name,
			email: user.email,
			relation: athleteLogin.relation,
			createdAt: athleteLogin.createdAt,
			confirmedAt: athleteLogin.confirmedAt
		})
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.innerJoin(user, eq(user.id, athleteLogin.userId))
		.where(and(eq(athleteLogin.athleteId, athleteId), eq(athlete.gymId, gymId)))
		.orderBy(asc(athleteLogin.createdAt));
}

/** Number of logins linked to each athlete of the gym. */
export async function loginCounts(gymId: string) {
	const rows = await db
		.select({ athleteId: athleteLogin.athleteId })
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.where(eq(athlete.gymId, gymId));
	const counts = new Map<string, number>();
	for (const r of rows) counts.set(r.athleteId, (counts.get(r.athleteId) ?? 0) + 1);
	return counts;
}

/** Every link in the gym, for the staff page: user id → their athletes. */
export function gymLinks(gymId: string) {
	return db
		.select({
			userId: athleteLogin.userId,
			athleteId: athlete.id,
			name: athlete.name,
			relation: athleteLogin.relation
		})
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.where(eq(athlete.gymId, gymId))
		.orderBy(asc(athlete.name));
}

/** Add a link inside the invite-accept transaction. False if this login is already linked. */
export async function addLink(
	tx: Tx,
	link: {
		athleteId: string;
		userId: string;
		relation: AthleteLoginRelation;
		invitedBy: string | null;
		ageConfirmedBy?: string | null;
		ageConfirmedAt?: Date | null;
	}
) {
	const rows = await tx
		.insert(athleteLogin)
		.values({ ...link, confirmedAt: new Date() })
		.onConflictDoNothing()
		.returning({ athleteId: athleteLogin.athleteId });
	return rows.length > 0;
}

/**
 * Remove one login's link to one athlete of this gym. If that login is a student (not staff) with
 * no athlete left here, their membership goes too. Staff keep their membership.
 */
export async function removeLink(gymId: string, athleteId: string, userId: string) {
	return db.transaction(async (tx) => {
		const [a] = await tx
			.select({ id: athlete.id })
			.from(athlete)
			.where(and(eq(athlete.id, athleteId), eq(athlete.gymId, gymId)));
		if (!a) return false;
		const removed = await tx
			.delete(athleteLogin)
			.where(and(eq(athleteLogin.athleteId, athleteId), eq(athleteLogin.userId, userId)))
			.returning({ athleteId: athleteLogin.athleteId });
		if (!removed.length) return false;
		await dropEmptyStudent(tx, gymId, userId);
		return true;
	});
}

/** Remove every link a login has to this gym's athletes (the member is being removed). */
export async function removeAllLinks(tx: Tx, gymId: string, userId: string) {
	const ids = tx.select({ id: athlete.id }).from(athlete).where(eq(athlete.gymId, gymId));
	await tx
		.delete(athleteLogin)
		.where(and(eq(athleteLogin.userId, userId), inArray(athleteLogin.athleteId, ids)));
}

async function dropEmptyStudent(tx: Tx, gymId: string, userId: string) {
	const [left] = await tx
		.select({ id: athlete.id })
		.from(athleteLogin)
		.innerJoin(athlete, eq(athlete.id, athleteLogin.athleteId))
		.where(and(eq(athleteLogin.userId, userId), eq(athlete.gymId, gymId)))
		.limit(1);
	if (!left)
		await tx
			.delete(member)
			.where(and(eq(member.gymId, gymId), eq(member.userId, userId), eq(member.role, 'student')));
}
