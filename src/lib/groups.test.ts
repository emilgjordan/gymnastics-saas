import { describe, expect, it } from 'vitest';
import { pastOnly, restoredMessage } from './groups';

describe('restoredMessage', () => {
	it('says how many athletes came back', () => {
		expect(restoredMessage('class', 12)).toBe('Class restored with 12 athletes');
		expect(restoredMessage('team', 1)).toBe('Team restored with 1 athlete');
		expect(restoredMessage('class', 0)).toBe('Class restored with 0 athletes');
	});

	it('names athletes left out because they are in another class', () => {
		expect(restoredMessage('class', 9, ['Ava R', 'Emma J'])).toBe(
			'Class restored with 9 athletes. Not re-added, already in another class: Ava R, Emma J'
		);
	});

	it('names at most three, then counts the rest', () => {
		expect(restoredMessage('class', 2, ['A', 'B', 'C', 'D', 'E'])).toBe(
			'Class restored with 2 athletes. Not re-added, already in another class: A, B, C and 2 more'
		);
	});
});

describe('pastOnly', () => {
	const row = (id: string, joinedOn: string, leftOn: string | null) => ({ id, joinedOn, leftOn });

	it('leaves out anyone who is current again', () => {
		const rows = [row('ann', '2026-09-01', '2026-12-01'), row('ann', '2026-12-01', null)];
		expect(pastOnly(rows, (r) => r.id)).toEqual([]);
	});

	it('shows each past member once, with their latest stint, in the given order', () => {
		const rows = [
			row('bo', '2026-01-05', '2026-03-01'),
			row('cy', '2026-02-01', '2026-06-30'),
			row('bo', '2026-04-01', '2026-11-20'),
			row('di', '2026-02-01', null)
		];
		expect(pastOnly(rows, (r) => r.id)).toEqual([
			row('cy', '2026-02-01', '2026-06-30'),
			row('bo', '2026-04-01', '2026-11-20')
		]);
	});
});
