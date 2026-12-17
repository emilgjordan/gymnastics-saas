/** Client-safe helpers for groups (teams and classes), shared by server and pages. */
export type GroupKind = 'team' | 'class';

export const kindPath: Record<GroupKind, string> = { team: 'teams', class: 'classes' };
export const kindLabel: Record<GroupKind, string> = { team: 'Team', class: 'Class' };

/** Link to a group's page, e.g. `/g/<gym>/classes/<id>`. */
export const groupHref = (gymBase: string, g: { id: string; kind: GroupKind }) =>
	`${gymBase}/${kindPath[g.kind]}/${g.id}`;

/** Placeholder for the "paste names" textareas. */
export const namesPlaceholder = 'One athlete per line, e.g.\nEmma Johnson\nLiam Chen';

const athletes = (n: number) => `${n} athlete${n === 1 ? '' : 's'}`;

/**
 * Toast after restoring an archived group, e.g. "Class restored with 12 athletes". Athletes left out
 * because they're now in another class are named (the first three, then a count).
 */
export function restoredMessage(kind: GroupKind, restored: number, skipped: string[] = []) {
	const head = `${kindLabel[kind]} restored with ${athletes(restored)}`;
	if (!skipped.length) return head;
	const names =
		skipped.length <= 3
			? skipped.join(', ')
			: `${skipped.slice(0, 3).join(', ')} and ${skipped.length - 3} more`;
	return `${head}. Not re-added, already in another class: ${names}`;
}

/**
 * Closed memberships for a "past members" or "past classes" list: one per key (athlete or group),
 * its latest stint, and none for a key that also has a current membership (a kid who left and came
 * back is a current member, not a past one). Keeps the order of `rows`.
 */
export function pastOnly<T extends { leftOn: string | null }>(rows: T[], key: (r: T) => string) {
	const current = new Set(rows.filter((r) => !r.leftOn).map(key));
	const latest = new Map<string, T>();
	for (const r of rows) {
		const k = key(r);
		if (!r.leftOn || current.has(k)) continue;
		const prev = latest.get(k);
		if (!prev || r.leftOn > (prev.leftOn ?? '')) latest.set(k, r);
	}
	const keep = new Set(latest.values());
	return rows.filter((r) => keep.has(r));
}
