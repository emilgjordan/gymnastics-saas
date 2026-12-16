import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, isNull, TransactionRollbackError } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { gym, invite, member } from '$lib/server/db/schema';
import { addLink, linkedAthlete } from '$lib/server/family';
import { currentYear, findOpenInvite, selfInviteUsable } from '$lib/server/invites';
import { answerBirthDate, clearAgePass, hasAgePass } from '$lib/server/inviteAge';
import type { Actions, PageServerLoad } from './$types';

const GONE = 'This invite link is invalid, expired or has already been used.';

export const load: PageServerLoad = async ({ params, locals, cookies }) => {
	const inv = await findOpenInvite(params.token);
	if (!inv) error(404, GONE);

	const [g] = await db.select({ name: gym.name }).from(gym).where(eq(gym.id, inv.gymId));

	let existingRole: string | null = null;
	let alreadyLinked = false;
	if (locals.user) {
		const [m] = await db
			.select({ role: member.role })
			.from(member)
			.where(and(eq(member.gymId, inv.gymId), eq(member.userId, locals.user.id)));
		existingRole = m?.role ?? null;
		if (inv.athleteId)
			alreadyLinked = !!(await linkedAthlete(inv.gymId, locals.user.id, inv.athleteId));
	}

	return {
		gymName: g.name,
		gymId: inv.gymId,
		role: inv.role,
		relation: inv.relation,
		athleteName: inv.athleteName,
		refused: !!inv.refusedAt,
		usable: selfInviteUsable(inv, currentYear()),
		agePassed: inv.relation === 'self' && hasAgePass(cookies, inv.id),
		existingRole,
		alreadyLinked
	};
};

export const actions: Actions = {
	/** "When were you born?" on a self invite, before any sign-up. */
	age: async ({ params, request, cookies, url }) => {
		const inv = await findOpenInvite(params.token);
		if (!inv || inv.relation !== 'self' || inv.refusedAt || !selfInviteUsable(inv, currentYear()))
			return fail(400, { message: 'This invite is no longer valid.' });
		const input = (await request.formData()).get('birthDate')?.toString() ?? '';
		const answer = await answerBirthDate({
			inviteId: inv.id,
			input,
			cookies,
			secure: url.protocol === 'https:'
		});
		if (answer === 'invalid') return fail(400, { message: 'Please enter a real date.' });
	},

	accept: async ({ params, locals, request, cookies }) => {
		const inv = await findOpenInvite(params.token);
		if (!inv || inv.refusedAt) return fail(400, { message: 'This invite is no longer valid.' });
		const isSelf = inv.relation === 'self';
		if (isSelf && (!selfInviteUsable(inv, currentYear()) || !hasAgePass(cookies, inv.id)))
			return fail(400, { message: 'Please answer the question above first.' });
		if (!locals.user) redirect(303, `/signup?next=/invite/${params.token}`);
		const user = locals.user;
		const form = await request.formData();
		if (inv.relation === 'guardian' && form.get('confirmGuardian') !== 'on')
			return fail(400, {
				message: `Please confirm you're ${inv.athleteName ?? 'the athlete'}'s parent or legal guardian and 18 or older.`
			});

		const result = await db
			.transaction(async (tx) => {
				const [existing] = await tx
					.select()
					.from(member)
					.where(and(eq(member.gymId, inv.gymId), eq(member.userId, user.id)));

				if (inv.athleteId && inv.relation) {
					// Staff keep their role and get the link too (a coach's own child).
					const added = await addLink(tx, {
						athleteId: inv.athleteId,
						userId: user.id,
						relation: inv.relation,
						invitedBy: inv.createdBy,
						ageConfirmedBy: inv.ageConfirmedBy,
						ageConfirmedAt: inv.ageConfirmedAt
					});
					if (!added) return { error: `You can already see ${inv.athleteName}'s progress.` };
					if (!existing)
						await tx.insert(member).values({ gymId: inv.gymId, userId: user.id, role: 'student' });
				} else if (existing?.role === 'owner') {
					// already the highest role; nothing to do
				} else if (existing) {
					await tx.update(member).set({ role: inv.role }).where(eq(member.id, existing.id));
				} else {
					await tx.insert(member).values({ gymId: inv.gymId, userId: user.id, role: inv.role });
				}

				// Single use, even if two people accept at the same moment.
				const used = await tx
					.update(invite)
					.set({ usedAt: new Date(), usedBy: user.id })
					.where(and(eq(invite.id, inv.id), isNull(invite.usedAt), isNull(invite.refusedAt)))
					.returning({ id: invite.id });
				if (!used.length) tx.rollback();
				return { ok: true as const };
			})
			.catch((e) => {
				if (e instanceof TransactionRollbackError)
					return { error: 'This invite is no longer valid.' };
				throw e;
			});

		if ('error' in result) return fail(400, { message: result.error });
		if (isSelf) clearAgePass(cookies, inv.id);
		redirect(303, inv.athleteId ? `/g/${inv.gymId}/me` : `/g/${inv.gymId}`);
	}
};
