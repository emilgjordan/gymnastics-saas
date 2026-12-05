<script lang="ts">
	import { weekdays, type Meeting } from '$lib/schedule';
	import LevelSelect from './LevelSelect.svelte';

	/** Form fields shared by "new team/class" and "edit team/class". */
	let {
		kind,
		programs,
		levels,
		values,
		coaches,
		myMemberId
	}: {
		kind: 'team' | 'class';
		programs: { id: string; name: string }[];
		levels: { id: string; name: string; programId: string }[];
		values?: {
			name: string;
			description: string | null;
			levelId: string | null;
			minAge: number | null;
			maxAge: number | null;
			meetings: Meeting[];
		};
		/** Coach checkboxes (create form only). */
		coaches?: { memberId: string; name: string }[];
		myMemberId?: string;
	} = $props();

	const word = $derived(kind === 'class' ? 'Class' : 'Team');
	// svelte-ignore state_referenced_locally
	let levelId = $state(values?.levelId ?? '');
	// svelte-ignore state_referenced_locally
	let rows = $state(
		(values?.meetings.length
			? values.meetings
			: kind === 'class'
				? [{ weekday: 1, startTime: '16:00', durationMinutes: 60 }]
				: []
		).map((m) => ({ ...m, startTime: m.startTime.slice(0, 5) }))
	);
</script>

<div>
	<label class="label" for="g-name">{word} name</label>
	<input
		class="input"
		id="g-name"
		name="name"
		value={values?.name ?? ''}
		required
		placeholder={kind === 'class' ? 'Tue 4pm Beginner 1' : 'Girls Level 3'}
	/>
</div>
<div>
	<label class="label" for="g-level"
		>Level {#if kind === 'team'}<span class="font-normal text-slate-400">(optional)</span
			>{/if}</label
	>
	<LevelSelect
		{programs}
		{levels}
		id="g-level"
		bind:value={levelId}
		none={kind === 'team' ? 'Mixed levels' : 'Pick a level'}
		required={kind === 'class'}
	/>
	<p class="mt-1 text-xs text-slate-500">
		{kind === 'class'
			? 'The skills this class works on. Kids keep their own level.'
			: 'Sets the default skill grid. Leave it mixed if the team spans levels.'}
	</p>
</div>
<div class="sm:col-span-2">
	<label class="label" for="g-desc"
		>Description <span class="font-normal text-slate-400">(optional)</span></label
	>
	<input class="input" id="g-desc" name="description" value={values?.description ?? ''} />
</div>

<fieldset class="sm:col-span-2">
	<legend class="label">Meeting times</legend>
	<div class="space-y-2">
		{#each rows as r, i (i)}
			<div class="flex flex-wrap items-center gap-2">
				<select class="input w-auto py-1.5" name="weekday" bind:value={r.weekday} aria-label="Day">
					{#each weekdays as d (d.n)}<option value={d.n}>{d.long}</option>{/each}
				</select>
				<input
					class="input w-auto py-1.5"
					type="time"
					name="startTime"
					bind:value={r.startTime}
					required
					aria-label="Start time"
				/>
				<input
					class="input w-20 py-1.5"
					type="number"
					name="duration"
					min="5"
					max="600"
					step="5"
					bind:value={r.durationMinutes}
					required
					aria-label="Length in minutes"
				/>
				<span class="text-xs text-slate-500">min</span>
				<button
					type="button"
					class="text-xs text-slate-400 hover:text-red-600"
					onclick={() => rows.splice(i, 1)}>Remove</button
				>
			</div>
		{/each}
	</div>
	<button
		type="button"
		class="mt-2 text-sm text-indigo-600 hover:underline"
		onclick={() =>
			rows.push({
				weekday: rows.at(-1)?.weekday ?? 1,
				startTime: rows.at(-1)?.startTime ?? '16:00',
				durationMinutes: rows.at(-1)?.durationMinutes ?? 60
			})}>+ Add a meeting time</button
	>
</fieldset>

<div class="flex items-end gap-3">
	<div>
		<label class="label" for="g-min"
			>Ages <span class="font-normal text-slate-400">(optional)</span></label
		>
		<input
			class="input w-20"
			id="g-min"
			name="minAge"
			type="number"
			min="0"
			max="99"
			placeholder="from"
			value={values?.minAge ?? ''}
		/>
	</div>
	<span class="pb-2 text-slate-400">–</span>
	<input
		class="input w-20"
		name="maxAge"
		type="number"
		min="0"
		max="99"
		placeholder="to"
		aria-label="Maximum age"
		value={values?.maxAge ?? ''}
	/>
</div>

{#if coaches?.length}
	<fieldset>
		<legend class="label">Coaches</legend>
		<div class="flex flex-wrap gap-x-4 gap-y-1">
			{#each coaches as c (c.memberId)}
				<label class="flex items-center gap-2 text-sm text-slate-700">
					<input
						type="checkbox"
						name="coachIds"
						value={c.memberId}
						checked={c.memberId === myMemberId}
						class="rounded border-slate-300 text-indigo-600"
					/>{c.name}
				</label>
			{/each}
		</div>
	</fieldset>
{/if}
