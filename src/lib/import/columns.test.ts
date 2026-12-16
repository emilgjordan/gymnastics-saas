import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	extractRows,
	guessMapping,
	ignoredColumns,
	nameKey,
	normalizeName,
	parseBirthYear,
	readRow,
	type Mapping,
	type RawRow
} from './columns';
import { decodeBytes, readTable } from './csv';

const YEAR = 2026;

function load(name: string) {
	const r = readTable(
		decodeBytes(new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url))))
	);
	if (!r.ok) throw new Error(r.error);
	return r.table;
}

const raw = (r: Partial<RawRow>): RawRow => ({
	line: 2,
	fullName: '',
	firstName: '',
	lastName: '',
	birth: '',
	studentId: '',
	...r
});

describe('guessMapping', () => {
	it('maps an iClassPro Custom Student List', () => {
		const t = load('iclasspro-custom-student-list.csv');
		const m = guessMapping(t.headers);
		expect(m).toEqual<Mapping>({
			fullName: 0,
			firstName: null,
			lastName: null,
			birth: 4,
			studentId: null
		});
		expect(ignoredColumns(t.headers, m)).toEqual([
			'Primary Guardian Name',
			'Primary Email',
			'Primary Phone Number',
			'Gender',
			'Allergies/Special Health Concerns',
			'Class/Event/Appointment Name'
		]);
	});

	it('maps a Jackrabbit export, ignoring the parent columns', () => {
		const t = load('jackrabbit-student-detail.csv');
		expect(guessMapping(t.headers)).toEqual<Mapping>({
			fullName: null,
			firstName: 1,
			lastName: 2,
			birth: 3,
			studentId: 0
		});
	});

	it('maps padded, oddly cased headers', () => {
		expect(guessMapping(['  FIRST NAME ', 'last_name', 'D.O.B.', 'Parent Email'])).toMatchObject({
			firstName: 0,
			lastName: 1,
			birth: 2
		});
	});

	it('prefers the athlete over a parent or contact with a similar header', () => {
		const m = guessMapping([
			'Primary Contact First Name',
			'Primary Contact Last Name',
			'Child First Name',
			'Child Last Name',
			'Parent Date of Birth'
		]);
		expect(m).toMatchObject({ firstName: 2, lastName: 3, birth: null });
	});

	it('uses loose matches when no header matches exactly', () => {
		expect(
			guessMapping(['Student First Name (Legal)', 'Student Last Name (Legal)', 'Birthdate (MM/DD)'])
		).toMatchObject({ firstName: 0, lastName: 1, birth: 2 });
	});

	it('drops a generic Name column when first and last names exist', () => {
		expect(guessMapping(['Name', 'First Name', 'Last Name'])).toMatchObject({
			fullName: null,
			firstName: 1,
			lastName: 2
		});
	});

	it('does not guess Age, Association ID or Family ID', () => {
		expect(guessMapping(['Student', 'Age', 'Association ID', 'Family ID'])).toEqual<Mapping>({
			fullName: 0,
			firstName: null,
			lastName: null,
			birth: null,
			studentId: null
		});
	});

	it('finds nothing in unrelated headers', () => {
		expect(Object.values(guessMapping(['Email', 'Phone', 'Balance']))).toEqual([
			null,
			null,
			null,
			null,
			null
		]);
	});
});

describe('normalizeName', () => {
	it.each([
		['  Emma   Johnson ', 'Emma Johnson'],
		['Johnson, Emma', 'Emma Johnson'],
		['JOHNSON, EMMA', 'Emma Johnson'],
		["O'BRIEN-SMITH, ZOË", "Zoë O'Brien-Smith"],
		['Mateo Ruiz, Jr.', 'Mateo Ruiz, Jr.'],
		['McDonald, Ava', 'Ava McDonald'],
		['', '']
	])('%j → %j', (input, out) => expect(normalizeName(input)).toBe(out));
});

describe('nameKey', () => {
	it('ignores case, accents, punctuation and Last, First order', () => {
		expect(nameKey('José Núñez')).toBe('jose nunez');
		expect(nameKey('NUNEZ, JOSE')).toBe('jose nunez');
		expect(nameKey('Mary-Kate  O’Neil')).toBe(nameKey('mary kate o neil'));
	});
});

describe('parseBirthYear', () => {
	it.each([
		['2015', 2015],
		['2015-03-04', 2015],
		['2015-03-04T00:00:00', 2015],
		['2015/3/4', 2015],
		['03/14/2016', 2016],
		['14/03/2016', 2016],
		['3/4/2015 12:00:00 AM', 2015],
		['04.03.2015', 2015],
		['3/4/17', 2017],
		['3/4/98', 1998],
		['March 4, 2015', 2015],
		['4 Mar 2015', 2015],
		['4-Mar-15', 2015],
		['42067', 2015], // Excel serial for 2015-03-04
		['', null],
		['   ', null]
	])('%j → %j', (input, year) => expect(parseBirthYear(input, YEAR)).toEqual({ year }));

	it.each(['not sure', '13/13/2015', '2015-13-01', '32/1/2015', '12345', 'Age 9'])(
		'rejects %j',
		(input) =>
			expect(parseBirthYear(input, YEAR)).toMatchObject({
				error: expect.stringMatching(/can read/)
			})
	);

	it('rejects years that cannot be a birth year', () => {
		expect(parseBirthYear('1885', YEAR)).toEqual({ error: 'Birth year 1885 looks wrong' });
		expect(parseBirthYear('2031-01-01', YEAR)).toEqual({ error: 'Birth year 2031 looks wrong' });
	});
});

describe('readRow', () => {
	it('joins first and last names and reads the birth year', () => {
		expect(
			readRow(raw({ firstName: ' Mia ', lastName: 'Patel', birth: '5/21/2016' }), YEAR)
		).toEqual({ line: 2, name: 'Mia Patel', birthYear: 2016, studentId: '', problem: null });
	});
	it('uses a lone first or last name', () => {
		expect(readRow(raw({ firstName: 'Cher' }), YEAR).name).toBe('Cher');
	});
	it('flags rows with no name, a long name or an unreadable birth date', () => {
		expect(readRow(raw({ birth: '2015' }), YEAR).problem).toBe('No name');
		expect(readRow(raw({ fullName: 'A'.repeat(101) }), YEAR).problem).toMatch(/longer than 100/);
		expect(readRow(raw({ fullName: 'Mateo Ruiz', birth: 'not sure' }), YEAR).problem).toMatch(
			/can read/
		);
	});
	it('reads every row of the messy fixture', () => {
		const t = load('messy.csv');
		const rows = extractRows(t, guessMapping(t.headers)).map((r) => readRow(r, YEAR));
		expect(rows.map((r) => [r.line, r.name, r.birthYear, r.problem])).toEqual([
			[4, 'José Núñez', 2015, null],
			[6, "Zoë O'Brien", 2016, null],
			[7, '', 2015, 'No name'],
			[8, 'Mateo Ruiz', null, 'Birth date "not sure" isn\'t a date we can read'],
			[9, 'Lily Nguyen', 2017, null],
			[10, 'Grace Kim', null, 'Birth year 1885 looks wrong'],
			[12, 'Ava Smith', null, null]
		]);
	});
});
