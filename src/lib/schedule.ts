/** Weekly meeting times shared by server and client. Weekdays are ISO: 1 = Monday … 7 = Sunday. */
export type Meeting = { weekday: number; startTime: string; durationMinutes: number };

export const weekdays = [
	{ n: 1, short: 'Mon', long: 'Monday' },
	{ n: 2, short: 'Tue', long: 'Tuesday' },
	{ n: 3, short: 'Wed', long: 'Wednesday' },
	{ n: 4, short: 'Thu', long: 'Thursday' },
	{ n: 5, short: 'Fri', long: 'Friday' },
	{ n: 6, short: 'Sat', long: 'Saturday' },
	{ n: 7, short: 'Sun', long: 'Sunday' }
] as const;

export const dayShort = (n: number) => weekdays[n - 1]?.short ?? '';

/** ISO weekday of a date in the viewer's own timezone. */
export const isoWeekday = (d = new Date()) => ((d.getDay() + 6) % 7) + 1;

const minutesOf = (t: string) => {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + (m || 0);
};

/** "16:00:00" → "4:00pm" */
export function formatTime(t: string) {
	const mins = minutesOf(t);
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}

/** "Mon 4:00–4:45pm" */
export function formatMeeting(m: Meeting) {
	const end = minutesOf(m.startTime) + m.durationMinutes;
	const endT = `${Math.floor(end / 60) % 24}:${String(end % 60).padStart(2, '0')}`;
	const a = formatTime(m.startTime);
	const b = formatTime(endT);
	const sameHalf = a.slice(-2) === b.slice(-2);
	return `${dayShort(m.weekday)} ${sameHalf ? a.slice(0, -2) : a}–${b}`;
}

export const sortMeetings = <M extends Meeting>(ms: M[]) =>
	[...ms].sort((a, b) => a.weekday - b.weekday || minutesOf(a.startTime) - minutesOf(b.startTime));

/**
 * Minutes from `now` until the meeting next starts (0 if it is under way right now),
 * in the viewer's timezone.
 */
export function minutesUntil(m: Meeting, now = new Date()) {
	const nowMin = (isoWeekday(now) - 1) * 1440 + now.getHours() * 60 + now.getMinutes();
	const start = (m.weekday - 1) * 1440 + minutesOf(m.startTime);
	const end = start + m.durationMinutes;
	if (nowMin >= start && nowMin < end) return 0;
	return (start - nowMin + 7 * 1440) % (7 * 1440);
}

/** Groups meeting today first (in time order), then by their next meeting. */
export function byNextMeeting<G extends { meetings: Meeting[] }>(groups: G[], now = new Date()) {
	const today = isoWeekday(now);
	const key = (g: G) => {
		if (!g.meetings.length) return Infinity;
		const todays = g.meetings.filter((m) => m.weekday === today);
		if (todays.length) return -1e6 + Math.min(...todays.map((m) => minutesOf(m.startTime)));
		return Math.min(...g.meetings.map((m) => minutesUntil(m, now)));
	};
	return [...groups].sort((a, b) => key(a) - key(b));
}

export const meetsToday = (ms: Meeting[], now = new Date()) =>
	ms.some((m) => m.weekday === isoWeekday(now));
