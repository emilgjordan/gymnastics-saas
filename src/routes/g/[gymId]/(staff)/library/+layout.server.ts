import { copRefOf } from '$lib/cop';
import { getCurriculum } from '$lib/server/athletes';
import type { LayoutServerLoad } from './$types';

// Lives in a layout (not the page) because it doesn't depend on the URL: switching
// discipline/apparatus tabs reuses it instead of re-querying the curriculum.
// Streamed, so it never blocks navigation; it re-runs after the "add" action.
export const load: LayoutServerLoad = ({ params }) => ({
	libraryCurriculum: getCurriculum(params.gymId).then(({ programs, levels, events, skills }) => {
		// FIG reference of each library skill (e.g. "FIG WAG Vault 3.20") -> labels of the levels
		// it is already in. Matching on the reference, not the name, keeps renamed skills matched.
		const label = new Map(levels.map((l) => [l.id, l.label]));
		const inCurriculum: Record<string, string[]> = {};
		for (const s of skills) {
			const ref = copRefOf(s.description);
			if (ref) (inCurriculum[ref] ??= []).push(label.get(s.levelId)!);
		}
		return { programs, levels, events, inCurriculum };
	})
});
