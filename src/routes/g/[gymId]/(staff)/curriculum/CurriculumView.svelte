<script lang="ts">
	import { enhance } from '$app/forms';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import Drawer from '$lib/components/Drawer.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import Menu from '$lib/components/Menu.svelte';
	import LevelSelect from '$lib/components/groups/LevelSelect.svelte';
	import { submit } from '$lib/forms';
	import { createOptimistic } from '$lib/optimistic.svelte';
	import type { Curriculum } from '$lib/server/athletes';
	import type { ActionResult } from '@sveltejs/kit';

	/**
	 * Curriculum page: program tabs on top (only with 2+ programs), the selected program's level
	 * ladder on the left, and the selected level's skills by event on the right. Events are
	 * shared by every program and edited in a side sheet. Owners edit; coaches read.
	 * Program and level are kept in the URL (?p=…&l=…).
	 */
	let {
		curriculum,
		canEdit,
		eventsOpen = $bindable(false),
		addingProgram = $bindable(false)
	}: {
		curriculum: Curriculum;
		canEdit: boolean;
		eventsOpen: boolean;
		addingProgram: boolean;
	} = $props();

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

	// A gym with one program never sees the word "program" (except the owner's add button).
	const programs = $derived(ordered('program', curriculum.programs));
	const multi = $derived(programs.length > 1);
	const levelsOf = (programId: string) =>
		ordered(
			`level:${programId}`,
			curriculum.levels.filter((l) => l.programId === programId)
		);
	const allLevels = $derived(programs.flatMap((p) => levelsOf(p.id)));
	const events = $derived(ordered('event', curriculum.events));

	// Selection: from the URL first, falling back to the first program / level.
	let programChoice = $state(page.url.searchParams.get('p') ?? '');
	let levelChoice = $state(page.url.searchParams.get('l') ?? '');
	const programId = $derived(
		programs.some((p) => p.id === programChoice)
			? programChoice
			: (allLevels.find((l) => l.id === levelChoice)?.programId ?? programs[0]?.id ?? '')
	);
	const program = $derived(programs.find((p) => p.id === programId));
	const programLevels = $derived(levelsOf(programId));
	const levelId = $derived(
		programLevels.some((l) => l.id === levelChoice) ? levelChoice : (programLevels[0]?.id ?? '')
	);
	const level = $derived(programLevels.find((l) => l.id === levelId));

	function syncUrl() {
		const u = new URL(page.url);
		if (multi) u.searchParams.set('p', programId);
		else u.searchParams.delete('p');
		if (levelId) u.searchParams.set('l', levelId);
		else u.searchParams.delete('l');
		if (u.search !== page.url.search) replaceState(u, page.state);
	}
	function pickProgram(id: string) {
		programChoice = id;
		levelChoice = '';
		editingId = null;
		syncUrl();
	}
	function pickLevel(id: string) {
		levelChoice = id;
		editingId = null;
		syncUrl();
	}

	let editLevels = $state(false);
	let editSkills = $state(false);
	let editingId = $state<string | null>(null);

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
	const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

	const added = (r: ActionResult) =>
		r.type === 'success' && typeof r.data?.added === 'string' ? r.data.added : null;
	const keep = (msg: string) => submit({ success: msg, onSuccess: () => (editingId = null) });
	const confirmDel = (what: string) => (e: Event) => {
		if (!confirm(`Delete ${what}? Any athlete progress on affected skills will be removed.`))
			e.preventDefault();
	};
</script>

{#snippet moveForm(kind: string, id: string, groupKey: string, ids: string[])}
	<form method="POST" action="?/move" use:enhance={moveIn(groupKey, ids, id)} class="flex">
		<input type="hidden" name="kind" value={kind} />
		<input type="hidden" name="id" value={id} />
		<button
			name="dir"
			value="up"
			class="grid size-8 place-items-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
			title="Move up"
			aria-label="Move up"
			disabled={ids[0] === id}>↑</button
		>
		<button
			name="dir"
			value="down"
			class="grid size-8 place-items-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
			title="Move down"
			aria-label="Move down"
			disabled={ids[ids.length - 1] === id}>↓</button
		>
	</form>
{/snippet}

{#snippet renameForm(kind: string, id: string, name: string)}
	<form method="POST" action="?/update" use:enhance={keep('Renamed')} class="flex flex-1 gap-2">
		<input type="hidden" name="kind" value={kind} />
		<input type="hidden" name="id" value={id} />
		<!-- svelte-ignore a11y_autofocus -->
		<input class="input py-1" name="name" value={name} required autofocus aria-label="Name" />
		<button class="btn-primary btn-sm">Save</button>
		<button type="button" class="btn-ghost btn-sm" onclick={() => (editingId = null)}>Cancel</button
		>
	</form>
{/snippet}

{#snippet deleteButton(kind: string, id: string, what: string)}
	<form method="POST" action="?/delete" use:enhance={submit({ success: 'Deleted' })}>
		<input type="hidden" name="kind" value={kind} />
		<input type="hidden" name="id" value={id} />
		<button
			class="rounded px-2 py-1.5 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600"
			onclick={confirmDel(what)}>Delete</button
		>
	</form>
{/snippet}

<!-- Programs: tabs (a select on phones) with the active program's menu. -->
{#if multi}
	<div class="mt-6 flex items-center gap-2">
		<select
			class="input sm:hidden"
			value={programId}
			onchange={(e) => pickProgram(e.currentTarget.value)}
			aria-label="Program"
		>
			{#each programs as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
		</select>
		<div
			class="hidden flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-sm sm:inline-flex"
			role="tablist"
			aria-label="Programs"
		>
			{#each programs as p (p.id)}
				<button
					role="tab"
					aria-selected={programId === p.id}
					class="rounded-md px-3 py-1.5 font-medium {programId === p.id
						? 'bg-white shadow-sm'
						: 'text-slate-600 hover:text-slate-900'}"
					onclick={() => pickProgram(p.id)}>{p.name}</button
				>
			{/each}
		</div>
		{#if canEdit && program}
			{@const ids = programs.map((p) => p.id)}
			<Menu label="{program.name} options">
				<button class="menu-item" onclick={() => (editingId = program.id)}>Rename</button>
				<form method="POST" action="?/move" use:enhance={moveIn('program', ids, program.id)}>
					<input type="hidden" name="kind" value="program" />
					<input type="hidden" name="id" value={program.id} />
					<button class="menu-item" name="dir" value="up" disabled={ids[0] === program.id}
						>Move left</button
					>
					<button
						class="menu-item"
						name="dir"
						value="down"
						disabled={ids[ids.length - 1] === program.id}>Move right</button
					>
				</form>
				<form method="POST" action="?/delete" use:enhance={submit({ success: 'Program deleted' })}>
					<input type="hidden" name="kind" value="program" />
					<input type="hidden" name="id" value={program.id} />
					<button
						class="menu-item text-red-600"
						disabled={programLevels.length > 0}
						title={programLevels.length ? 'Delete its levels first' : undefined}
						onclick={(e) => {
							if (!confirm(`Delete the program ${program.name}?`)) e.preventDefault();
						}}>Delete program</button
					>
				</form>
			</Menu>
			<button class="btn-ghost shrink-0 btn-sm" onclick={() => (addingProgram = true)}
				>+ Program</button
			>
		{/if}
	</div>
	{#if canEdit && program && editingId === program.id}
		<div class="mt-3 max-w-md">{@render renameForm('program', program.id, program.name)}</div>
	{/if}
{/if}

{#if canEdit && addingProgram}
	<form
		method="POST"
		action="?/add"
		use:enhance={submit({
			success: 'Program added',
			onSuccess: (r) => {
				addingProgram = false;
				const id = added(r);
				if (id) pickProgram(id);
			}
		})}
		class="mt-4 max-w-lg space-y-2 card p-4"
	>
		<input type="hidden" name="kind" value="program" />
		<label class="label" for="new-program">New program</label>
		<p class="text-xs text-slate-500">
			A program is its own ladder of levels, e.g. Tumbling next to your gymnastics levels. Each
			athlete gets a separate level in every program.
		</p>
		<div class="flex gap-2">
			<!-- svelte-ignore a11y_autofocus -->
			<input
				class="input py-1.5"
				id="new-program"
				name="name"
				required
				autofocus
				placeholder="e.g. Tumbling"
			/>
			<button class="btn-primary btn-sm">Add</button>
			<button type="button" class="btn-ghost btn-sm" onclick={() => (addingProgram = false)}
				>Cancel</button
			>
		</div>
	</form>
{/if}

<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
	<!-- Level ladder -->
	<div class="min-w-0">
		{#if !editLevels && programLevels.length}
			<!-- Phones and tablets: a row of chips instead of the list. -->
			<div class="-mx-1 -mt-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2 lg:hidden">
				{#each programLevels as l (l.id)}
					<button
						class="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap {levelId ===
						l.id
							? 'bg-indigo-600 text-white'
							: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}"
						onclick={() => pickLevel(l.id)}
					>
						{l.name} <span class="opacity-60">· {countByLevel[l.id] ?? 0}</span>
					</button>
				{/each}
			</div>
			{#if canEdit}
				<button
					class="mt-1 text-xs text-indigo-600 hover:underline lg:hidden"
					onclick={() => (editLevels = true)}>Edit levels</button
				>
			{/if}
		{/if}

		<section
			class="card lg:sticky lg:top-6 {editLevels || !programLevels.length ? '' : 'hidden lg:block'}"
		>
			<div class="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
				<h2 class="text-sm font-semibold">Levels</h2>
				{#if canEdit && programLevels.length}
					<button
						class="text-xs font-medium text-indigo-600 hover:underline"
						onclick={() => {
							editLevels = !editLevels;
							editingId = null;
						}}>{editLevels ? 'Done' : 'Edit'}</button
					>
				{/if}
			</div>
			<ul class="divide-y divide-slate-100">
				{#each programLevels as l (l.id)}
					<li>
						{#if editingId === l.id}
							<div class="flex p-2">{@render renameForm('level', l.id, l.name)}</div>
						{:else if editLevels}
							<div class="flex items-center gap-1 py-1 pr-1 pl-4 text-sm">
								<span class="min-w-0 flex-1 font-medium break-words">{l.name}</span>
								{@render moveForm(
									'level',
									l.id,
									`level:${programId}`,
									programLevels.map((x) => x.id)
								)}
								<Menu label="{l.name} options">
									<button class="menu-item" onclick={() => (editingId = l.id)}>Rename</button>
									<form
										method="POST"
										action="?/delete"
										use:enhance={submit({ success: 'Deleted' })}
									>
										<input type="hidden" name="kind" value="level" />
										<input type="hidden" name="id" value={l.id} />
										<button
											class="menu-item text-red-600"
											onclick={confirmDel(
												`${l.name} and its ${plural(countByLevel[l.id] ?? 0, 'skill')}`
											)}>Delete level</button
										>
									</form>
								</Menu>
							</div>
						{:else}
							<button
								class="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm {levelId ===
								l.id
									? 'bg-indigo-50 font-semibold text-indigo-700'
									: 'text-slate-700 hover:bg-slate-50'}"
								aria-current={levelId === l.id ? 'true' : undefined}
								onclick={() => pickLevel(l.id)}
							>
								<span class="min-w-0 truncate">{l.name}</span>
								<span class="text-xs font-normal text-slate-400">{countByLevel[l.id] ?? 0}</span>
							</button>
						{/if}
					</li>
				{:else}
					<li class="px-4 py-3 text-sm text-slate-500">
						No levels yet{canEdit ? '.' : '. Ask a gym owner to add some.'}
					</li>
				{/each}
			</ul>
			{#if canEdit && (editLevels || !programLevels.length)}
				<form
					method="POST"
					action="?/add"
					use:enhance={submit({
						success: 'Level added',
						onSuccess: (r) => {
							const id = added(r);
							if (id) pickLevel(id);
						}
					})}
					class="flex gap-2 border-t border-slate-100 p-3"
				>
					<input type="hidden" name="kind" value="level" />
					<input type="hidden" name="programId" value={programId} />
					<input class="input py-1.5" name="name" placeholder="Add a level" required />
					<button class="btn-secondary btn-sm">Add</button>
				</form>
			{/if}
		</section>
	</div>

	<!-- Skills of the selected level -->
	<div class="min-w-0">
		{#if !level}
			<Empty title="No levels yet">
				{canEdit
					? 'Add a level, then add the skills a child masters to move up.'
					: 'Ask a gym owner to set up the curriculum.'}
			</Empty>
		{:else if !events.length}
			<Empty title="No events yet">
				{#if canEdit}Add events like Floor and Beam to start adding skills.
					<button class="text-indigo-600 hover:underline" onclick={() => (eventsOpen = true)}
						>Manage events</button
					>{:else}Ask a gym owner to set up the curriculum.{/if}
			</Empty>
		{:else}
			<div class="flex flex-wrap items-baseline justify-between gap-2">
				<h2 class="font-semibold">
					{level.name}
					<span class="ml-1 text-sm font-normal text-slate-500"
						>{plural(countByLevel[level.id] ?? 0, 'skill')}</span
					>
				</h2>
				{#if canEdit && countByLevel[level.id]}
					<button
						class="text-xs font-medium text-indigo-600 hover:underline"
						onclick={() => {
							editSkills = !editSkills;
							editingId = null;
						}}>{editSkills ? 'Done' : 'Reorder & edit skills'}</button
					>
				{/if}
			</div>
			<div class="mt-3 grid gap-4 md:grid-cols-2">
				{#each events as ev (ev.id)}
					{@const groupKey = `${level.id}:${ev.id}`}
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
											<input
												class="input py-1"
												name="name"
												value={s.name}
												required
												aria-label="Skill name"
											/>
											<input
												class="input py-1 text-xs"
												name="description"
												value={s.description ?? ''}
												placeholder="Description / criteria (optional)"
												aria-label="Description"
											/>
											<div class="flex gap-2">
												<LevelSelect
													programs={curriculum.programs}
													levels={allLevels}
													value={s.levelId}
													class="input py-1 text-xs"
													aria-label="Level"
												/>
												<select
													class="input py-1 text-xs"
													name="apparatusId"
													value={s.apparatusId}
													aria-label="Event"
												>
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
										<div class="flex items-center gap-1">
											<div class="min-w-0 flex-1 py-0.5">
												<p class="text-sm font-medium">{s.name}</p>
												{#if s.description}<p class="text-xs text-slate-500">
														{s.description}
													</p>{/if}
											</div>
											{#if canEdit && editSkills}
												{@render moveForm(
													'skill',
													s.id,
													groupKey,
													list.map((x) => x.id)
												)}
												<button
													class="rounded px-2 py-1.5 text-xs text-indigo-600 hover:bg-indigo-50"
													onclick={() => (editingId = s.id)}>Edit</button
												>
												{@render deleteButton('skill', s.id, `“${s.name}”`)}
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
								<input type="hidden" name="levelId" value={level.id} />
								<input type="hidden" name="apparatusId" value={ev.id} />
								<input
									class="input py-1.5"
									name="name"
									placeholder="Add a {ev.name.toLowerCase()} skill…"
									aria-label="New {ev.name.toLowerCase()} skill"
									required
								/>
								<button class="btn-secondary btn-sm">Add</button>
							</form>
						{/if}
					</section>
				{/each}
			</div>
		{/if}
	</div>
</div>

{#if canEdit}
	<Drawer open={eventsOpen} label="Events" onclose={() => (eventsOpen = false)}>
		<h2 class="text-lg font-semibold">Events</h2>
		<p class="mt-1 muted">
			Shared by every {multi ? 'program' : 'level'}. Each skill belongs to one event.
		</p>
		<ul class="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
			{#each events as ev (ev.id)}
				<li class="flex items-center gap-1 py-1 pr-1 pl-3 text-sm">
					{#if editingId === ev.id}
						<div class="flex flex-1 py-1">{@render renameForm('event', ev.id, ev.name)}</div>
					{:else}
						<span class="min-w-0 flex-1 truncate font-medium">{ev.name}</span>
						{@render moveForm(
							'event',
							ev.id,
							'event',
							events.map((e) => e.id)
						)}
						<button
							class="rounded px-2 py-1.5 text-xs text-indigo-600 hover:bg-indigo-50"
							onclick={() => (editingId = ev.id)}>Rename</button
						>
						{@render deleteButton('event', ev.id, `${ev.name} and all its skills in every level`)}
					{/if}
				</li>
			{:else}
				<li class="px-3 py-3 text-sm text-slate-500">No events yet.</li>
			{/each}
		</ul>
		<form
			method="POST"
			action="?/add"
			use:enhance={submit({ success: 'Event added' })}
			class="mt-3 flex gap-2"
		>
			<input type="hidden" name="kind" value="event" />
			<input
				class="input py-1.5"
				name="name"
				placeholder="e.g. Rings, Pommel horse, Tumbling"
				aria-label="New event"
				required
			/>
			<button class="btn-secondary btn-sm">Add</button>
		</form>
	</Drawer>
{/if}
