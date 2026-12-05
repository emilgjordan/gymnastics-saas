import { getCurriculum } from '$lib/server/athletes';
import type { LayoutServerLoad } from './$types';

// Lives in a layout (not the page) because it doesn't depend on the URL: switching
// discipline/apparatus tabs reuses it instead of re-querying the curriculum.
// Streamed, so it never blocks navigation; it re-runs after the "add" action.
export const load: LayoutServerLoad = ({ params }) => ({
	libraryCurriculum: getCurriculum(params.gymId).then(({ programs, levels, events, skills }) => {
		// Skill name (lowercased) -> labels of the levels it is already in.
		const label = new Map(levels.map((l) => [l.id, l.label]));
		const inCurriculum: Record<string, string[]> = {};
		for (const s of skills) (inCurriculum[s.name.toLowerCase()] ??= []).push(label.get(s.levelId)!);
		return { programs, levels, events, inCurriculum };
	})
});
