/**
 * Skill history: the dated entries (status changes and coach notes) stored in `skill_log`.
 *
 * Access rules live here so every route uses the same ones:
 * - reading is scoped by gym + athlete; callers check that the viewer may see that athlete
 *   (`staffAthlete` / `ownAthlete` in guards.ts)
 * - only staff can add notes
 * - a note's author can edit or delete it; an owner can delete any note in the gym
 * - status changes are never edited or deleted
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './db';
import { apparatus, level, skill, skillLog, user, type Role, program } from './db/schema';
import { levelLabelSql } from './levelLabel';
import type { HistoryCursor, HistoryEntry, HistoryPage, HistoryType } from '$lib/history';

export const NOTE_MAX = 2000;
export const PAGE_SIZE = 30;

export type Viewer = { userId: string; role: Role };

/**
 * Cursor = the last entry's exact `created_at` (as Postgres text, microseconds kept) + seq.
 * A JS Date would round to milliseconds and could skip or repeat rows.
 */
export function parseCursor(raw: string | null): HistoryCursor | null {
	const m = raw?.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d{1,6})?)_(\d{1,18})$/);
	return m ? { at: m[1], seq: Number(m[2]) } : null;
}

export function parseTypes(raw: string | null): HistoryType[] | undefined {
	return raw === 'status' ? ['status_change'] : raw === 'note' ? ['note'] : undefined;
}

/** Newest-first history for one athlete, optionally one skill / event / entry type. */
export async function getHistory(
	opts: {
		gymId: string;
		athleteId: string;
		skillId?: string;
		apparatusId?: string;
		types?: HistoryType[];
		before?: HistoryCursor | null;
		limit?: number;
	},
	viewer: Viewer
): Promise<HistoryPage> {
	const limit = Math.min(opts.limit ?? PAGE_SIZE, 100);
	const before = opts.before;
	const rows = await db
		.select({
			id: skillLog.id,
			seq: skillLog.seq,
			type: skillLog.type,
			from: skillLog.fromStatus,
			to: skillLog.toStatus,
			body: skillLog.body,
			editedAt: skillLog.editedAt,
			at: skillLog.createdAt,
			cursorAt: sql<string>`${skillLog.createdAt}::text`,
			byUserId: skillLog.byUserId,
			byName: user.name,
			skillId: skill.id,
			skillName: skill.name,
			levelName: levelLabelSql,
			apparatusId: apparatus.id,
			apparatusName: apparatus.name
		})
		.from(skillLog)
		.innerJoin(skill, eq(skill.id, skillLog.skillId))
		.innerJoin(level, eq(level.id, skill.levelId))
		.innerJoin(program, eq(program.id, level.programId))
		.innerJoin(apparatus, eq(apparatus.id, skill.apparatusId))
		.leftJoin(user, eq(user.id, skillLog.byUserId))
		.where(
			and(
				eq(skillLog.gymId, opts.gymId),
				eq(skillLog.athleteId, opts.athleteId),
				opts.skillId ? eq(skillLog.skillId, opts.skillId) : undefined,
				opts.apparatusId ? eq(skill.apparatusId, opts.apparatusId) : undefined,
				opts.types?.length ? inArray(skillLog.type, opts.types) : undefined,
				before
					? sql`(${skillLog.createdAt}, ${skillLog.seq}) < (${before.at}::timestamp, ${before.seq})`
					: undefined
			)
		)
		.orderBy(desc(skillLog.createdAt), desc(skillLog.seq))
		.limit(limit + 1);

	const more = rows.length > limit;
	const page = more ? rows.slice(0, limit) : rows;
	const last = page[page.length - 1];
	const staff = viewer.role !== 'student';

	const entries: HistoryEntry[] = page.map((r) => {
		const base = {
			id: r.id,
			at: r.at,
			by: r.byUserId ? { name: r.byName ?? 'Unknown' } : null,
			skill: {
				id: r.skillId,
				name: r.skillName,
				levelName: r.levelName,
				apparatusId: r.apparatusId,
				apparatusName: r.apparatusName
			}
		};
		if (r.type === 'note') {
			const mine = staff && r.byUserId === viewer.userId;
			return {
				...base,
				kind: 'note',
				body: r.body ?? '',
				editedAt: r.editedAt,
				canEdit: mine,
				canDelete: mine || viewer.role === 'owner'
			};
		}
		return { ...base, kind: 'status', from: r.from!, to: r.to! };
	});

	return {
		entries,
		nextCursor: more && last ? `${last.cursorAt}_${last.seq}` : null
	};
}

/** Latest note per (athlete, skill), for the skill cards. */
export async function latestNotes(athleteIds: string[]) {
	const out = new Map<string, Record<string, { body: string; at: Date }>>();
	if (!athleteIds.length) return out;
	const rows = await db
		.selectDistinctOn([skillLog.athleteId, skillLog.skillId], {
			athleteId: skillLog.athleteId,
			skillId: skillLog.skillId,
			body: skillLog.body,
			at: skillLog.createdAt
		})
		.from(skillLog)
		.where(and(inArray(skillLog.athleteId, athleteIds), eq(skillLog.type, 'note')))
		.orderBy(
			asc(skillLog.athleteId),
			asc(skillLog.skillId),
			desc(skillLog.createdAt),
			desc(skillLog.seq)
		);
	for (const r of rows) {
		let m = out.get(r.athleteId);
		if (!m) out.set(r.athleteId, (m = {}));
		m[r.skillId] = { body: r.body ?? '', at: r.at };
	}
	return out;
}

export type NoteResult = { ok: true } | { ok: false; status: 400 | 403 | 404; message: string };

export function cleanNote(raw: string): NoteResult & { body?: string } {
	const body = raw.trim();
	if (!body) return { ok: false, status: 400, message: 'Write a note first' };
	if (body.length > NOTE_MAX)
		return { ok: false, status: 400, message: `Notes can be at most ${NOTE_MAX} characters` };
	return { ok: true, body };
}

/** Edit a note. Only its author may, and only notes (never status changes). */
export async function editNote(opts: {
	gymId: string;
	athleteId: string;
	id: string;
	body: string;
	userId: string;
}): Promise<NoteResult> {
	const c = cleanNote(opts.body);
	if (!c.ok) return c;
	const updated = await db
		.update(skillLog)
		.set({ body: c.body, editedAt: new Date() })
		.where(
			and(
				eq(skillLog.id, opts.id),
				eq(skillLog.gymId, opts.gymId),
				eq(skillLog.athleteId, opts.athleteId),
				eq(skillLog.type, 'note'),
				eq(skillLog.byUserId, opts.userId)
			)
		)
		.returning({ id: skillLog.id });
	return updated.length ? { ok: true } : notAllowed(opts, 'edit');
}

/** Permanently delete a note. Its author may; an owner may delete any note in the gym. */
export async function deleteNote(opts: {
	gymId: string;
	athleteId: string;
	id: string;
	viewer: Viewer;
}): Promise<NoteResult> {
	if (opts.viewer.role === 'student')
		return { ok: false, status: 403, message: 'You can’t delete notes' };
	const deleted = await db
		.delete(skillLog)
		.where(
			and(
				eq(skillLog.id, opts.id),
				eq(skillLog.gymId, opts.gymId),
				eq(skillLog.athleteId, opts.athleteId),
				eq(skillLog.type, 'note'),
				opts.viewer.role === 'owner' ? undefined : eq(skillLog.byUserId, opts.viewer.userId)
			)
		)
		.returning({ id: skillLog.id });
	return deleted.length ? { ok: true } : notAllowed(opts, 'delete');
}

/** Explain why an edit/delete touched nothing: missing entry vs. not permitted. */
async function notAllowed(
	opts: { gymId: string; athleteId: string; id: string },
	what: 'edit' | 'delete'
): Promise<NoteResult> {
	const [row] = await db
		.select({ type: skillLog.type })
		.from(skillLog)
		.where(
			and(
				eq(skillLog.id, opts.id),
				eq(skillLog.gymId, opts.gymId),
				eq(skillLog.athleteId, opts.athleteId)
			)
		)
		.limit(1);
	if (!row) return { ok: false, status: 404, message: 'That entry no longer exists' };
	if (row.type !== 'note')
		return { ok: false, status: 403, message: 'Status changes can’t be changed' };
	return {
		ok: false,
		status: 403,
		message:
			what === 'edit'
				? 'Only the author can edit this note'
				: 'Only the author or a gym owner can delete this note'
	};
}
