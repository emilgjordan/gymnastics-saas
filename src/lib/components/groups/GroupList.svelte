<script lang="ts">
	import { enhance } from '$app/forms';
	import FormError from '$lib/components/FormError.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import Streamed from '$lib/components/Streamed.svelte';
	import Bone from '$lib/components/skeletons/Bone.svelte';
	import { submit } from '$lib/forms';
	import type { loadGroupList } from '$lib/server/groups';
	import GroupCard from './GroupCard.svelte';
	import GroupFields from './GroupFields.svelte';
	import { byNextMeeting } from '$lib/schedule';
	import { kindPath } from '$lib/groups';
	import { onMount } from 'svelte';

	type Data = ReturnType<typeof loadGroupList> & {
		gym: { id: string; name: string; timeZone: string | null };
		memberId: string;
	};
	let { kind, data, message }: { kind: 'team' | 'class'; data: Data; message?: string } = $props();

	let showAdd = $state(false);
	const base = $derived(`/g/${data.gym.id}`);
	const path = $derived(kindPath[kind]);
	const title = $derived(kind === 'class' ? 'Classes' : 'Teams');
	const word = $derived(kind === 'class' ? 'class' : 'team');
	const plural = $derived(kind === 'class' ? 'classes' : 'teams');
	// "My classes" are ordered by the gym's clock (the viewer's if the gym has no time zone), read
	// once the page is in the browser.
	let now = $state<Date | null>(null);
	onMount(() => (now = new Date()));
</script>

<svelte:head><title>{title} · {data.gym.name}</title></svelte:head>

<div class="flex flex-wrap items-end justify-between gap-4">
	<div>
		<h1 class="page-title">{data.archived ? `Archived ${plural}` : title}</h1>
		<p class="mt-1 muted">
			{#if data.archived}
				Hidden from lists. Their rosters are kept as history.
			{:else if kind === 'class'}
				Weekly classes with a level, meeting times and coaches — e.g. “Tue 4pm Beginner 1”.
			{:else}
				Stable groups of athletes and coaches — e.g. “Girls Level 3” or “Boys Rec”.
			{/if}
		</p>
	</div>
	<div class="flex items-center gap-3">
		<a
			href={data.archived ? `${base}/${path}` : `${base}/${path}?archived=1`}
			class="text-sm text-slate-500 hover:text-slate-700"
			>{data.archived ? `← Active ${plural}` : 'Archived'}</a
		>
		{#if !data.archived}
			<button class="btn-primary" onclick={() => (showAdd = !showAdd)}
				>{showAdd ? 'Close' : `New ${word}`}</button
			>
		{/if}
	</div>
</div>

{#if showAdd}
	<Streamed promise={data.list}>
		{#snippet skeleton()}
			<div class="mt-6 card p-5"><Bone class="h-32 w-full" /></div>
		{/snippet}
		{#snippet children(l)}
			<form
				method="POST"
				action="?/create"
				use:enhance={submit({ reset: false })}
				class="mt-6 grid gap-4 card p-5 sm:grid-cols-2"
			>
				<div class="sm:col-span-2"><FormError {message} /></div>
				<GroupFields
					{kind}
					programs={l.curriculum.programs}
					levels={l.curriculum.levels}
					coaches={l.coaches}
					myMemberId={data.memberId}
				/>
				<div class="flex items-end justify-end sm:col-span-2">
					<button class="btn-primary">Create {word}</button>
				</div>
			</form>
		{/snippet}
	</Streamed>
{/if}

<div class="mt-6">
	<Streamed promise={data.list}>
		{#snippet skeleton()}
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each { length: 6 }, i (i)}
					<div class="space-y-2 card p-5">
						<Bone class="h-5 w-32" />
						<Bone class="h-3.5 w-24" />
						<div class="pt-3"><Bone class="h-3.5 w-40" /></div>
						<Bone class="h-3 w-28" />
						<div class="pt-3"><Bone class="h-1.5 w-full" /></div>
					</div>
				{/each}
			</div>
		{/snippet}
		{#snippet children(l)}
			{@const mine = now
				? byNextMeeting(
						l.groups.filter((g) => g.mine),
						data.gym.timeZone,
						now
					)
				: l.groups.filter((g) => g.mine)}
			{@const multi = l.curriculum.programs.length > 1}
			{#if l.groups.length === 0}
				<Empty title={data.archived ? `No archived ${plural}` : `No ${plural} yet`}>
					{#if !data.archived}{kind === 'class'
							? 'Create a class to give it a level, meeting times, coaches and athletes.'
							: 'Create a team to group athletes and assign coaches.'}{/if}
				</Empty>
			{:else}
				{#if kind === 'class' && !data.archived && mine.length}
					<h2 class="mb-3 font-semibold">My classes</h2>
					<div class="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{#each mine as g (g.id)}<GroupCard
								timeZone={data.gym.timeZone}
								{g}
								href="{base}/{path}/{g.id}"
							/>{/each}
					</div>
					<h2 class="mb-3 font-semibold">All classes</h2>
				{/if}
				{#if kind === 'class' && multi}
					{#each l.curriculum.programs as p (p.id)}
						{@const gs = l.groups.filter((g) => g.programId === p.id)}
						{#if gs.length}
							<h3 class="mt-6 mb-3 text-sm font-semibold text-slate-500">{p.name}</h3>
							<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{#each gs as g (g.id)}<GroupCard
										timeZone={data.gym.timeZone}
										{g}
										href="{base}/{path}/{g.id}"
										showProgram={false}
									/>{/each}
							</div>
						{/if}
					{/each}
					{@const rest = l.groups.filter((g) => !g.programId)}
					{#if rest.length}
						<h3 class="mt-6 mb-3 text-sm font-semibold text-slate-500">No level</h3>
						<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
							{#each rest as g (g.id)}<GroupCard
									timeZone={data.gym.timeZone}
									{g}
									href="{base}/{path}/{g.id}"
								/>{/each}
						</div>
					{/if}
				{:else}
					<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{#each l.groups as g (g.id)}<GroupCard
								timeZone={data.gym.timeZone}
								{g}
								href="{base}/{path}/{g.id}"
							/>{/each}
					</div>
				{/if}
			{/if}
		{/snippet}
	</Streamed>
</div>
