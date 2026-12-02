<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import Streamed from '../Streamed.svelte';
	import TimelineSkeleton from '../skeletons/TimelineSkeleton.svelte';
	import HistoryList from './HistoryList.svelte';
	import type { HistoryPage, TypeFilter } from '$lib/history';

	/** One feed of everything for an athlete, newest first, grouped by day, with filters. */
	let {
		data,
		back
	}: {
		data: {
			area: 'staff' | 'me';
			base: string;
			athlete: { name: string };
			events: { id: string; name: string }[];
			filters: { event: string; type: TypeFilter };
			page: Promise<HistoryPage>;
		};
		back: { href: string; label: string };
	} = $props();

	const typeOptions: { value: TypeFilter; label: string }[] = [
		{ value: 'all', label: 'All' },
		{ value: 'status', label: 'Status changes' },
		{ value: 'note', label: 'Notes' }
	];

	function setFilter(next: { event?: string; type?: TypeFilter }) {
		const f = { ...data.filters, ...next };
		const parts: string[] = [];
		if (f.event) parts.push(`event=${encodeURIComponent(f.event)}`);
		if (f.type !== 'all') parts.push(`type=${f.type}`);
		const qs = parts.join('&');
		goto(qs ? `?${qs}` : `${data.base}/history`, {
			replaceState: true,
			noScroll: true,
			keepFocus: true
		});
	}

	const params = $derived({
		event: data.filters.event || undefined,
		type: data.filters.type === 'all' ? undefined : data.filters.type
	});
	const readOnly = $derived(data.area === 'me');
</script>

<a href={back.href} class="text-sm text-slate-500 hover:text-slate-700">← {back.label}</a>
<h1 class="mt-2 page-title">{readOnly ? 'History' : `${data.athlete.name} · History`}</h1>
<p class="mt-1 muted">
	Every status change and coach note{readOnly ? ` for ${data.athlete.name.split(' ')[0]}` : ''},
	newest first.
</p>

<div class="mt-5 flex flex-wrap items-center gap-3">
	<label class="sr-only" for="event-filter">Event</label>
	<select
		id="event-filter"
		class="input w-auto py-1.5"
		value={data.filters.event}
		onchange={(e) => setFilter({ event: e.currentTarget.value })}
	>
		<option value="">All events</option>
		{#each data.events as ev (ev.id)}<option value={ev.id}>{ev.name}</option>{/each}
	</select>
	<div class="flex flex-wrap gap-2" role="group" aria-label="Entry type">
		{#each typeOptions as t (t.value)}
			<button
				type="button"
				aria-pressed={data.filters.type === t.value}
				class="rounded-full px-3 py-1 text-xs font-medium {data.filters.type === t.value
					? 'bg-slate-900 text-white'
					: 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}"
				onclick={() => setFilter({ type: t.value })}>{t.label}</button
			>
		{/each}
	</div>
</div>

<section class="mt-4 card px-4 py-4 sm:px-5">
	<Streamed promise={data.page}>
		{#snippet skeleton()}
			<TimelineSkeleton rows={8} />
		{/snippet}
		{#snippet children(p)}
			{#key p}
				<HistoryList
					initial={p}
					endpoint="{data.base}/history/entries"
					{params}
					actionUrl={readOnly ? null : `${data.base}/history`}
					showSkill
					skillHref={(id) => `${data.base}/skills/${id}`}
					empty={data.filters.event || data.filters.type !== 'all'
						? 'Nothing matches these filters.'
						: 'No history yet.'}
					onChanged={() => invalidateAll()}
				/>
			{/key}
		{/snippet}
	</Streamed>
</section>
