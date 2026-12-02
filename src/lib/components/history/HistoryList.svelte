<script lang="ts">
	import TimelineEntry from './TimelineEntry.svelte';
	import { toast } from '$lib/toast.svelte';
	import { actionMessage, callAction, fetchHistory } from '$lib/historyClient';
	import { dayKey, dayLabel, type HistoryEntry, type HistoryPage } from '$lib/history';

	/**
	 * A newest-first, day-grouped list of history entries with "Load more" and optimistic
	 * note edit/delete. Wrap in `{#key}` when `initial` should replace the list (new filters).
	 * Rendered client-side only (inside `Streamed` or a drawer), so day grouping uses the
	 * viewer's own time zone.
	 */
	let {
		initial,
		endpoint,
		params = {},
		actionUrl = null,
		showSkill = false,
		skillHref,
		paginate = true,
		empty = 'No history yet.',
		onChanged
	}: {
		initial: HistoryPage;
		/** `…/history/entries` endpoint for "Load more" and refreshes. */
		endpoint: string;
		/** Filters sent with every fetch (skill, event, type). */
		params?: Record<string, string | undefined>;
		/** Page URL whose `?/editNote` and `?/deleteNote` actions apply; null = read-only. */
		actionUrl?: string | null;
		showSkill?: boolean;
		skillHref?: (skillId: string) => string;
		paginate?: boolean;
		empty?: string;
		/** Called after a successful change, e.g. to refresh the page underneath. */
		onChanged?: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let entries = $state<HistoryEntry[]>(initial.entries);
	// svelte-ignore state_referenced_locally
	let cursor = $state<string | null>(initial.nextCursor);
	let pending = $state<HistoryEntry[]>([]);
	let loading = $state(false);
	let loadError = $state(false);

	const all = $derived([...pending, ...entries]);
	const groups = $derived.by(() => {
		const out: { key: string; label: string; items: HistoryEntry[] }[] = [];
		for (const e of all) {
			const key = dayKey(e.at);
			const last = out[out.length - 1];
			if (last?.key === key) last.items.push(e);
			else out.push({ key, label: dayLabel(e.at), items: [e] });
		}
		return out;
	});

	async function loadMore() {
		if (!cursor || loading) return;
		loading = true;
		loadError = false;
		try {
			const p = await fetchHistory(endpoint, { ...params, before: cursor });
			const seen = new Set(entries.map((e) => e.id));
			entries.push(...p.entries.filter((e) => !seen.has(e.id)));
			cursor = p.nextCursor;
		} catch {
			loadError = true;
		} finally {
			loading = false;
		}
	}

	/** Re-read the newest page from the server (after a change). Keeps loaded older pages. */
	export async function refresh() {
		try {
			const p = await fetchHistory(endpoint, params);
			const fresh = new Set(p.entries.map((e) => e.id));
			const lastFresh = p.entries[p.entries.length - 1];
			// keep anything older than the refreshed page that the user had already loaded
			const older = lastFresh
				? entries.filter(
						(e) => !fresh.has(e.id) && new Date(e.at).getTime() < new Date(lastFresh.at).getTime()
					)
				: [];
			entries = [...p.entries, ...older];
			if (!older.length) cursor = p.nextCursor;
		} catch {
			// keep what we have; the next change or reload will catch up
		} finally {
			pending = [];
		}
	}

	/** Show entries immediately while they are being saved. */
	export function addPending(items: HistoryEntry[]) {
		pending = [...items, ...pending];
	}
	export function clearPending() {
		pending = [];
	}

	async function save(entry: HistoryEntry, body: string) {
		if (entry.kind !== 'note' || !actionUrl) return;
		const i = entries.findIndex((e) => e.id === entry.id);
		if (i < 0) return;
		const before = entries[i];
		entries[i] = { ...entry, body, editedAt: new Date() };
		const r = await callAction(`${actionUrl}?/editNote`, { id: entry.id, body });
		if (r.type === 'success') {
			toast('Note updated');
			onChanged?.();
		} else {
			const j = entries.findIndex((e) => e.id === entry.id);
			if (j >= 0) entries[j] = before;
			toast(actionMessage(r), 'error');
		}
	}

	async function remove(entry: HistoryEntry) {
		if (entry.kind !== 'note' || !actionUrl) return;
		if (!confirm('Delete this note? This can’t be undone.')) return;
		const i = entries.findIndex((e) => e.id === entry.id);
		if (i < 0) return;
		entries.splice(i, 1);
		const r = await callAction(`${actionUrl}?/deleteNote`, { id: entry.id });
		if (r.type === 'success') {
			toast('Note deleted');
			onChanged?.();
		} else {
			entries.splice(Math.min(i, entries.length), 0, entry);
			toast(actionMessage(r, 'Could not delete that note'), 'error');
		}
	}
</script>

{#if all.length === 0}
	<p class="py-6 text-center muted">{empty}</p>
{:else}
	<div class="space-y-4">
		{#each groups as g (g.key)}
			<section>
				<h3 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">{g.label}</h3>
				<ul class="mt-1 divide-y divide-slate-100">
					{#each g.items as e (e.id)}
						<TimelineEntry
							entry={e}
							{showSkill}
							{skillHref}
							pending={pending.includes(e)}
							onSave={actionUrl ? (body) => save(e, body) : undefined}
							onDelete={actionUrl ? () => remove(e) : undefined}
						/>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
	{#if paginate && cursor}
		<div class="mt-4 text-center">
			<button class="btn-secondary btn-sm" onclick={loadMore} disabled={loading}>
				{loading ? 'Loading…' : loadError ? 'Couldn’t load — try again' : 'Load more'}
			</button>
		</div>
	{/if}
{/if}
