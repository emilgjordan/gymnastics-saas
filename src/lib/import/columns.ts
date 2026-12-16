/**
 * Matching an export's columns to Chalkboard fields, and turning a row into an athlete.
 * Client-safe: the browser uses it for the mapping step and the server re-runs `readRow` on what it
 * receives, so both apply exactly the same rules.
 *
 * Only name, birth year and (for merging rows within one file) a student id are read. Everything else
 * in an export (guardians, emails, phones, addresses, medical, billing) is deliberately ignored.
 */
import type { Table } from './csv';
import { MAX_CELL, MAX_NAME, MIN_BIRTH_YEAR } from './limits';

export const FIELDS = ['fullName', 'firstName', 'lastName', 'birth', 'studentId'] as const;
export type Field = (typeof FIELDS)[number];
/** Column index per field, or null when the file has no such column. */
export type Mapping = Record<Field, number | null>;

export const fieldLabel: Record<Field, string> = {
	fullName: 'Full name',
	firstName: 'First name',
	lastName: 'Last name',
	birth: 'Birth date or year',
	studentId: 'Student ID'
};

/** Header text for comparison: lower case, letters and digits only, single spaces. */
export const normalizeHeader = (h: string) =>
	h
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/** Exact header matches, most specific first. */
const SYNONYMS: Record<Field, string[]> = {
	fullName: [
		'student name',
		'athlete name',
		'gymnast name',
		'child name',
		'participant name',
		'full name',
		'student full name',
		'student',
		'athlete',
		'gymnast',
		'child',
		'participant',
		'name'
	],
	firstName: [
		'student first name',
		'athlete first name',
		'child first name',
		'first name',
		'firstname',
		'given name',
		'first'
	],
	lastName: [
		'student last name',
		'athlete last name',
		'child last name',
		'last name',
		'lastname',
		'surname',
		'family name',
		'last'
	],
	birth: [
		'date of birth',
		'student date of birth',
		'birth date',
		'birthdate',
		'birthday',
		'student birthday',
		'student birth date',
		'dob',
		'd o b',
		'birth year',
		'year of birth',
		'born'
	],
	studentId: [
		'jackrabbit student id',
		'organization student id',
		'student id',
		'student number',
		'athlete id',
		'member id',
		'id'
	]
};

/** Words that mark a column as being about someone other than the athlete. */
const NOT_THE_ATHLETE =
	/\b(parent|guardian|contact|emergency|mother|father|mom|dad|instructor|coach|teacher|staff|physician|doctor|family id|account|payer|billing|emergency)\b/;

/** Loose matches for headers like "Student First Name (Legal)" when no exact one is found. */
const CONTAINS: Partial<Record<Field, RegExp>> = {
	firstName: /\bfirst name\b/,
	lastName: /\b(last name|surname)\b/,
	birth: /\b(date of birth|birth ?date|birthday|dob)\b/
};

/** Guess the column for each field from the header row. */
export function guessMapping(headers: string[]): Mapping {
	const norm = headers.map(normalizeHeader);
	const taken = new Set<number>();
	const find = (f: Field) => {
		for (const s of SYNONYMS[f]) {
			const i = norm.findIndex((h, j) => h === s && !taken.has(j));
			if (i >= 0) return i;
		}
		const re = CONTAINS[f];
		if (re) {
			const i = norm.findIndex((h, j) => re.test(h) && !NOT_THE_ATHLETE.test(h) && !taken.has(j));
			if (i >= 0) return i;
		}
		return null;
	};
	const m = {} as Mapping;
	for (const f of ['firstName', 'lastName', 'birth', 'studentId', 'fullName'] as const) {
		m[f] = find(f);
		if (m[f] !== null) taken.add(m[f]);
	}
	// With separate first and last name columns, a "Name" column is usually a parent or a label.
	if (m.firstName !== null && m.lastName !== null) m.fullName = null;
	return m;
}

/** The mapped columns of one row, as raw text. This is all that is sent to the server. */
export type RawRow = { line: number } & Record<Field, string>;

export function extractRows(table: Table, mapping: Mapping): RawRow[] {
	return table.rows.map((r) => {
		const raw = { line: r.line } as RawRow;
		for (const f of FIELDS) {
			const i = mapping[f];
			// Capped so the request stays small; a longer name is still long enough to be flagged.
			raw[f] = i === null ? '' : (r.cells[i] ?? '').slice(0, MAX_CELL);
		}
		return raw;
	});
}

/** Columns that won't be imported (every column not mapped to a field). */
export const ignoredColumns = (headers: string[], mapping: Mapping) =>
	headers.filter((_, i) => !FIELDS.some((f) => mapping[f] === i));

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;

/** Tidy a name: single spaces, "Last, First" → "First Last", all-caps → Title Case. */
export function normalizeName(name: string): string {
	let n = name.replace(/\s+/g, ' ').trim();
	const comma = n.indexOf(',');
	if (comma > 0) {
		const last = n.slice(0, comma).trim();
		const first = n.slice(comma + 1).trim();
		if (first && !SUFFIX.test(first)) n = `${first} ${last}`;
	}
	if (/\p{Lu}/u.test(n) && !/\p{Ll}/u.test(n))
		n = n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
	return n.replace(/\s+/g, ' ').trim();
}

/** Key for duplicate matching: case, accents, punctuation and "Last, First" order don't matter. */
export function nameKey(name: string): string {
	return normalizeName(name)
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

const MONTHS = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i;

/**
 * Birth year from a date or year cell. Only the year is kept, so day/month order (US or not) doesn't
 * matter. Accepts 2015, 2015-03-04, 3/4/2015, 04.03.2015, 3/4/15, "March 4, 2015", "4-Mar-15" and
 * Excel date serials. Returns null for an empty cell.
 */
export function parseBirthYear(
	value: string,
	currentYear = new Date().getFullYear()
): { year: number | null } | { error: string } {
	const v = value.trim();
	if (!v) return { year: null };
	const bad = {
		error: `Birth date "${v.length > 30 ? v.slice(0, 30) + '…' : v}" isn't a date we can read`
	};
	const twoDigit = (yy: number) => (yy <= currentYear % 100 ? 2000 + yy : 1900 + yy);
	const okDayMonth = (a: number, b: number) =>
		a >= 1 && b >= 1 && a <= 31 && b <= 31 && (a <= 12 || b <= 12);
	let year: number | null = null;
	let m: RegExpExecArray | null;
	if ((m = /^(\d{4})$/.exec(v))) year = +m[1];
	else if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(v)))
		year = +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? +m[1] : null;
	else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/.exec(v)))
		year = okDayMonth(+m[1], +m[2]) ? (m[3].length === 2 ? twoDigit(+m[3]) : +m[3]) : null;
	else if ((m = /^(\d{5})(?:\.\d+)?$/.exec(v))) {
		// Excel serial date: days since 1899-12-30. 20000 ≈ 1954, 80000 ≈ 2119.
		const serial = +m[1];
		if (serial >= 20000 && serial <= 80000)
			year = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).getUTCFullYear();
	} else if (MONTHS.test(v)) {
		const y4 = /\b(\d{4})\b/.exec(v);
		const y2 = /[-/ ](\d{2})$/.exec(v);
		year = y4 ? +y4[1] : y2 ? twoDigit(+y2[1]) : null;
	}
	if (year === null) return bad;
	if (year < MIN_BIRTH_YEAR || year > currentYear)
		return { error: `Birth year ${year} looks wrong` };
	return { year };
}

export type ReadRow = {
	line: number;
	name: string;
	birthYear: number | null;
	studentId: string;
	/** Why this row can't be imported, or null. */
	problem: string | null;
};

/** Turn one row's mapped cells into an athlete, or a problem saying why not. */
export function readRow(raw: RawRow, currentYear = new Date().getFullYear()): ReadRow {
	const split = [raw.firstName, raw.lastName].map((s) => s.trim()).filter(Boolean);
	const name = normalizeName(split.length ? split.join(' ') : raw.fullName);
	const birth = parseBirthYear(raw.birth, currentYear);
	const studentId = raw.studentId.trim();
	const birthYear = 'year' in birth ? birth.year : null;
	let problem: string | null = null;
	if (!name) problem = 'No name';
	else if (name.length > MAX_NAME) problem = `Name is longer than ${MAX_NAME} characters`;
	else if ('error' in birth) problem = birth.error;
	return { line: raw.line, name, birthYear, studentId, problem };
}

/** Whether a mapping is enough to import: a full name, or a first or last name. */
export const hasName = (m: Mapping) =>
	m.fullName !== null || m.firstName !== null || m.lastName !== null;
