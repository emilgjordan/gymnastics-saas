<script lang="ts">
	import { onMount } from 'svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import { formatMeeting, meetsToday } from '$lib/schedule';
	import type { GroupSummary } from '$lib/server/groups';

	let {
		g,
		href,
		showProgram = true
	}: {
		g: GroupSummary;
		href: string;
		/** False when the list already groups cards under a program heading. */
		showProgram?: boolean;
	} = $props();

	// "Today" is the viewer's own day, so it is worked out in the browser, not on the server.
	let now = $state<Date | null>(null);
	onMount(() => (now = new Date()));
	const today = $derived(now ? meetsToday(g.meetings, now) : false);
	const levelText = $derived(
		(showProgram ? g.levelLabel : g.levelName) ?? (g.kind === 'team' ? 'Mixed levels' : 'No level')
	);
</script>

<a {href} class="block card p-5 hover:border-indigo-300">
	<div class="flex items-start justify-between gap-2">
		<h2 class="font-semibold">{g.name}</h2>
		<div class="flex shrink-0 gap-1">
			{#if today && !g.archivedAt}<span
					class="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase"
					>Today</span
				>{/if}
			{#if g.mine}<span
					class="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 uppercase"
					>{g.kind === 'class' ? 'My class' : 'My team'}</span
				>{/if}
		</div>
	</div>
	<p class="muted">
		{levelText}{g.minAge !== null || g.maxAge !== null
			? ` · ages ${g.minAge ?? '?'}–${g.maxAge ?? '?'}`
			: ''}
	</p>
	{#if g.meetings.length}
		<p class="mt-1 text-xs text-slate-600">{g.meetings.map(formatMeeting).join(', ')}</p>
	{/if}
	{#if g.description}<p class="mt-1 text-xs text-slate-500">{g.description}</p>{/if}
	<p class="mt-3 text-sm text-slate-600">
		{g.athleteCount
			? `${g.athleteCount} athlete${g.athleteCount === 1 ? '' : 's'}`
			: 'No athletes yet'}{g.ready ? ` · ${g.ready} ready to move up` : ''}
	</p>
	<p class="text-xs text-slate-500">
		{g.coaches.length ? `Coaches: ${g.coaches.join(', ')}` : 'No coach assigned'}
	</p>
	{#if !g.archivedAt && g.athleteCount}
		<div class="mt-4"><ProgressBar size="sm" mastered={g.avg} total={100} /></div>
		<p class="mt-1 text-xs text-slate-500">Avg. {g.avg}% of level</p>
	{/if}
</a>
