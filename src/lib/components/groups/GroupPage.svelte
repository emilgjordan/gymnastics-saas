<script lang="ts">
	import { enhance } from '$app/forms';
	import FormError from '$lib/components/FormError.svelte';
	import Streamed from '$lib/components/Streamed.svelte';
	import Bone from '$lib/components/skeletons/Bone.svelte';
	import ListSkeleton from '$lib/components/skeletons/ListSkeleton.svelte';
	import { submit } from '$lib/forms';
	import { formatMeeting } from '$lib/schedule';
	import { shortDate } from '$lib/history';
	import { kindPath, restoredMessage } from '$lib/groups';
	import type { loadGroupPage } from '$lib/server/groups';
	import GroupView from './GroupView.svelte';

	type Data = Awaited<ReturnType<typeof loadGroupPage>> & {
		gym: { id: string; name: string };
	};
	let { data, message }: { data: Data; message?: string } = $props();

	const g = $derived(data.group);
	const base = $derived(`/g/${data.gym.id}`);
	const isClass = $derived(g.kind === 'class');
	const word = $derived(isClass ? 'class' : 'team');
	let editing = $state(false);
	// One summary line under the title: level, meeting times, ages.
	const summary = $derived(
		[
			g.levelName ?? (isClass ? null : 'Mixed levels'),
			g.meetings.map(formatMeeting).join(', ') || null,
			g.minAge !== null || g.maxAge !== null ? `Ages ${g.minAge ?? '?'}–${g.maxAge ?? '?'}` : null
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<svelte:head><title>{g.name} · {data.gym.name}</title></svelte:head>

<a href="{base}/{kindPath[g.kind]}" class="text-sm text-slate-500 hover:text-slate-700"
	>← {isClass ? 'Classes' : 'Teams'}</a
>
<div class="mt-2 flex flex-wrap items-start justify-between gap-4">
	<div>
		<h1 class="page-title">{g.name}</h1>
		{#if summary}<p class="mt-1 muted">{summary}</p>{/if}
		{#if g.description}<p class="mt-0.5 text-sm text-slate-600">{g.description}</p>{/if}
	</div>
	{#if !g.archivedAt}
		<button class="btn-secondary" onclick={() => (editing = !editing)}
			>{editing ? 'Close' : `Edit ${word}`}</button
		>
	{/if}
</div>

<FormError {message} />

{#if g.archivedAt}
	<div
		class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700"
	>
		<p>
			Archived on {shortDate(g.archivedAt)}. Hidden from lists; the roster below is history.
			Restoring brings back the athletes who were on it when it was archived.
		</p>
		<form
			method="POST"
			action="?/unarchive"
			use:enhance={submit({
				success: (r) =>
					r.type === 'success'
						? restoredMessage(
								g.kind,
								Number(r.data?.restored) || 0,
								(r.data?.skipped as string[] | undefined) ?? []
							)
						: undefined
			})}
		>
			<button class="btn-secondary btn-sm">Restore</button>
		</form>
	</div>
{/if}

{#key g.id}
	<Streamed promise={data.view}>
		{#snippet skeleton()}
			<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
				<div class="lg:col-span-2"><ListSkeleton rows={6} /></div>
				<ListSkeleton rows={2} />
			</div>
			<div class="mt-8 space-y-2"><Bone class="h-5 w-28" /><Bone class="h-4 w-72" /></div>
			<div class="mt-4 card p-4">
				<div class="grid grid-cols-8 gap-1.5">
					{#each { length: 40 }, i (i)}<Bone class="h-9 rounded" />{/each}
				</div>
			</div>
		{/snippet}
		{#snippet children(v)}
			<GroupView {v} {g} {base} bind:editing />
		{/snippet}
	</Streamed>
{/key}
