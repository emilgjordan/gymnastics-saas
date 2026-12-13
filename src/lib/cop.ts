// Client-safe Code of Points helpers (the element data itself stays server-side).

/** Find the gym event that best matches a Code of Points apparatus. */
export function matchEvent<T extends { name: string }>(events: T[], apparatus: string) {
	const patterns: Record<string, RegExp> = {
		'Floor Exercise': /floor/i,
		'Balance Beam': /beam/i,
		'Uneven Bars': /uneven|^bars$/i,
		Vault: /vault/i,
		'Pommel Horse': /pommel/i,
		Rings: /ring/i,
		'Parallel Bars': /parallel|p-?bars/i,
		'Horizontal Bar': /horizontal|high bar/i
	};
	const re = patterns[apparatus];
	return (re && events.find((e) => re.test(e.name))) || null;
}

/**
 * The reference line a library skill carries in its description, e.g. "FIG WAG Vault 3.20".
 * It identifies the element whatever the skill is called, so renamed skills and skills added
 * before the descriptions were rewritten still count as "in curriculum".
 */
export function copRef(e: { discipline: string; apparatus: string; code: string }) {
	return `FIG ${e.discipline} ${e.apparatus} ${e.code}`;
}

/** Reads the reference back out of a library skill's description ("FIG … · Value C"). */
export function copRefOf(description: string | null) {
	const m = description?.match(/^(FIG (?:MAG|WAG) .+?) · /);
	return m ? m[1] : null;
}
