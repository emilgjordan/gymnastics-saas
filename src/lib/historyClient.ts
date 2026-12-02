import { deserialize } from '$app/forms';
import type { ActionResult } from '@sveltejs/kit';
import type { HistoryPage } from './history';

/** POST to a SvelteKit form action from script (e.g. inside a drawer on another page). */
export async function callAction(url: string, data: Record<string, string>): Promise<ActionResult> {
	const body = new FormData();
	for (const [k, v] of Object.entries(data)) body.set(k, v);
	try {
		const res = await fetch(url, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		return deserialize(await res.text());
	} catch {
		return { type: 'error', error: { message: 'Network error — check your connection' } };
	}
}

export function actionMessage(r: ActionResult, fallback = 'Could not save that change') {
	if (r.type === 'failure') return String(r.data?.message ?? fallback);
	if (r.type === 'error') return String((r.error as { message?: string })?.message ?? fallback);
	return fallback;
}

/** Fetch a page of history from an `…/history/entries` endpoint. */
export async function fetchHistory(
	endpoint: string,
	params: Record<string, string | null | undefined> = {}
): Promise<HistoryPage> {
	const url = new URL(endpoint, location.origin);
	for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
	const res = await fetch(url);
	if (!res.ok) throw new Error(res.status === 404 ? 'Not found' : 'Could not load history');
	return res.json();
}
