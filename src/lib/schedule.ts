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

/**
 * The gym's IANA time zone, e.g. "America/Los_Angeles". Null means none is set yet (gyms made before
 * the setting existed): the helpers below then use the viewer's device time, as they always did.
 */
export type TimeZone = string | null;

/**
 * True if `tz` is an IANA time zone name this runtime knows (aliases such as "US/Pacific" included).
 * Offsets like "+05:00" are refused: they have no daylight saving rules.
 */
export function isTimeZone(tz: string) {
	if (!/^[A-Za-z]/.test(tz)) return false;
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

const isoDays: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const formatters = new Map<string, Intl.DateTimeFormat | null>();

function formatterFor(tz: string) {
	if (!formatters.has(tz)) {
		formatters.set(
			tz,
			isTimeZone(tz)
				? new Intl.DateTimeFormat('en-US', {
						timeZone: tz,
						weekday: 'short',
						hour: '2-digit',
						minute: '2-digit',
						hourCycle: 'h23'
					})
				: null
		);
	}
	return formatters.get(tz)!;
}

/** Weekday (ISO) and minutes since midnight of `d` on the wall clock in `tz`, or the device's. */
function wallClock(d: Date, tz: TimeZone) {
	// No zone set, or a browser with older time zone data that doesn't know it: use device time.
	const f = tz ? formatterFor(tz) : null;
	if (!f)
		return { weekday: ((d.getDay() + 6) % 7) + 1, minutes: d.getHours() * 60 + d.getMinutes() };
	const parts = f.formatToParts(d);
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	return {
		weekday: isoDays[get('weekday')],
		minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute'))
	};
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * The calendar date ("2026-12-17") of `d` in `tz`, or null if `tz` is unset or this runtime doesn't
 * know it. Used on the server for the day roster joins and leaves are recorded on.
 */
export function localDate(tz: TimeZone, d = new Date()) {
	if (!tz || !isTimeZone(tz)) return null;
	let f = dateFormatters.get(tz);
	if (!f) {
		// en-CA formats dates as YYYY-MM-DD.
		f = new Intl.DateTimeFormat('en-CA', {
			timeZone: tz,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		});
		dateFormatters.set(tz, f);
	}
	const parts = f.formatToParts(d);
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

/** ISO weekday of `d` in the gym's time zone (the device's if the gym has none). */
export const isoWeekday = (tz: TimeZone, d = new Date()) => wallClock(d, tz).weekday;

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
 * Minutes from `now` until the meeting next starts (0 if it is under way right now), counted on the
 * gym's wall clock: meeting times are the gym's local times, so a DST change in between is ignored.
 * Only used to order groups, where that hour never matters.
 */
export function minutesUntil(m: Meeting, tz: TimeZone, now = new Date()) {
	const wall = wallClock(now, tz);
	const nowMin = (wall.weekday - 1) * 1440 + wall.minutes;
	const start = (m.weekday - 1) * 1440 + minutesOf(m.startTime);
	const end = start + m.durationMinutes;
	if (nowMin >= start && nowMin < end) return 0;
	return (start - nowMin + 7 * 1440) % (7 * 1440);
}

/** Groups meeting today (in the gym's zone) first, in time order, then by their next meeting. */
export function byNextMeeting<G extends { meetings: Meeting[] }>(
	groups: G[],
	tz: TimeZone,
	now = new Date()
) {
	const today = isoWeekday(tz, now);
	const key = (g: G) => {
		if (!g.meetings.length) return Infinity;
		const todays = g.meetings.filter((m) => m.weekday === today);
		if (todays.length) return -1e6 + Math.min(...todays.map((m) => minutesOf(m.startTime)));
		return Math.min(...g.meetings.map((m) => minutesUntil(m, tz, now)));
	};
	return [...groups].sort((a, b) => key(a) - key(b));
}

/** The meetings that fall on today in the gym's zone. */
export const todaysMeetings = <M extends Meeting>(ms: M[], tz: TimeZone, now = new Date()) => {
	const today = isoWeekday(tz, now);
	return ms.filter((m) => m.weekday === today);
};

export const meetsToday = (ms: Meeting[], tz: TimeZone, now = new Date()) =>
	todaysMeetings(ms, tz, now).length > 0;
