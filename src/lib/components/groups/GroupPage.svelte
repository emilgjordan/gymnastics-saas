<script lang="ts">
	import { enhance } from '$app/forms';
	import FormError from '$lib/components/FormError.svelte';
	import Streamed from '$lib/components/Streamed.svelte';
	import Bone from '$lib/components/skeletons/Bone.svelte';
	import ListSkeleton from '$lib/components/skeletons/ListSkeleton.svelte';
	import { submit } from '$lib/forms';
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
</script>

<svelte:head><title>{g.name} · {data.gym.name}</title></svelte:head>

<a href="{base}/{isClass ? 'classes' : 'teams'}" class="text-sm text-slate-500 hover:text-slate-700"
	>← {isClass ? 'Classes' : 'Teams'}</a
>
<div class="mt-2 flex flex-wrap items-start justify-between gap-4">
	<div>
		<h1 class="page-title">{g.name}</h1>
		{#if g.description}<p class="mt-1 muted">{g.description}</p>{/if}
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
			Archived on {new Date(g.archivedAt).toLocaleDateString()}. Hidden from lists; the roster below
			is history.
		</p>
		<form
			method="POST"
			action="?/unarchive"
			use:enhance={submit({ success: `${isClass ? 'Class' : 'Team'} restored` })}
		>
			<button class="btn-secondary btn-sm">Restore</button>
		</form>
	</div>
{/if}

{#key g.id}
	<Streamed promise={data.view}>
		{#snippet skeleton()}
			<div class="mt-6 grid gap-6 lg:grid-cols-3">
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
