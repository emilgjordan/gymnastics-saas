/**
 * Roster import, server side. The browser parses the file and sends only the mapped cells of each
 * row (name, birth date, student id); everything here re-validates them with the same rules
 * (`readRow`, `matchRows`) instead of trusting the client.
 *
 * Callers must have checked that the user is an owner of `gymId` (`owner()` in guards.ts).
 * Nothing is stored between preview and import: the import re-reads, re-matches and compares a
 * signature of the result with the one the owner previewed.
 */
import { createHash } from 'node:crypto';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from './db';
import { athlete, group, groupMember, level } from './db/schema';
import { addGroupMembers, createAthletes, getCurriculum, type DbOrTx } from './athletes';
import { FIELDS, readRow, type RawRow } from '$lib/import/columns';
import { countByStatus, matchRows, type ImportRow } from '$lib/import/match';
import { MAX_CELL, MAX_ROWS } from '$lib/import/limits';
import { kindPath } from '$lib/groups';

export type ImportRequest = {
	rows: RawRow[];
	levelId: string;
	groupId: string;
	/** First line numbers of new rows the owner unticked. */
	skip: number[];
	signature: string;
};

const MALFORMED = 'The import data was malformed. Reload the page and try again.';

function json(form: FormData, key: string): unknown {
	try {
		return JSON.parse(form.get(key)?.toString() ?? '');
	} catch {
		return undefined;
	}
}

const isLine = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1;

/** Read and validate the posted form. Returns an error message for anything malformed. */
export function parseImportForm(form: FormData): ImportRequest | string {
	const rows = json(form, 'rows');
	if (!Array.isArray(rows) || !rows.length) return MALFORMED;
	if (rows.length > MAX_ROWS)
		return `Import at most ${MAX_ROWS.toLocaleString('en-US')} rows at a time.`;
	const out: RawRow[] = [];
	const lines = new Set<number>();
	for (const r of rows) {
		if (!r || typeof r !== 'object' || !isLine(r.line) || lines.has(r.line)) return MALFORMED;
		lines.add(r.line);
		const clean = { line: r.line } as RawRow;
		for (const f of FIELDS) {
			const v = r[f] ?? '';
			if (typeof v !== 'string' || v.length > MAX_CELL) return MALFORMED;
			clean[f] = v;
		}
		out.push(clean);
	}
	const skip = form.has('skip') ? json(form, 'skip') : [];
	if (!Array.isArray(skip) || skip.length > MAX_ROWS || !skip.every(isLine)) return MALFORMED;
	const id = (key: string) => (form.get(key)?.toString() ?? '').trim().slice(0, 100);
	return {
		rows: out,
		levelId: id('levelId'),
		groupId: id('groupId'),
		skip,
		signature: id('signature')
	};
}

/** Level and class/team to put imported athletes in, checked against the gym. */
async function targets(tx: DbOrTx, gymId: string, levelId: string, groupId: string) {
	const [lvl] = levelId
		? await tx
				.select({ id: level.id, programId: level.programId, name: level.name })
				.from(level)
				.where(and(eq(level.id, levelId), eq(level.gymId, gymId)))
		: [];
	const [grp] = groupId
		? await tx
				.select({ id: group.id, name: group.name, kind: group.kind })
				.from(group)
				.where(and(eq(group.id, groupId), eq(group.gymId, gymId), isNull(group.archivedAt)))
		: [];
	if (levelId && !lvl) return 'That level no longer exists. Pick another one.';
	if (groupId && !grp)
		return 'That class or team no longer exists or is archived. Pick another one.';
	return { level: lvl ?? null, group: grp ?? null };
}

const existingAthletes = (tx: DbOrTx, gymId: string) =>
	tx
		.select({ id: athlete.id, name: athlete.name, birthYear: athlete.birthYear })
		.from(athlete)
		.where(eq(athlete.gymId, gymId))
		.orderBy(asc(athlete.createdAt));

/** Fingerprint of what an import will do; changes if the gym's athletes or the targets change. */
function sign(rows: ImportRow[], levelId: string, groupId: string) {
	const plan = rows.map((r) => [
		r.lines.join('+'),
		r.status,
		r.athleteId ?? '',
		r.name,
		r.birthYear
	]);
	return createHash('sha256')
		.update(JSON.stringify([levelId, groupId, plan]))
		.digest('base64url');
}

function analyse(req: ImportRequest, existing: Awaited<ReturnType<typeof existingAthletes>>) {
	const year = new Date().getFullYear();
	return matchRows(
		req.rows.map((r) => readRow(r, year)),
		existing
	);
}

/** What the import would do, without writing anything. */
export async function previewImport(gymId: string, req: ImportRequest) {
	const t = await targets(db, gymId, req.levelId, req.groupId);
	if (typeof t === 'string') return { error: t };
	const rows = analyse(req, await existingAthletes(db, gymId));
	const signature = sign(rows, req.levelId, req.groupId);
	const matched = rows.filter((r) => r.status === 'exists').map((r) => r.athleteId!);
	if (t.group && matched.length) {
		const current = new Set(
			(
				await db
					.select({ id: groupMember.athleteId })
					.from(groupMember)
					.where(
						and(
							eq(groupMember.groupId, t.group.id),
							isNull(groupMember.leftOn),
							inArray(groupMember.athleteId, matched)
						)
					)
			).map((r) => r.id)
		);
		for (const r of rows) if (r.status === 'exists') r.inGroup = current.has(r.athleteId!);
	}
	return { rows, counts: countByStatus(rows), signature };
}

export class StaleImportError extends Error {}

/**
 * Run the import in one transaction: create the new athletes (at the level, in the group) and add
 * the ones already in Chalkboard to the group. Never changes an existing athlete's level or name.
 * A per-gym advisory lock serialises imports so two at once can't both create the same child.
 * Throws StaleImportError (and writes nothing) if the result differs from the previewed one.
 */
export async function runImport(gymId: string, req: ImportRequest) {
	const skip = new Set(req.skip);
	return db.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'roster-import:' + gymId}))`);
		// Checked inside the transaction so the class can't be archived between check and insert.
		const t = await targets(tx, gymId, req.levelId, req.groupId);
		if (typeof t === 'string') return { error: t };
		const rows = analyse(req, await existingAthletes(tx, gymId));
		if (sign(rows, req.levelId, req.groupId) !== req.signature) throw new StaleImportError();
		const toCreate = rows.filter((r) => r.status === 'new' && !skip.has(r.lines[0]));
		const matched = [
			...new Set(rows.filter((r) => r.status === 'exists').map((r) => r.athleteId!))
		];
		await createAthletes(tx, gymId, toCreate, { level: t.level, groupId: t.group?.id });
		const addedExisting = t.group ? await addGroupMembers(tx, t.group.id, matched) : 0;
		return {
			created: toCreate.length,
			existing: rows.filter((r) => r.status === 'exists').length,
			addedExisting,
			unticked: rows.filter((r) => r.status === 'new' && skip.has(r.lines[0])).length,
			problems: rows
				.filter((r) => r.status === 'problem')
				.map((r) => ({ line: r.lines[0], name: r.name, reason: r.reason! })),
			group: t.group
				? { name: t.group.name, path: `${kindPath[t.group.kind]}/${t.group.id}` }
				: null
		};
	});
}

/** Levels (labelled as elsewhere) and active classes/teams to offer on the import page. */
export async function importOptions(gymId: string) {
	const [curriculum, groups] = await Promise.all([
		getCurriculum(gymId),
		db
			.select({ id: group.id, name: group.name, kind: group.kind, levelId: group.levelId })
			.from(group)
			.where(and(eq(group.gymId, gymId), isNull(group.archivedAt)))
			.orderBy(asc(group.name))
	]);
	return {
		programs: curriculum.programs,
		levels: curriculum.levels.map((l) => ({
			id: l.id,
			name: l.name,
			programId: l.programId,
			label: l.label
		})),
		groups
	};
}
