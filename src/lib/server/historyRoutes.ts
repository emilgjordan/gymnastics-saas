/**
 * Load/action/endpoint handlers for the history pages, shared by the staff routes
 * (`/g/[gymId]/athletes/[athleteId]/…`) and the athlete/parent routes (`/g/[gymId]/me/[athleteId]/…`).
 * Every handler checks access itself; nothing relies on hidden UI.
 */
import { error, fail, json, type RequestEvent } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from './db';
import { apparatus, athleteSkill, level, skill, program } from './db/schema';
import { levelLabelSql } from './levelLabel';
import { ownAthlete, staffAthlete } from './guards';
import { recordSkillUpdate } from './athletes';
import {
	cleanNote,
	deleteNote,
	editNote,
	getHistory,
	parseCursor,
	parseTypes,
	type Viewer
} from './history';
import { str } from './util';
import { isStatus } from '$lib/progress';

type Area = 'staff' | 'me';

/** Resolve who is looking and at which athlete; throws 403/404/redirect otherwise. */
export async function viewerFor(event: RequestEvent, area: Area, staffPath = '') {
	const athleteId = event.params.athleteId!;
	const v =
		area === 'staff'
			? await staffAthlete(event, athleteId)
			: await ownAthlete(event, athleteId, staffPath);
	const viewer: Viewer = { userId: v.userId, role: v.role };
	return { gymId: v.gymId, athlete: { id: v.a.id, name: v.a.name }, viewer };
}

/** A skill of this gym with its level and event names; 404 if not in the gym. */
export async function skillInGym(gymId: string, skillId: string) {
	const [s] = await db
		.select({
			id: skill.id,
			name: skill.name,
			description: skill.description,
			levelName: levelLabelSql,
			apparatusName: apparatus.name
		})
		.from(skill)
		.innerJoin(level, eq(level.id, skill.levelId))
		.innerJoin(program, eq(program.id, level.programId))
		.innerJoin(apparatus, eq(apparatus.id, skill.apparatusId))
		.where(and(eq(skill.id, skillId), eq(skill.gymId, gymId)))
		.limit(1);
	if (!s) error(404, 'Skill not found');
	return s;
}

export async function currentStatus(athleteId: string, skillId: string) {
	const [r] = await db
		.select({ status: athleteSkill.status })
		.from(athleteSkill)
		.where(and(eq(athleteSkill.athleteId, athleteId), eq(athleteSkill.skillId, skillId)))
		.limit(1);
	return r?.status ?? 'not_started';
}

/** GET handler for "load more": `?before=&skill=&event=&type=&limit=`. */
export async function entriesEndpoint(event: RequestEvent, area: Area) {
	const { gymId, athlete, viewer } = await viewerFor(event, area, '/history');
	const q = event.url.searchParams;
	const page = await getHistory(
		{
			gymId,
			athleteId: athlete.id,
			skillId: q.get('skill') || undefined,
			apparatusId: q.get('event') || undefined,
			types: parseTypes(q.get('type')),
			before: parseCursor(q.get('before')),
			limit: Number(q.get('limit')) || undefined
		},
		viewer
	);
	return json(page, { headers: { 'cache-control': 'private, no-store' } });
}

/** Staff-only form actions for notes. Not exported from any athlete/parent route. */
export const staffHistoryActions = {
	/** Status change and/or note for one skill, written together. */
	addEntry: async (event: RequestEvent) => {
		const { gymId, userId, a } = await staffAthlete(event, event.params.athleteId!);
		const form = await event.request.formData();
		const rawStatus = form.get('status');
		const status = isStatus(rawStatus) ? rawStatus : undefined;
		if (rawStatus && !status) return fail(400, { message: 'Invalid status' });
		const rawNote = str(form, 'note');
		let note: string | undefined;
		if (rawNote) {
			const c = cleanNote(rawNote);
			if (!c.ok) return fail(c.status, { message: c.message });
			note = c.body;
		}
		if (!status && !note) return fail(400, { message: 'Nothing to save' });
		const ok = await recordSkillUpdate({
			gymId,
			athleteId: a.id,
			skillId: event.params.skillId ?? str(form, 'skillId'),
			byUserId: userId,
			status,
			note
		});
		if (!ok) return fail(404, { message: 'Unknown skill' });
		return { saved: true };
	},
	editNote: async (event: RequestEvent) => {
		const { gymId, userId, a } = await staffAthlete(event, event.params.athleteId!);
		const form = await event.request.formData();
		const r = await editNote({
			gymId,
			athleteId: a.id,
			id: str(form, 'id'),
			body: str(form, 'body'),
			userId
		});
		if (!r.ok) return fail(r.status, { message: r.message });
		return { saved: true };
	},
	deleteNote: async (event: RequestEvent) => {
		const { gymId, userId, role, a } = await staffAthlete(event, event.params.athleteId!);
		const form = await event.request.formData();
		const r = await deleteNote({
			gymId,
			athleteId: a.id,
			id: str(form, 'id'),
			viewer: { userId, role }
		});
		if (!r.ok) return fail(r.status, { message: r.message });
		return { deleted: true };
	}
};
