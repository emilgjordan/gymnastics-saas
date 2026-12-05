<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '$lib/components/Empty.svelte';
	import { submit } from '$lib/forms';
	import { createOptimistic } from '$lib/optimistic.svelte';
	import type { Curriculum } from '$lib/server/athletes';

	let {
		curriculum,
		canEdit,
		tab = $bindable()
	}: { curriculum: Curriculum; canEdit: boolean; tab: 'skills' | 'structure' } = $props();

	// svelte-ignore state_referenced_locally
	let selectedLevel = $state(curriculum.levels[0]?.id ?? '');
	let editingId = $state<string | null>(null);
	let addingProgram = $state(false);

	// Optimistic ordering: group key -> ids in display order
	const order = createOptimistic<string[]>(() => curriculum);
	const ordered = <T extends { id: string }>(key: string, items: T[]) => {
		const ids = order.get(key);
		if (!ids) return items;
		const byId = new Map(items.map((i) => [i.id, i]));
		return ids.map((id) => byId.get(id)).filter((i) => i !== undefined);
	};
	const moveIn = (key: string, ids: string[], id: string) =>
		order.enhance(key, (fd) => {
			const next = [...ids];
			const i = next.indexOf(id);
			const j = fd.get('dir') === 'up' ? i - 1 : i + 1;
			if (i >= 0 && j >= 0 && j < next.length) [next[i], next[j]] = [next[j], next[i]];
			return next;
		});

	// A gym with one program never sees the word "program" (except the owner's add link).
	const programs = $derived(ordered('program', curriculum.programs));
	const multi = $derived(programs.length > 1);
	const levelsOf = (programId: string) =>
		ordered(
			`level:${programId}`,
			curriculum.levels.filter((l) => l.programId === programId)
		);
	const levels = $derived(programs.flatMap((p) => levelsOf(p.id)));
	const events = $derived(ordered('event', curriculum.events));

	// svelte-ignore state_referenced_locally
	let selectedProgram = $state(curriculum.levels[0]?.programId ?? curriculum.programs[0]?.id ?? '');
	const programLevels = $derived(levels.filter((l) => l.programId === selectedProgram));

	$effect(() => {
		if (!programs.some((p) => p.id === selectedProgram)) selectedProgram = programs[0]?.id ?? '';
	});
	$effect(() => {
		if (!programLevels.some((l) => l.id === selectedLevel))
			selectedLevel = programLevels[0]?.id ?? '';
	});

	// One pass over all skills instead of filtering per event on every render.
	const byLevelEvent = $derived.by(() => {
		const m: Record<string, Curriculum['skills']> = {};
		for (const s of curriculum.skills) (m[`${s.levelId}:${s.apparatusId}`] ??= []).push(s);
		return m;
	});
	const countByLevel = $derived.by(() => {
		const m: Record<string, number> = {};
		for (const s of curriculum.skills) m[s.levelId] = (m[s.levelId] ?? 0) + 1;
		return m;
	});

	const keep = (msg: string) =>
		submit({
			success: msg,
			onSuccess: () => (editingId = null)
		});
	const confirmDel = (what: string) => (e: Event) => {
		if (!confirm(`Delete ${what}? Any athlete progress on affected skills will be removed.`))
			e.preventDefault();
	};
</script>

{#snippet orderButtons(kind: string, id: string, groupKey: string, ids: string[])}
	<form method="POST" action="?/move" use:enhance={moveIn(groupKey, ids, id)} class="flex">
		<input type="hidden" name="kind" value={kind} />
		<input type="hidden" name="id" value={id} />
		<button
			name="dir"
			value="up"
			class="rounded px-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
			title="Move up"
			aria-label="Move up"
			disabled={ids[0] === id}>↑</button
		>
		<button
			name="dir"
			value="down"
			class="rounded px-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
			title="Move down"
			aria-label="Move down"
			disabled={ids[ids.length - 1] === id}>↓</button
		>
	</form>
{/snippet}

{#snippet simpleList(
	kind: 'program' | 'level' | 'event',
	title: string,
	items: { id: string; name: string }[],
	placeholder: string,
	programId?: string
)}
	<section class="card">
		<h2 class="border-b border-slate-100 px-4 py-3 font-semibold">{title}</h2>
		<ul class="divide-y divide-slate-100">
			{#each items as it (it.id)}
				<li class="flex items-center gap-2 px-4 py-2">
					{#if editingId === it.id}
						<form
							method="POST"
							action="?/update"
							use:enhance={keep('Renamed')}
							class="flex flex-1 gap-2"
						>
							<input type="hidden" name="kind" value={kind} />
							<input type="hidden" name="id" value={it.id} />
							<input class="input py-1" name="name" value={it.name} required />
							<button class="btn-primary btn-sm">Save</button>
							<button type="button" class="btn-ghost btn-sm" onclick={() => (editingId = null)}
								>Cancel</button
							>
						</form>
					{:else}
						<span class="flex-1 text-sm font-medium">{it.name}</span>
						{#if kind === 'level'}<span class="text-xs text-slate-400"
								>{countByLevel[it.id] ?? 0} skills</span
							>{/if}
						{@render orderButtons(
							kind,
							it.id,
							programId ? `level:${programId}` : kind,
							items.map((i) => i.id)
						)}
						<button
							class="text-xs text-indigo-600 hover:underline"
							onclick={() => (editingId = it.id)}>Rename</button
						>
						<form method="POST" action="?/delete" use:enhance={submit({ success: 'Deleted' })}>
							<input type="hidden" name="kind" value={kind} />
							<input type="hidden" name="id" value={it.id} />
							<button
								class="text-xs text-slate-400 hover:text-red-600"
								onclick={kind === 'program'
									? undefined
									: confirmDel(`${it.name} and all its skills`)}>Delete</button
							>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		{#if !items.length}<p class="px-4 py-3 text-xs text-slate-400">None yet.</p>{/if}
		<form
			method="POST"
			action="?/add"
			use:enhance={submit({ success: 'Added' })}
			class="flex gap-2 border-t border-slate-100 p-3"
		>
			<input type="hidden" name="kind" value={kind} />
			{#if programId}<input type="hidden" name="programId" value={programId} />{/if}
			<input class="input py-1.5" name="name" {placeholder} required />
			<button class="btn-secondary btn-sm">Add</button>
		</form>
	</section>
{/snippet}

{#if tab === 'structure' && canEdit}
	<div class="mt-6 grid gap-6 md:grid-cols-2">
		<div class="space-y-6">
			{#if multi}
				{@render simpleList(
					'program',
					'Programs (in order)',
					programs,
					'e.g. Tumbling, Xcel, Boys'
				)}
				<p class="-mt-3 text-xs text-slate-500">
					A program is one ladder of levels. Each athlete has their own level in every program.
				</p>
			{/if}
			{#each programs as p (p.id)}
				{@render simpleList(
					'level',
					multi ? `${p.name}: levels (in order)` : 'Levels (in order)',
					levelsOf(p.id),
					'e.g. Level 6, Beginner 3',
					p.id
				)}
			{/each}
			{#if !multi}
				{#if addingProgram}
					<form
						method="POST"
						action="?/add"
						use:enhance={submit({
							success: 'Program added',
							onSuccess: () => (addingProgram = false)
						})}
						class="space-y-2 card p-4"
					>
						<input type="hidden" name="kind" value="program" />
						<label class="label" for="new-program">New program</label>
						<p class="text-xs text-slate-500">
							A second ladder of levels, e.g. Tumbling next to your gymnastics levels. Athletes get
							a separate level in each.
						</p>
						<div class="flex gap-2">
							<input
								class="input py-1.5"
								id="new-program"
								name="name"
								required
								placeholder="e.g. Tumbling"
							/>
							<button class="btn-secondary btn-sm">Add</button>
							<button type="button" class="btn-ghost btn-sm" onclick={() => (addingProgram = false)}
								>Cancel</button
							>
						</div>
					</form>
				{:else}
					<button
						class="text-sm text-indigo-600 hover:underline"
						onclick={() => (addingProgram = true)}>+ Add another program (e.g. Tumbling)</button
					>
				{/if}
			{/if}
		</div>
		<div>
			{@render simpleList(
				'event',
				'Events / apparatus',
				events,
				'e.g. Rings, Pommel horse, Tumbling'
			)}
		</div>
	</div>
{:else if levels.length === 0 || events.length === 0}
	<div class="mt-6">
		<Empty title="Set up levels and events first">
			{#if canEdit}<button
					class="text-indigo-600 hover:underline"
					onclick={() => (tab = 'structure')}>Add levels & events</button
				>{:else}Ask a gym owner to set up the curriculum.{/if}
		</Empty>
	</div>
{:else}
	{#if multi}
		<div class="mt-6 inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-sm">
			{#each programs as p (p.id)}
				<button
					class="rounded-md px-3 py-1.5 font-medium {selectedProgram === p.id
						? 'bg-white shadow-sm'
						: 'text-slate-600'}"
					onclick={() => (selectedProgram = p.id)}>{p.name}</button
				>
			{/each}
		</div>
	{/if}
	<div class="mt-6 flex flex-wrap gap-2">
		{#each programLevels as l (l.id)}
			<button
				class="rounded-full px-3.5 py-1.5 text-sm font-medium {selectedLevel === l.id
					? 'bg-indigo-600 text-white'
					: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}"
				onclick={() => (selectedLevel = l.id)}
			>
				{l.name} <span class="opacity-60">· {countByLevel[l.id] ?? 0}</span>
			</button>
		{/each}
	</div>

	{#if !programLevels.length}
		<div class="mt-4">
			<Empty title="No levels here yet">
				{#if canEdit}<button
						class="text-indigo-600 hover:underline"
						onclick={() => (tab = 'structure')}>Add levels</button
					>{:else}Ask a gym owner to add levels.{/if}
			</Empty>
		</div>
	{:else}
		<div class="mt-4 grid gap-4 md:grid-cols-2">
			{#each events as ev (ev.id)}
				{@const groupKey = `${selectedLevel}:${ev.id}`}
				{@const list = ordered(groupKey, byLevelEvent[groupKey] ?? [])}
				<section class="card">
					<h3
						class="border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-sm font-semibold text-slate-700"
					>
						{ev.name}
					</h3>
					<ul class="divide-y divide-slate-100">
						{#each list as s (s.id)}
							<li class="px-4 py-2">
								{#if editingId === s.id}
									<form
										method="POST"
										action="?/update"
										use:enhance={keep('Skill saved')}
										class="space-y-2"
									>
										<input type="hidden" name="kind" value="skill" />
										<input type="hidden" name="id" value={s.id} />
										<input class="input py-1" name="name" value={s.name} required />
										<input
											class="input py-1 text-xs"
											name="description"
											value={s.description ?? ''}
											placeholder="Description / criteria (optional)"
										/>
										<div class="flex gap-2">
											<select class="input py-1 text-xs" name="levelId" value={s.levelId}>
												{#if multi}
													{#each programs as p (p.id)}
														<optgroup label={p.name}>
															{#each levelsOf(p.id) as l (l.id)}<option value={l.id}
																	>{l.name}</option
																>{/each}
														</optgroup>
													{/each}
												{:else}
													{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
												{/if}
											</select>
											<select class="input py-1 text-xs" name="apparatusId" value={s.apparatusId}>
												{#each events as e (e.id)}<option value={e.id}>{e.name}</option>{/each}
											</select>
										</div>
										<div class="flex justify-end gap-2">
											<button
												type="button"
												class="btn-ghost btn-sm"
												onclick={() => (editingId = null)}>Cancel</button
											>
											<button class="btn-primary btn-sm">Save</button>
										</div>
									</form>
								{:else}
									<div class="flex items-center gap-2">
										<div class="min-w-0 flex-1">
											<p class="text-sm font-medium">{s.name}</p>
											{#if s.description}<p class="text-xs text-slate-500">{s.description}</p>{/if}
										</div>
										{#if canEdit}
											{@render orderButtons(
												'skill',
												s.id,
												groupKey,
												list.map((x) => x.id)
											)}
											<button
												class="text-xs text-indigo-600 hover:underline"
												onclick={() => (editingId = s.id)}>Edit</button
											>
											<form
												method="POST"
												action="?/delete"
												use:enhance={submit({ success: 'Skill deleted' })}
											>
												<input type="hidden" name="kind" value="skill" />
												<input type="hidden" name="id" value={s.id} />
												<button
													class="text-xs text-slate-400 hover:text-red-600"
													onclick={confirmDel(`“${s.name}”`)}>Delete</button
												>
											</form>
										{/if}
									</div>
								{/if}
							</li>
						{:else}
							<li class="px-4 py-3 text-xs text-slate-400">
								No {ev.name.toLowerCase()} skills in this level.
							</li>
						{/each}
					</ul>
					{#if canEdit}
						<form
							method="POST"
							action="?/add"
							use:enhance={submit({ success: 'Skill added' })}
							class="flex gap-2 border-t border-slate-100 p-3"
						>
							<input type="hidden" name="kind" value="skill" />
							<input type="hidden" name="levelId" value={selectedLevel} />
							<input type="hidden" name="apparatusId" value={ev.id} />
							<input
								class="input py-1.5"
								name="name"
								placeholder="Add a {ev.name.toLowerCase()} skill…"
								required
							/>
							<button class="btn-secondary btn-sm">Add</button>
						</form>
					{/if}
				</section>
			{/each}
		</div>
	{/if}
{/if}
