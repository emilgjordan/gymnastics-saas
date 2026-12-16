import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanCell, decodeBytes, parseCsv, readTable, sniffDelimiter } from './csv';
import { MAX_ROWS } from './limits';

const fixture = (name: string) =>
	decodeBytes(new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url))));

function table(text: string) {
	const r = readTable(text);
	if (!r.ok) throw new Error(r.error);
	return r.table;
}

describe('decodeBytes', () => {
	it('strips a UTF-8 byte-order mark', () => {
		expect(decodeBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe('a');
	});
	it('falls back to Windows-1252 when the bytes are not UTF-8', () => {
		// "José" as Excel on Windows saves it
		expect(decodeBytes(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]))).toBe('José');
	});
	it('reads UTF-16 with a BOM (Excel "Unicode Text")', () => {
		const bytes = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x09, 0x00, 0x42, 0x00]);
		expect(decodeBytes(bytes)).toBe('A\tB');
	});
});

describe('sniffDelimiter', () => {
	it('detects comma, semicolon and tab', () => {
		expect(sniffDelimiter('a,b,c\n1,2,3')).toBe(',');
		expect(sniffDelimiter('a;b;c\n1;2;3')).toBe(';');
		expect(sniffDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
	});
	it('ignores delimiters inside quotes', () => {
		expect(sniffDelimiter('"Smith, Ava";2015\n"Chen, Liam";2016')).toBe(';');
	});
});

describe('parseCsv', () => {
	it('handles quoted commas, escaped quotes and line breaks in quotes', () => {
		expect(parseCsv('a,"b, c","say ""hi""","x\ny"\n1,2,3,4', ',')).toEqual([
			['a', 'b, c', 'say "hi"', 'x\ny'],
			['1', '2', '3', '4']
		]);
	});
	it('handles CRLF, CR and LF line ends and keeps blank records', () => {
		expect(parseCsv('a,b\r\n\r\n1,2\r3,4\n', ',')).toEqual([
			['a', 'b'],
			[''],
			['1', '2'],
			['3', '4']
		]);
	});
	it('keeps a final record without a line end', () => {
		expect(parseCsv('a,b\n1,2', ',')).toEqual([
			['a', 'b'],
			['1', '2']
		]);
	});
});

describe('cleanCell', () => {
	it('trims and removes Excel text wrappers and control characters', () => {
		expect(cleanCell('  Emma \t')).toBe('Emma');
		expect(cleanCell('="00123"')).toBe('00123');
		expect(cleanCell('Li\u0000am')).toBe('Liam');
		expect(cleanCell(undefined)).toBe('');
	});
});

describe('readTable', () => {
	it('reads an iClassPro Custom Student List (BOM, CRLF, quoted fields)', () => {
		const t = table(fixture('iclasspro-custom-student-list.csv'));
		expect(t.headers[0]).toBe('Student Name');
		expect(t.headers).toHaveLength(8);
		expect(t.rows).toHaveLength(5);
		expect(t.rows[0]).toMatchObject({ line: 2, cells: expect.arrayContaining(['JOHNSON, EMMA']) });
		// the allergy note with a line break stays in one cell, so later rows keep their numbers
		expect(t.rows[2].cells[6]).toBe('Asthma - inhaler in bag,\nsee nurse');
		expect(t.rows[3].line).toBe(5);
	});

	it('reads a Jackrabbit export with one row per enrollment', () => {
		const t = table(fixture('jackrabbit-student-detail.csv'));
		expect(t.headers.slice(0, 4)).toEqual([
			'Jackrabbit Student ID',
			'Student First Name',
			'Student Last Name',
			'Date Of Birth'
		]);
		expect(t.rows).toHaveLength(6);
	});

	it('reads a messy file: Windows-1252, semicolons, a title line, blank rows, padding', () => {
		const t = table(fixture('messy.csv'));
		expect(t.headers).toEqual(['First Name', 'Last Name', 'Birth Date', 'Parent Email']);
		expect(t.rows.map((r) => r.line)).toEqual([4, 6, 7, 8, 9, 10, 12]);
		expect(t.rows[0].cells.slice(0, 3)).toEqual(['José', 'Núñez', '04.03.2015']);
		expect(t.rows[1].cells[0]).toBe('Zoë');
	});

	it('reads a one-column file (only the name column exported)', () => {
		expect(table('Student Name\n"Johnson, Emma"\n\n"Chen, Liam"\n')).toEqual({
			headers: ['Student Name'],
			rows: [
				{ line: 2, cells: ['Johnson, Emma'] },
				{ line: 4, cells: ['Chen, Liam'] }
			]
		});
	});

	it('names empty header cells by position', () => {
		expect(table('Name,,Year\nEmma,x,2015').headers).toEqual(['Name', 'Column 2', 'Year']);
	});

	it('explains empty files, missing headers and files with no rows', () => {
		expect(readTable('')).toEqual({ ok: false, error: 'This file is empty.' });
		expect(readTable('\n  \n')).toEqual({ ok: false, error: 'This file is empty.' });
		expect(readTable('Student roster')).toMatchObject({
			ok: false,
			error: expect.stringMatching(/header row/)
		});
		expect(readTable('Name,Birthday\n')).toMatchObject({
			ok: false,
			error: expect.stringMatching(/no rows/)
		});
	});

	it(`refuses more than ${MAX_ROWS} rows`, () => {
		const ok = 'Name,Year\n' + 'Emma,2015\n'.repeat(MAX_ROWS);
		expect(readTable(ok).ok).toBe(true);
		expect(readTable(ok + 'Liam,2016\n')).toMatchObject({
			ok: false,
			error: expect.stringMatching(/at most 2,000/)
		});
	});
});
