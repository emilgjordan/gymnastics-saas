import { loadAthleteHistory } from '$lib/server/historyPages';
import type { PageServerLoad } from './$types';

// Read-only: no actions, so any POST here is rejected (405).
export const load: PageServerLoad = (event) => loadAthleteHistory(event, 'me');
