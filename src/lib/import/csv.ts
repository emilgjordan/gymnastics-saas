/**
 * Reading a roster export (CSV) in the browser. Client-safe, no dependencies.
 * Handles what spreadsheet programs and enrollment software actually write: a byte-order mark,
 * UTF-8, UTF-16 or Windows-1252 bytes, comma/semicolon/tab delimiters, quoted fields with commas,
 * quotes and line breaks, CRLF or LF line ends, blank rows and title lines above the header.
 */
import { MAX_FILE_BYTES, MAX_ROWS } from './limits';

/** Decode file bytes to text: UTF-16 by BOM, then strict UTF-8, else Windows-1252 (Excel on Windows). */
export function decodeBytes(bytes: Uint8Array): string {
	let text: string;
	if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder('utf-16le').decode(bytes);
	else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = new TextDecoder('utf-16be').decode(bytes);
	else {
		try {
			text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		} catch {
			text = new TextDecoder('windows-1252').decode(bytes);
		}
	}
	return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

const DELIMITERS = [',', ';', '\t'] as const;

/** Pick the delimiter that splits the first lines most consistently (ignoring quoted text). */
export function sniffDelimiter(text: string): string {
	const lines = text
		.slice(0, 20_000)
		.split(/\r\n|\n|\r/)
		.filter((l) => l.trim())
		.slice(0, 10);
	let best: string = ',';
	let bestScore = 0;
	for (const d of DELIMITERS) {
		const counts = lines.map((l) => l.replace(/"[^"]*"/g, '').split(d).length - 1);
		// Lines that contain the delimiter, weighted by how often the most common count repeats.
		const freq = new Map<number, number>();
		for (const c of counts) if (c > 0) freq.set(c, (freq.get(c) ?? 0) + 1);
		const score = Math.max(0, ...freq.values()) * 1000 + counts.reduce((a, b) => a + b, 0);
		if (score > bestScore) [best, bestScore] = [d, score];
	}
	return best;
}

/** RFC 4180 parser. Returns every record, blank ones included, so record numbers match the file. */
export function parseCsv(text: string, delimiter = sniffDelimiter(text)): string[][] {
	const records: string[][] = [];
	let record: string[] = [];
	let field = '';
	let quoted = false;
	let i = 0;
	const n = text.length;
	while (i < n) {
		const c = text[i];
		if (quoted) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i += 2;
					continue;
				}
				quoted = false;
			} else field += c;
			i++;
			continue;
		}
		if (c === '"' && field.trim() === '') {
			field = '';
			quoted = true;
		} else if (c === delimiter) {
			record.push(field);
			field = '';
		} else if (c === '\n' || c === '\r') {
			record.push(field);
			records.push(record);
			record = [];
			field = '';
			if (c === '\r' && text[i + 1] === '\n') i++;
		} else field += c;
		i++;
	}
	if (field !== '' || record.length) {
		record.push(field);
		records.push(record);
	}
	return records;
}

/** A cell as the user sees it: trimmed, with Excel's `="0123"` text wrapper removed. */
export function cleanCell(value: string | undefined): string {
	// Drop control characters (keeping tab and line breaks), which some exports leave in cells.
	const v = [...(value ?? '')]
		.filter((ch) => {
			const c = ch.charCodeAt(0);
			return c === 9 || c === 10 || c === 13 || (c >= 32 && c !== 127);
		})
		.join('')
		.trim();
	const m = /^="(.*)"$/.exec(v);
	return (m ? m[1] : v).trim();
}

export type Table = {
	headers: string[];
	/** Data rows; `line` is the record number in the file (1 = first record), as a spreadsheet shows it. */
	rows: { line: number; cells: string[] }[];
};

export type ReadResult = { ok: true; table: Table } | { ok: false; error: string };

/**
 * Turn file text into a header row and data rows. The header is the first record with at least two
 * non-empty cells (skipping report titles above it), or the first line of a one-column file; blank
 * records are dropped.
 */
export function readTable(text: string): ReadResult {
	const records = parseCsv(text);
	const filled = (r: string[]) => r.filter((c) => cleanCell(c) !== '').length;
	let h = records.findIndex((r) => filled(r) >= 2);
	// A one-column file (e.g. only "Student Name" ticked in the export): its first line is the header.
	if (h < 0 && records.filter((r) => filled(r) > 0).length >= 2)
		h = records.findIndex((r) => filled(r) > 0);
	if (h < 0) {
		return records.some((r) => filled(r) > 0)
			? {
					ok: false,
					error: 'This file needs a header row with column names, e.g. First Name, Last Name.'
				}
			: { ok: false, error: 'This file is empty.' };
	}
	const headers = records[h].map((c, i) => cleanCell(c) || `Column ${i + 1}`);
	const rows: Table['rows'] = [];
	for (let i = h + 1; i < records.length; i++) {
		if (filled(records[i]) === 0) continue;
		rows.push({ line: i + 1, cells: records[i].map(cleanCell) });
	}
	if (!rows.length)
		return { ok: false, error: 'This file has column names but no rows below them.' };
	if (rows.length > MAX_ROWS)
		return {
			ok: false,
			error: `This file has ${rows.length.toLocaleString('en-US')} rows; import at most ${MAX_ROWS.toLocaleString('en-US')} at a time. Split it, or filter the export (by class or program).`
		};
	return { ok: true, table: { headers, rows } };
}

/** Read a File chosen in the browser. */
export async function readFile(file: File): Promise<ReadResult> {
	if (file.size > MAX_FILE_BYTES)
		return {
			ok: false,
			error: `This file is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${MAX_FILE_BYTES / 1024 / 1024} MB. Export fewer columns, or split it.`
		};
	if (/\.(xlsx?|numbers|pdf)$/i.test(file.name))
		return {
			ok: false,
			error:
				'This looks like a spreadsheet or PDF, not a CSV file. Open it in Excel, Numbers or Google Sheets and save or download it as CSV.'
		};
	return readTable(decodeBytes(new Uint8Array(await file.arrayBuffer())));
}
