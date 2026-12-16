import { fail } from '@sveltejs/kit';
import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { invite, member, user } from '$lib/server/db/schema';
import { createStaffInvite } from '$lib/server/invites';
import { gymLinks, removeAllLinks } from '$lib/server/family';
import { owner } from '$lib/server/guards';
import { str } from '$lib/server/util';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => ({
	people: loadPeople(params.gymId, url.origin)
});

async function loadPeople(gymId: string, origin: string) {
	const [members, invites, linked] = await Promise.all([
		db
			.select({
				id: member.id,
				role: member.role,
				userId: user.id,
				name: user.name,
				email: user.email,
				since: member.createdAt
			})
			.from(member)
			.innerJoin(user, eq(user.id, member.userId))
			.where(eq(member.gymId, gymId))
			.orderBy(asc(user.name)),
		db
			.select({
				id: invite.id,
				token: invite.token,
				role: invite.role,
				expiresAt: invite.expiresAt
			})
			.from(invite)
			.where(
				and(
					eq(invite.gymId, gymId),
					isNull(invite.usedAt),
					isNull(invite.athleteId),
					gt(invite.expiresAt, new Date())
				)
			)
			.orderBy(desc(invite.createdAt)),
		gymLinks(gymId)
	]);
	const athletesOf = (userId: string) =>
		linked
			.filter((l) => l.userId === userId)
			.map((l) => ({ id: l.athleteId, name: l.name, relation: l.relation }));
	return {
		// Staff who are also a parent here show their children too.
		staff: members
			.filter((m) => m.role !== 'student')
			.map((m) => ({ ...m, athletes: athletesOf(m.userId) })),
		students: members
			.filter((m) => m.role === 'student')
			.map((m) => ({ ...m, athletes: athletesOf(m.userId) })),
		invites: invites.map((i) => ({ ...i, url: `${origin}/invite/${i.token}` }))
	};
}

async function ownerCount(gymId: string) {
	return (
		await db
			.select({ id: member.id })
			.from(member)
			.where(and(eq(member.gymId, gymId), eq(member.role, 'owner')))
	).length;
}

export const actions: Actions = {
	invite: async (event) => {
		const { gymId, userId } = owner(event);
		const role = str(await event.request.formData(), 'role') === 'owner' ? 'owner' : 'coach';
		await createStaffInvite({ gymId, role, createdBy: userId });
		return { invited: true };
	},
	revoke: async (event) => {
		const { gymId } = owner(event);
		const id = str(await event.request.formData(), 'id');
		await db.delete(invite).where(and(eq(invite.id, id), eq(invite.gymId, gymId)));
	},
	setRole: async (event) => {
		const { gymId } = owner(event);
		const form = await event.request.formData();
		const id = str(form, 'id');
		const role = str(form, 'role');
		if (role !== 'owner' && role !== 'coach') return fail(400, { message: 'Invalid role' });
		const [m] = await db
			.select()
			.from(member)
			.where(and(eq(member.id, id), eq(member.gymId, gymId)));
		if (!m || m.role === 'student') return fail(404, { message: 'Member not found' });
		if (m.role === 'owner' && role === 'coach' && (await ownerCount(gymId)) <= 1)
			return fail(400, { message: 'A gym needs at least one owner.' });
		await db.update(member).set({ role }).where(eq(member.id, id));
	},
	remove: async (event) => {
		const { gymId } = owner(event);
		const id = str(await event.request.formData(), 'id');
		const [m] = await db
			.select()
			.from(member)
			.where(and(eq(member.id, id), eq(member.gymId, gymId)));
		if (!m) return fail(404, { message: 'Member not found' });
		if (m.role === 'owner' && (await ownerCount(gymId)) <= 1)
			return fail(400, { message: 'A gym needs at least one owner.' });
		// Their links to this gym's athletes go too (students and staff who were also a parent).
		await db.transaction(async (tx) => {
			await removeAllLinks(tx, gymId, m.userId);
			await tx.delete(member).where(eq(member.id, id));
		});
	}
};
