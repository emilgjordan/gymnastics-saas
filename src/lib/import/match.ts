/**
 * Deciding what an import does with each row: create a new athlete, recognise one already in
 * Chalkboard, or report a problem. Pure, so the server can re-run it inside the import transaction.
 *
 * Matching is on name + birth year (see `nameKey` for what counts as the same name):
 * - same name and same birth year → already in Chalkboard
 * - same name, and Chalkboard or the file has no birth year → already in Chalkboard
 * - same name, different birth year → new (with a note, so the owner can untick it)
 * - same name matches two or more athletes → problem: we can't tell which one
 * Rows for the same child within the file (same student id, or same name + birth year) are merged.
 */
import { nameKey, type ReadRow } from './columns';

export type Existing = { id: string; name: string; birthYear: number | null };

export type ImportStatus = 'new' | 'exists' | 'problem';

export type ImportRow = {
	/** File line numbers this entry came from (several when rows were merged). First = its id. */
	lines: number[];
	name: string;
	birthYear: number | null;
	status: ImportStatus;
	/** Why a problem row is skipped. */
	reason?: string;
	/** Extra context for new rows (e.g. a namesake already in Chalkboard). */
	note?: string;
	/** The athlete an `exists` row matched. */
	athleteId?: string;
	/** That athlete's name as Chalkboard has it (may be spelled differently). */
	athleteName?: string;
	/** Set by the preview when a class or team is chosen: the matched athlete is already in it. */
	inGroup?: boolean;
};

const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;

/** Merge rows for the same child: same student id, or same name + birth year. */
function mergeRows(rows: ReadRow[]) {
	const groups: ReadRow[][] = [];
	const byKey = new Map<string, number>();
	for (const r of rows) {
		const keys = [`n:${nameKey(r.name)}|${r.birthYear ?? ''}`];
		if (r.studentId) keys.push(`id:${r.studentId.toLowerCase()}`);
		const found = keys.map((k) => byKey.get(k)).find((g) => g !== undefined);
		const g = found ?? groups.push([]) - 1;
		groups[g].push(r);
		for (const k of keys) if (!byKey.has(k)) byKey.set(k, g);
	}
	return groups.map((g) => ({
		lines: g.map((r) => r.line),
		name: g[0].name,
		birthYear: g.find((r) => r.birthYear !== null)?.birthYear ?? null
	}));
}

export function matchRows(rows: ReadRow[], existing: Existing[]): ImportRow[] {
	const byName = new Map<string, Existing[]>();
	for (const a of existing) {
		const k = nameKey(a.name);
		byName.set(k, [...(byName.get(k) ?? []), a]);
	}

	const out: ImportRow[] = [];
	for (const r of rows.filter((r) => r.problem)) {
		out.push({
			lines: [r.line],
			name: r.name,
			birthYear: r.birthYear,
			status: 'problem',
			reason: r.problem!
		});
	}

	for (const e of mergeRows(rows.filter((r) => !r.problem))) {
		const same = byName.get(nameKey(e.name)) ?? [];
		const sameYear = e.birthYear === null ? same : same.filter((a) => a.birthYear === e.birthYear);
		const noYear = same.filter((a) => a.birthYear === null);
		const candidates = sameYear.length ? sameYear : noYear;
		const row: ImportRow = { ...e, status: 'new' };
		if (candidates.length === 1) {
			row.status = 'exists';
			row.athleteId = candidates[0].id;
			row.athleteName = candidates[0].name;
		} else if (candidates.length > 1) {
			row.status = 'problem';
			row.reason = `Matches ${plural(candidates.length, 'athlete')} already in Chalkboard with this name; add or update this one by hand`;
		} else if (same.length) {
			const years = same.map((a) => a.birthYear).join(', ');
			row.note = `${same.length === 1 ? 'An athlete' : `${same.length} athletes`} with this name, born ${years}, ${same.length === 1 ? 'is' : 'are'} already in Chalkboard`;
		}
		out.push(row);
	}
	return out.sort((a, b) => a.lines[0] - b.lines[0]);
}

export function countByStatus(rows: ImportRow[]) {
	const c: Record<ImportStatus, number> = { new: 0, exists: 0, problem: 0 };
	for (const r of rows) c[r.status]++;
	return c;
}
