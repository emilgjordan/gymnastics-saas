/**
 * Age rules for athlete logins (COPPA: no account for a child under 13 without a parent).
 * Pure functions; the caller passes "now" so tests never depend on the real clock.
 * We only ever store an athlete's birth year. A full date of birth typed on the invite page is
 * used once, here, and never stored.
 */

export const MIN_SELF_AGE = 13;

/**
 * Can staff invite the athlete themselves (not a parent), judged from the stored birth year?
 * - `allowed`: born in Y-14 or earlier, so certainly 13 or older all year.
 * - `parent_only`: born in Y-12 or later, so certainly under 13 for the rest of the year.
 * - `needs_staff_confirmation`: born in Y-13 (13 only after this year's birthday) or no birth
 *   year; the staff member must confirm the athlete is 13 or older.
 */
export type SelfInviteRule = 'allowed' | 'needs_staff_confirmation' | 'parent_only';

export function selfInviteRule(birthYear: number | null, currentYear: number): SelfInviteRule {
	if (birthYear == null) return 'needs_staff_confirmation';
	if (birthYear <= currentYear - (MIN_SELF_AGE + 1)) return 'allowed';
	if (birthYear >= currentYear - (MIN_SELF_AGE - 1)) return 'parent_only';
	return 'needs_staff_confirmation';
}

export type YMD = { y: number; m: number; d: number };

/** Parse `YYYY-MM-DD` (what `<input type="date">` sends) into a real calendar date, or null. */
export function parseDate(s: string): YMD | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
	if (!match) return null;
	const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
	if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
	return { y, m, d };
}

function daysInMonth(y: number, m: number) {
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Age in whole years on `today`. A birthday counts from the day itself. Someone born on Feb 29
 * turns a year older on Mar 1 in years without a Feb 29 (the later of the two usual readings,
 * so nobody is counted older than they are).
 */
export function ageOn(birth: YMD, today: YMD): number {
	let age = today.y - birth.y;
	if (today.m < birth.m || (today.m === birth.m && today.d < birth.d)) age--;
	return age;
}

/**
 * Today's date in the last time zone to reach it (UTC-12, "anywhere on Earth"). Judging age on
 * this date means nobody counts as 13 before their 13th birthday has begun wherever they are.
 */
export function earliestToday(now: Date): YMD {
	const t = new Date(now.getTime() - 12 * 60 * 60 * 1000);
	return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export type BirthDateCheck = 'ok' | 'under_13' | 'invalid';

/** Check the "When were you born?" answer. Invalid: not a real date, in the future, or over 120. */
export function checkBirthDate(input: string, now: Date): BirthDateCheck {
	const birth = parseDate(input);
	if (!birth) return 'invalid';
	const age = ageOn(birth, earliestToday(now));
	if (age < 0 || age > 120) return 'invalid';
	return age < MIN_SELF_AGE ? 'under_13' : 'ok';
}
