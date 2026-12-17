import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	byNextMeeting,
	isTimeZone,
	isoWeekday,
	localDate,
	meetsToday,
	minutesUntil,
	todaysMeetings,
	type Meeting
} from './schedule';

// The viewer's device is in New York; the gym is in Los Angeles, three hours behind.
const DEVICE = 'America/New_York';
const GYM = 'America/Los_Angeles';
let savedTz: string | undefined;
beforeAll(() => {
	savedTz = process.env.TZ;
	process.env.TZ = DEVICE;
});
afterAll(() => {
	if (savedTz === undefined) delete process.env.TZ;
	else process.env.TZ = savedTz;
});

const at = (iso: string) => new Date(iso);
const meet = (weekday: number, startTime: string, durationMinutes = 60): Meeting => ({
	weekday,
	startTime,
	durationMinutes
});
const MON = 1,
	TUE = 2,
	WED = 3,
	SUN = 7;

it('runs with the device clock in New York (guards the tests below)', () => {
	// 2026-12-15 05:30 UTC is 00:30 in New York (EST, UTC-5).
	expect(at('2026-12-15T05:30:00Z').getHours()).toBe(0);
});

describe('around midnight, device and gym on different days', () => {
	it("device past midnight, gym still on Monday: today is the gym's Monday", () => {
		// 00:30 Tue in New York, 21:30 Mon in Los Angeles.
		const now = at('2026-12-15T05:30:00Z');
		expect(isoWeekday(GYM, now)).toBe(MON);
		expect(meetsToday([meet(MON, '16:00')], GYM, now)).toBe(true);
		expect(meetsToday([meet(TUE, '16:00')], GYM, now)).toBe(false);
	});

	it('23:59 and 00:00 in the gym fall on different days', () => {
		expect(isoWeekday(GYM, at('2026-12-15T07:59:00Z'))).toBe(MON); // 23:59 PST Mon
		expect(isoWeekday(GYM, at('2026-12-15T08:00:00Z'))).toBe(TUE); // 00:00 PST Tue
	});

	it('without a gym zone, falls back to the device (New York) day', () => {
		const now = at('2026-12-15T05:30:00Z'); // Tue 00:30 in New York
		expect(isoWeekday(null, now)).toBe(TUE);
		expect(meetsToday([meet(TUE, '16:00')], null, now)).toBe(true);
	});

	it('a zone this runtime does not know also falls back to the device day', () => {
		expect(isoWeekday('Mars/Olympus_Mons', at('2026-12-15T05:30:00Z'))).toBe(TUE);
	});

	it('a gym ahead of the device (Sydney) is already on Wednesday', () => {
		// Tue 09:00 in New York, Wed 01:00 in Sydney (AEDT, UTC+11).
		const now = at('2026-12-15T14:00:00Z');
		expect(isoWeekday(null, now)).toBe(TUE);
		expect(isoWeekday('Australia/Sydney', now)).toBe(WED);
	});

	it("orders by the gym's clock: today's class first, then the next one", () => {
		const now = at('2026-12-15T07:30:00Z'); // Mon 23:30 in LA, Tue 02:30 in New York
		const groups = [
			{ id: 'tue-9am', meetings: [meet(TUE, '09:00')] },
			{ id: 'wed-4pm', meetings: [meet(WED, '16:00')] },
			{ id: 'mon-4pm', meetings: [meet(MON, '16:00')] },
			{ id: 'none', meetings: [] }
		];
		expect(byNextMeeting(groups, GYM, now).map((g) => g.id)).toEqual([
			'mon-4pm',
			'tue-9am',
			'wed-4pm',
			'none'
		]);
		// By the device's Tuesday the 9am class would be "today" and come first.
		expect(byNextMeeting(groups, null, now)[0].id).toBe('tue-9am');
	});

	it('minutesUntil counts from the gym wall clock', () => {
		const now = at('2026-12-15T07:30:00Z'); // Mon 23:30 PST
		expect(minutesUntil(meet(TUE, '09:00'), GYM, now)).toBe(9 * 60 + 30);
		expect(minutesUntil(meet(MON, '23:00'), GYM, now)).toBe(0); // under way
		expect(minutesUntil(meet(MON, '23:45'), GYM, now)).toBe(15);
	});

	it("todaysMeetings keeps only the gym's today", () => {
		const ms = [meet(MON, '16:00'), meet(TUE, '16:00'), meet(MON, '18:00')];
		expect(todaysMeetings(ms, GYM, at('2026-12-15T05:30:00Z'))).toEqual([ms[0], ms[2]]);
	});
});

describe('across daylight saving changes', () => {
	// US 2026: clocks go forward Sun Mar 8, back Sun Nov 1. A fixed offset would be an hour off.
	it('after spring forward, 00:30 Monday is Monday (a fixed PST offset says Sunday 23:30)', () => {
		const now = at('2026-03-09T07:30:00Z'); // 00:30 PDT Mon
		expect(isoWeekday(GYM, now)).toBe(MON);
		expect(meetsToday([meet(SUN, '18:00')], GYM, now)).toBe(false);
	});

	it('after spring forward, a late Sunday class is under way at 23:30 PDT', () => {
		const now = at('2026-03-09T06:30:00Z'); // 23:30 PDT Sun, 02:30 EDT Mon on the device
		expect(isoWeekday(GYM, now)).toBe(SUN);
		expect(isoWeekday(null, now)).toBe(MON);
		expect(minutesUntil(meet(SUN, '23:00'), GYM, now)).toBe(0);
	});

	it('after fall back, 23:30 Sunday is still Sunday (a fixed PDT offset says Monday)', () => {
		const now = at('2026-11-02T07:30:00Z'); // 23:30 PST Sun, 02:30 EST Mon on the device
		expect(isoWeekday(GYM, now)).toBe(SUN);
		expect(isoWeekday(null, now)).toBe(MON);
		expect(meetsToday([meet(SUN, '10:00')], GYM, now)).toBe(true);
	});

	it('the repeated hour on fall-back night reads as 01:30 Sunday both times', () => {
		const before = at('2026-11-01T08:30:00Z'); // 01:30 PDT
		const after = at('2026-11-01T09:30:00Z'); // 01:30 PST
		const m = meet(SUN, '02:00');
		expect(minutesUntil(m, GYM, before)).toBe(30);
		expect(minutesUntil(m, GYM, after)).toBe(30);
	});

	it("follows the gym's own DST, not the device's (Sydney, April 2027)", () => {
		// Sydney leaves daylight time Sun Apr 4 2027; 13:30 UTC is 23:30 AEST Sun (AEDT would be Mon).
		const now = at('2027-04-04T13:30:00Z');
		expect(isoWeekday('Australia/Sydney', now)).toBe(SUN);
	});
});

describe('localDate (roster join and leave dates)', () => {
	it("is the gym's date, not the server's or the device's, around midnight", () => {
		// 00:30 Tue Dec 15 in New York and UTC 05:30; still Mon Dec 14 in Los Angeles.
		const now = at('2026-12-15T05:30:00Z');
		expect(localDate(GYM, now)).toBe('2026-12-14');
		expect(localDate('America/New_York', now)).toBe('2026-12-15');
		// An evening removal on the US west coast is already tomorrow in UTC.
		expect(localDate(GYM, at('2026-12-15T01:00:00Z'))).toBe('2026-12-14'); // 17:00 PST
		expect(localDate('UTC', at('2026-12-15T01:00:00Z'))).toBe('2026-12-15');
	});

	it('turns over at the gym midnight across DST changes', () => {
		expect(localDate(GYM, at('2026-03-09T06:59:00Z'))).toBe('2026-03-08'); // 23:59 PDT
		expect(localDate(GYM, at('2026-03-09T07:00:00Z'))).toBe('2026-03-09'); // 00:00 PDT
		expect(localDate(GYM, at('2026-11-02T07:59:00Z'))).toBe('2026-11-01'); // 23:59 PST
		expect(localDate(GYM, at('2026-11-02T08:00:00Z'))).toBe('2026-11-02'); // 00:00 PST
	});

	it('takes the older names browsers report (Asia/Calcutta)', () => {
		expect(localDate('Asia/Calcutta', at('2026-12-14T19:00:00Z'))).toBe('2026-12-15'); // 00:30 IST
	});

	it('is null with no zone or an unknown one, so the caller falls back', () => {
		expect(localDate(null, at('2026-12-15T05:30:00Z'))).toBeNull();
		expect(localDate('Mars/Olympus_Mons', at('2026-12-15T05:30:00Z'))).toBeNull();
	});
});

describe('isTimeZone', () => {
	it.each([
		['America/Los_Angeles', true],
		['Europe/London', true],
		['UTC', true],
		['US/Pacific', true], // alias
		['America/Nowhere', false],
		['+05:00', false], // an offset has no DST rules
		['', false]
	])('%s → %s', (tz, ok) => {
		expect(isTimeZone(tz)).toBe(ok);
	});
});
