import { describe, expect, it } from 'vitest';
import { ageOn, checkBirthDate, earliestToday, parseDate, selfInviteRule } from './age';

describe('selfInviteRule (birth year, current year injected)', () => {
	it.each([
		// Y = 2026
		[2026, 2012, 'allowed'], // Y-14: 13 or 14 all year
		[2026, 1990, 'allowed'],
		[2026, 2013, 'needs_staff_confirmation'], // Y-13: 12 until this year's birthday
		[2026, 2014, 'parent_only'], // Y-12: 11 or 12 all year
		[2026, 2020, 'parent_only'],
		// Y = 2031: the same boundaries move with the year
		[2031, 2017, 'allowed'],
		[2031, 2018, 'needs_staff_confirmation'],
		[2031, 2019, 'parent_only']
	] as const)('Y=%i, born %i → %s', (year, born, rule) => {
		expect(selfInviteRule(born, year)).toBe(rule);
	});

	it('no birth year needs a staff confirmation', () => {
		expect(selfInviteRule(null, 2026)).toBe('needs_staff_confirmation');
	});
});

describe('ageOn', () => {
	const b = { y: 2013, m: 6, d: 15 };
	it('turns 13 on the birthday itself, not the day before', () => {
		expect(ageOn(b, { y: 2026, m: 6, d: 14 })).toBe(12);
		expect(ageOn(b, { y: 2026, m: 6, d: 15 })).toBe(13);
		expect(ageOn(b, { y: 2026, m: 6, d: 16 })).toBe(13);
	});
	it('counts the month before the day', () => {
		expect(ageOn(b, { y: 2026, m: 5, d: 31 })).toBe(12);
		expect(ageOn(b, { y: 2026, m: 7, d: 1 })).toBe(13);
	});
	it('Feb 29 birthdays: Mar 1 in non-leap years, Feb 29 in leap years', () => {
		const leap = { y: 2012, m: 2, d: 29 };
		expect(ageOn(leap, { y: 2025, m: 2, d: 28 })).toBe(12);
		expect(ageOn(leap, { y: 2025, m: 3, d: 1 })).toBe(13);
		expect(ageOn(leap, { y: 2028, m: 2, d: 28 })).toBe(15);
		expect(ageOn(leap, { y: 2028, m: 2, d: 29 })).toBe(16);
	});
});

describe('parseDate', () => {
	it('accepts real dates only', () => {
		expect(parseDate('2013-06-15')).toEqual({ y: 2013, m: 6, d: 15 });
		expect(parseDate('2012-02-29')).toEqual({ y: 2012, m: 2, d: 29 });
		expect(parseDate('2013-02-29')).toBeNull();
		expect(parseDate('2013-02-30')).toBeNull();
		expect(parseDate('2013-13-01')).toBeNull();
		expect(parseDate('15/06/2013')).toBeNull();
		expect(parseDate('')).toBeNull();
	});
});

describe('earliestToday', () => {
	it('is the date in UTC-12', () => {
		expect(earliestToday(new Date('2026-06-15T11:59:00Z'))).toEqual({ y: 2026, m: 6, d: 14 });
		expect(earliestToday(new Date('2026-06-15T12:00:00Z'))).toEqual({ y: 2026, m: 6, d: 15 });
	});
});

describe('checkBirthDate', () => {
	const now = new Date('2026-06-15T12:00:00Z'); // June 15 everywhere on Earth
	it('13th birthday today is ok, tomorrow is under 13', () => {
		expect(checkBirthDate('2013-06-15', now)).toBe('ok');
		expect(checkBirthDate('2013-06-16', now)).toBe('under_13');
	});
	it('not yet the birthday in UTC-12 is still under 13', () => {
		expect(checkBirthDate('2013-06-15', new Date('2026-06-15T06:00:00Z'))).toBe('under_13');
	});
	it('rejects invalid, future and implausible dates', () => {
		expect(checkBirthDate('2013-02-30', now)).toBe('invalid');
		expect(checkBirthDate('2027-01-01', now)).toBe('invalid');
		expect(checkBirthDate('1900-01-01', now)).toBe('invalid');
		expect(checkBirthDate('nonsense', now)).toBe('invalid');
	});
	it('a young child is under 13', () => {
		expect(checkBirthDate('2019-03-01', now)).toBe('under_13');
	});
});
