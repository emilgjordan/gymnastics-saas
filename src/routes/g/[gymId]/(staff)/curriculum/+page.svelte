<script lang="ts">
	import FormError from '$lib/components/FormError.svelte';
	import Streamed from '$lib/components/Streamed.svelte';
	import SkillBoardSkeleton from '$lib/components/skeletons/SkillBoardSkeleton.svelte';
	import CurriculumView from './CurriculumView.svelte';

	let { data, form } = $props();
	const canEdit = $derived(data.role === 'owner');
	let eventsOpen = $state(false);
	let addingProgram = $state(false);
</script>

<svelte:head><title>Curriculum · {data.gym.name}</title></svelte:head>

<div class="flex flex-wrap items-end justify-between gap-4">
	<div>
		<h1 class="page-title">Curriculum</h1>
		<p class="mt-1 muted">
			The levels, events and skills your athletes work through. Need elite skills? Browse the
			<a href="/g/{data.gym.id}/library" class="text-indigo-600 hover:underline"
				>FIG skill library</a
			>.
			{#if !canEdit}Only gym owners can edit the curriculum.{/if}
		</p>
	</div>
	{#if canEdit}
		<div class="flex gap-2">
			<Streamed promise={data.curriculum}>
				{#snippet skeleton()}{/snippet}
				{#snippet children(c)}
					{#if c.programs.length === 1 && !addingProgram}
						<button
							class="btn-ghost"
							title="Add a second ladder of levels, e.g. Tumbling"
							onclick={() => (addingProgram = true)}>+ Program</button
						>
					{/if}
				{/snippet}
			</Streamed>
			<button class="btn-secondary" onclick={() => (eventsOpen = true)}>Manage events</button>
		</div>
	{/if}
</div>

<FormError message={form?.message} />

<Streamed promise={data.curriculum}>
	{#snippet skeleton()}
		<div class="mt-6"><SkillBoardSkeleton pills="chips" /></div>
	{/snippet}
	{#snippet children(curriculum)}
		<CurriculumView {curriculum} {canEdit} bind:eventsOpen bind:addingProgram />
	{/snippet}
</Streamed>
