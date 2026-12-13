import data from './cop-2025-2028.json';
import descriptions from './descriptions.json';

export type CopElement = {
	id: string;
	discipline: 'MAG' | 'WAG';
	apparatus: string;
	group: string | null;
	groupName: string | null;
	code: string;
	/** Letter (A–J) for most apparatus, D-score (e.g. "5.40") for vault. */
	value: string | null;
	/** Chalkboard's own short description (descriptions.json), not FIG's wording. */
	description: string;
	/** Gymnasts the element is named after, as listed in the Code. */
	names: string[];
	dance?: boolean;
};

const ownWords = descriptions as Record<string, string>;

export const copMeta = data.meta;
const facts = data.elements as Omit<CopElement, 'description'>[];
export const copElements: CopElement[] = facts.map((e) => {
	const description = ownWords[e.id];
	// Every element needs a description in our own words; fail loudly rather than show none.
	if (!description) throw new Error(`Missing description for ${e.id} in descriptions.json`);
	return { ...e, description };
});

export const copApparatus: Record<'MAG' | 'WAG', string[]> = {
	WAG: ['Vault', 'Uneven Bars', 'Balance Beam', 'Floor Exercise'],
	MAG: ['Floor Exercise', 'Pommel Horse', 'Rings', 'Vault', 'Parallel Bars', 'Horizontal Bar']
};

const byId = new Map(copElements.map((e) => [e.id, e]));
export const getCopElement = (id: string) => byId.get(id);

export { matchEvent, copRef, copRefOf } from '$lib/cop';

export function valueLabel(e: Pick<CopElement, 'apparatus' | 'value'>) {
	if (!e.value) return '';
	return e.apparatus === 'Vault' ? `D-score ${e.value}` : `Value ${e.value}`;
}

/** Name a skill gets when added from the library: our description plus who it's named after. */
export function skillName(e: Pick<CopElement, 'description' | 'names'>) {
	return e.names.length ? `${e.description} (${e.names.join(', ')})` : e.description;
}
