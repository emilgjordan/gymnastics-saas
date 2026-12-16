import { describe, expect, it, vi } from 'vitest';
import { MAX_CELL, MAX_ROWS } from '$lib/import/limits';

vi.mock('$lib/server/db', () => ({ db: {} }));
const { parseImportForm } = await import('./rosterImport');

function form(fields: Record<string, unknown>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields))
		f.set(k, typeof v === 'string' ? v : JSON.stringify(v));
	return f;
}

const MALFORMED = /malformed/;

describe('parseImportForm', () => {
	it('accepts mapped rows and fills missing fields', () => {
		expect(
			parseImportForm(
				form({
					rows: [{ line: 2, fullName: 'Emma Johnson', birth: '2016' }],
					skip: [3],
					levelId: ' l1 ',
					groupId: '',
					signature: 'abc'
				})
			)
		).toEqual({
			rows: [
				{
					line: 2,
					fullName: 'Emma Johnson',
					firstName: '',
					lastName: '',
					birth: '2016',
					studentId: ''
				}
			],
			skip: [3],
			levelId: 'l1',
			groupId: '',
			signature: 'abc'
		});
	});

	it('drops fields it does not know (nothing else is kept)', () => {
		const r = parseImportForm(
			form({ rows: [{ line: 2, fullName: 'Emma', email: 'x@example.com' }] })
		);
		expect(r).not.toHaveProperty('rows.0.email');
	});

	it.each([
		['no rows', {}],
		['not JSON', { rows: '{nope' }],
		['an empty list', { rows: [] }],
		['a row that is not an object', { rows: ['Emma'] }],
		['a bad line number', { rows: [{ line: 0, fullName: 'Emma' }] }],
		[
			'a repeated line number',
			{
				rows: [
					{ line: 2, fullName: 'Emma' },
					{ line: 2, fullName: 'Liam' }
				]
			}
		],
		['a number where text belongs', { rows: [{ line: 2, fullName: 42 }] }],
		['an over-long cell', { rows: [{ line: 2, fullName: 'x'.repeat(MAX_CELL + 1) }] }],
		['a bad skip list', { rows: [{ line: 2, fullName: 'Emma' }], skip: ['3'] }]
	])('refuses %s', (_, fields) => {
		expect(parseImportForm(form(fields))).toMatch(MALFORMED);
	});

	it(`refuses more than ${MAX_ROWS} rows`, () => {
		const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => ({ line: i + 2, fullName: 'A' }));
		expect(parseImportForm(form({ rows }))).toMatch(/at most 2,000/);
	});
});
