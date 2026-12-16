/** How a family login is linked to an athlete, as shown to staff. */
export function relationLabel(relation: 'guardian' | 'self' | null) {
	return relation === 'self' ? 'athlete' : 'parent';
}
