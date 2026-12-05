/** History timeline types shared by server and client. */
import type { SkillStatus } from './progress';

export type HistoryType = 'status_change' | 'note';

export type HistoryCursor = { at: string; seq: number };

type Base = {
	id: string;
	at: Date | string;
	/** null when the author's account no longer exists, or for migrated notes with no author */
	by: { name: string } | null;
	skill: {
		id: string;
		name: string;
		levelName: string;
		apparatusId: string;
		apparatusName: string;
	};
};

export type StatusEntry = Base & { kind: 'status'; from: SkillStatus; to: SkillStatus };
export type NoteEntry = Base & {
	kind: 'note';
	body: string;
	editedAt: Date | string | null;
	canEdit: boolean;
	canDelete: boolean;
};
/** Add `VideoEntry` here in phase 2; components switch on `kind`. */
export type HistoryEntry = StatusEntry | NoteEntry;

export type HistoryPage = { entries: HistoryEntry[]; nextCursor: string | null };

export type LatestNote = { body: string; at: Date | string };

/** URL filter value for entry type ("status" | "note"), as used in `?type=`. */
export type TypeFilter = 'all' | 'status' | 'note';

export function dayKey(d: Date | string) {
	const x = new Date(d);
	return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
}

export function dayLabel(d: Date | string, now = new Date()) {
	const x = new Date(d);
	const today = dayKey(now);
	const y = new Date(now);
	y.setDate(y.getDate() - 1);
	if (dayKey(x) === today) return 'Today';
	if (dayKey(x) === dayKey(y)) return 'Yesterday';
	return x.toLocaleDateString(undefined, {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: x.getFullYear() === now.getFullYear() ? undefined : 'numeric'
	});
}

export function timeLabel(d: Date | string) {
	return new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "Nov 15", or "Nov 15, 2025" when not this year. The one date format for the whole app. */
export function shortDate(d: Date | string, now = new Date()) {
	const x = new Date(d);
	return x.toLocaleDateString(undefined, {
		day: 'numeric',
		month: 'short',
		year: x.getFullYear() === now.getFullYear() ? undefined : 'numeric'
	});
}
