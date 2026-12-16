import { and, desc, eq, gt, isNotNull, isNull, or } from 'drizzle-orm';
import { db } from './db';
import { athlete, invite, type AthleteLoginRelation } from './db/schema';
import { earliestToday, selfInviteRule } from '$lib/age';

const DAY = 24 * 60 * 60 * 1000;

function token() {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	return Buffer.from(bytes).toString('base64url');
}

/** The year used for birth-year rules: today's year in UTC-12 (never ahead of anyone's year). */
export function currentYear(now = new Date()) {
	return earliestToday(now).y;
}

/** Invite a coach or owner to the gym (owners, from the staff page). */
export async function createStaffInvite(opts: {
	gymId: string;
	role: 'owner' | 'coach';
	createdBy: string;
}) {
	const [row] = await db
		.insert(invite)
		.values({
			gymId: opts.gymId,
			role: opts.role,
			createdBy: opts.createdBy,
			token: token(),
			expiresAt: new Date(Date.now() + 7 * DAY)
		})
		.returning();
	return row;
}

export type AthleteInviteResult = { ok: true } | { ok: false; message: string };

/**
 * Invite a parent/guardian, or the athlete themselves, to follow one athlete. An athlete can have
 * several open invites (two parents). A self invite follows the birth-year rule: refused for an
 * athlete certainly under 13, and needs `staffConfirmed13` when the year is Y-13 or unknown.
 * After someone said "under 13" on a self link for this athlete, no new self link can be made
 * (so the date can't be retried on a fresh link) until an owner clears that refusal.
 */
export async function createAthleteInvite(opts: {
	gymId: string;
	athleteId: string;
	birthYear: number | null;
	relation: AthleteLoginRelation;
	createdBy: string;
	staffConfirmed13: boolean;
	year: number;
}): Promise<AthleteInviteResult> {
	let ageConfirmed = false;
	if (opts.relation === 'self') {
		if (await hasRefusal(opts.athleteId))
			return {
				ok: false,
				message:
					'Someone who opened an earlier athlete link said they were under 13. Send a parent invite instead.'
			};
		const rule = selfInviteRule(opts.birthYear, opts.year);
		if (rule === 'parent_only')
			return { ok: false, message: 'This athlete is under 13, so only a parent can have a login.' };
		if (rule === 'needs_staff_confirmation') {
			if (!opts.staffConfirmed13)
				return { ok: false, message: 'Confirm the athlete is 13 or older first.' };
			ageConfirmed = true;
		}
	}
	await db.insert(invite).values({
		gymId: opts.gymId,
		role: 'student',
		athleteId: opts.athleteId,
		relation: opts.relation,
		createdBy: opts.createdBy,
		ageConfirmedBy: ageConfirmed ? opts.createdBy : null,
		ageConfirmedAt: ageConfirmed ? new Date() : null,
		token: token(),
		expiresAt: new Date(Date.now() + 14 * DAY)
	});
	return { ok: true };
}

/**
 * An unused, unexpired invite by token, refused ones included (the page explains a refusal).
 * For athlete invites, includes the athlete's name and birth year.
 */
export async function findOpenInvite(tok: string) {
	const [row] = await db
		.select({
			invite,
			athleteName: athlete.name,
			birthYear: athlete.birthYear
		})
		.from(invite)
		.leftJoin(athlete, eq(athlete.id, invite.athleteId))
		.where(and(eq(invite.token, tok), isNull(invite.usedAt), gt(invite.expiresAt, new Date())))
		.limit(1);
	return row ? { ...row.invite, athleteName: row.athleteName, birthYear: row.birthYear } : null;
}

export type OpenInvite = NonNullable<Awaited<ReturnType<typeof findOpenInvite>>>;

/**
 * Can this self invite still be used, given the athlete's birth year today? It can't if the year
 * now says under 13, or says borderline and no staff member confirmed 13+ when creating it.
 */
export function selfInviteUsable(inv: OpenInvite, year: number) {
	if (inv.relation !== 'self') return true;
	const rule = selfInviteRule(inv.birthYear, year);
	return rule === 'allowed' || (rule === 'needs_staff_confirmation' && !!inv.ageConfirmedAt);
}

/**
 * Mark a self invite refused: whoever opened it said they're under 13. The only write on that
 * path; nothing about the person is stored. Returns false if it was already used or refused.
 */
export async function refuseInvite(id: string) {
	const rows = await db
		.update(invite)
		.set({ refusedAt: new Date() })
		.where(
			and(
				eq(invite.id, id),
				eq(invite.relation, 'self'),
				isNull(invite.refusedAt),
				isNull(invite.usedAt)
			)
		)
		.returning({ id: invite.id });
	return rows.length > 0;
}

async function hasRefusal(athleteId: string) {
	const [r] = await db
		.select({ id: invite.id })
		.from(invite)
		.where(and(eq(invite.athleteId, athleteId), isNotNull(invite.refusedAt)))
		.limit(1);
	return !!r;
}

/** Open invites for one athlete, plus refused ones (kept until an owner clears them), newest first. */
export function athleteInvites(gymId: string, athleteId: string) {
	return db
		.select({
			id: invite.id,
			token: invite.token,
			relation: invite.relation,
			expiresAt: invite.expiresAt,
			refusedAt: invite.refusedAt
		})
		.from(invite)
		.where(
			and(
				eq(invite.gymId, gymId),
				eq(invite.athleteId, athleteId),
				or(
					isNotNull(invite.refusedAt),
					and(isNull(invite.usedAt), gt(invite.expiresAt, new Date()))
				)
			)
		)
		.orderBy(desc(invite.createdAt));
}

/**
 * Delete one of an athlete's invites. A refused invite can only be cleared by an owner
 * (`clearRefusal`), which allows new self links for the athlete again.
 */
export async function revokeAthleteInvite(
	gymId: string,
	athleteId: string,
	id: string,
	clearRefusal: boolean
) {
	const rows = await db
		.delete(invite)
		.where(
			and(
				eq(invite.id, id),
				eq(invite.gymId, gymId),
				eq(invite.athleteId, athleteId),
				clearRefusal ? undefined : isNull(invite.refusedAt)
			)
		)
		.returning({ id: invite.id });
	return rows.length > 0;
}
