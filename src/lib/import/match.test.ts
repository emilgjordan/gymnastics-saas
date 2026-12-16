import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractRows, guessMapping, readRow, type ReadRow } from './columns';
import { decodeBytes, readTable } from './csv';
import { countByStatus, matchRows, type Existing } from './match';

const YEAR = 2026;

function rowsOf(name: string) {
	const r = readTable(
		decodeBytes(new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url))))
	);
	if (!r.ok) throw new Error(r.error);
	return extractRows(r.table, guessMapping(r.table.headers)).map((x) => readRow(x, YEAR));
}

const row = (line: number, name: string, birthYear: number | null, studentId = ''): ReadRow => ({
	line,
	name,
	birthYear,
	studentId,
	problem: null
});

let n = 0;
const athlete = (name: string, birthYear: number | null): Existing => ({
	id: `a${++n}`,
	name,
	birthYear
});

describe('matchRows', () => {
	it('marks rows with no namesake as new', () => {
		expect(matchRows([row(2, 'Emma Johnson', 2016)], [athlete('Liam Chen', 2015)])).toEqual([
			{ lines: [2], name: 'Emma Johnson', birthYear: 2016, status: 'new' }
		]);
	});

	it('recognises the same name and birth year, ignoring case, accents and order', () => {
		const a = athlete('Nunez, Jose', 2015);
		expect(matchRows([row(2, 'José Núñez', 2015)], [a])[0]).toMatchObject({
			status: 'exists',
			athleteId: a.id,
			athleteName: 'Nunez, Jose'
		});
	});

	it('recognises a name match when either side has no birth year', () => {
		const a = athlete('Ava Smith', null);
		const b = athlete('Mia Patel', 2016);
		const out = matchRows([row(2, 'Ava Smith', 2017), row(3, 'Mia Patel', null)], [a, b]);
		expect(out.map((r) => [r.status, r.athleteId])).toEqual([
			['exists', a.id],
			['exists', b.id]
		]);
	});

	it('treats the same name with a different birth year as new, with a note', () => {
		const out = matchRows([row(2, 'Emma Smith', 2015)], [athlete('Emma Smith', 2013)]);
		expect(out[0]).toMatchObject({
			status: 'new',
			note: 'An athlete with this name, born 2013, is already in Chalkboard'
		});
	});

	it('prefers the athlete with the same birth year over one with none', () => {
		const withYear = athlete('Liam Chen', 2015);
		const out = matchRows([row(2, 'Liam Chen', 2015)], [athlete('Liam Chen', null), withYear]);
		expect(out[0]).toMatchObject({ status: 'exists', athleteId: withYear.id });
	});

	it('reports a problem when the name matches several athletes', () => {
		const out = matchRows(
			[row(2, 'Emma Smith', null)],
			[athlete('Emma Smith', 2013), athlete('Emma Smith', 2016)]
		);
		expect(out[0]).toMatchObject({
			status: 'problem',
			reason: expect.stringMatching(/^Matches 2 athletes already in Chalkboard/)
		});
	});

	it('merges rows for the same child by student id or by name + birth year', () => {
		const out = matchRows(
			[
				row(2, 'Mia Patel', 2016, '10231'),
				row(3, 'Mia Patel', 2016, '10231'),
				row(4, 'Mia  Patel', 2016),
				row(5, 'Noah Patel', 2018, '10232'),
				row(6, 'Noah P.', 2018, '10232')
			],
			[]
		);
		expect(out.map((r) => [r.lines, r.name])).toEqual([
			[[2, 3, 4], 'Mia Patel'],
			[[5, 6], 'Noah Patel']
		]);
	});

	it('passes problem rows through, in file order', () => {
		const bad: ReadRow = { ...row(3, '', null), problem: 'No name' };
		const out = matchRows([row(4, 'Lily Nguyen', 2017), bad, row(2, 'Ava Smith', null)], []);
		expect(out.map((r) => [r.lines[0], r.status, r.reason])).toEqual([
			[2, 'new', undefined],
			[3, 'problem', 'No name'],
			[4, 'new', undefined]
		]);
	});

	it('handles the Jackrabbit fixture: one entry per child', () => {
		const out = matchRows(rowsOf('jackrabbit-student-detail.csv'), []);
		expect(out.map((r) => r.name)).toEqual([
			'Mia Patel',
			'Noah Patel',
			'Harper Lee',
			'Elijah Brooks'
		]);
		expect(out[0].lines).toEqual([2, 3, 4]);
	});

	it('finds every row already in Chalkboard when the same file is imported again', () => {
		for (const file of [
			'iclasspro-custom-student-list.csv',
			'jackrabbit-student-detail.csv',
			'messy.csv'
		]) {
			const rows = rowsOf(file);
			const first = matchRows(rows, []);
			// What the first import would create, as Chalkboard then stores it
			const created = first
				.filter((r) => r.status === 'new')
				.map((r) => athlete(r.name, r.birthYear));
			const again = countByStatus(matchRows(rows, created));
			expect(again).toEqual({
				new: 0,
				exists: created.length,
				problem: countByStatus(first).problem
			});
		}
	});
});
