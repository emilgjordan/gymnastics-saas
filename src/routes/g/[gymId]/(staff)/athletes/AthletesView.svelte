<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import FormError from '$lib/components/FormError.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LevelSelect from '$lib/components/groups/LevelSelect.svelte';
	import { submit } from '$lib/forms';
	import type { PageData } from './$types';

	type List = Awaited<PageData['list']>;
	let {
		list,
		base,
		formMessage,
		showAdd = $bindable()
	}: { list: List; base: string; formMessage?: string; showAdd: boolean } = $props();
	const namesPlaceholder = 'One athlete per line, e.g.\nEmma Johnson\nLiam Chen';

	let q = $state('');
	let groupFilter = $state(page.url.searchParams.get('group') ?? '');
	let levelFilter = $state(page.url.searchParams.get('level') ?? '');
	let selected = $state<string[]>([]);
	let bulkField = $state<'level' | 'addGroup' | 'removeGroup'>('level');

	// A gym with one program never sees the word: it gets a single "Level" column.
	const multi = $derived(list.programs.length > 1);
	const groupById = $derived(new Map(list.groups.map((g) => [g.id, g])));
	const levelName = $derived(Object.fromEntries(list.levels.map((l) => [l.id, l.name])));
	const classes = $derived(list.groups.filter((g) => g.kind === 'class'));
	const teams = $derived(list.groups.filter((g) => g.kind === 'team'));

	const filtered = $derived.by(() => {
		const needle = q.trim().toLowerCase();
		return list.athletes.filter(
			(a) =>
				(!needle || a.name.toLowerCase().includes(needle)) &&
				(!groupFilter ||
					(groupFilter === 'none' ? !a.groupIds.length : a.groupIds.includes(groupFilter))) &&
				(!levelFilter ||
					(levelFilter === 'none'
						? !Object.keys(a.levels).length
						: Object.values(a.levels).includes(levelFilter)))
		);
	});
	const allSelected = $derived(
		filtered.length > 0 && filtered.every((a) => selected.includes(a.id))
	);

	function toggleAll() {
		selected = allSelected ? [] : filtered.map((a) => a.id);
	}
</script>

{#snippet groupOptions()}
	{#if classes.length}<optgroup label="Classes"
			>{#each classes as g (g.id)}<option value={g.id}>{g.name}</option>{/each}</optgroup
		>{/if}
	{#if teams.length}<optgroup label="Teams"
			>{#each teams as g (g.id)}<option value={g.id}>{g.name}</option>{/each}</optgroup
		>{/if}
{/snippet}

{#if showAdd}
	<form
		method="POST"
		action="?/create"
		class="mt-6 grid gap-4 card p-5 md:grid-cols-2"
		use:enhance={submit({
			success: (r) => {
				const n = Number(r.type === 'success' && r.data?.created) || 0;
				return `Added ${n} athlete${n === 1 ? '' : 's'}`;
			},
			onSuccess: () => {
				showAdd = false;
				if (page.url.search)
					goto(page.url.pathname, { replaceState: true, noScroll: true, keepFocus: true });
			}
		})}
	>
		<div class="md:col-span-2"><FormError message={formMessage} /></div>
		<div class="md:row-span-3">
			<label class="label" for="names">Name(s)</label>
			<textarea class="input h-36" id="names" name="names" required placeholder={namesPlaceholder}
			></textarea>
			<p class="mt-1 text-xs text-slate-500">Paste a list to add several at once.</p>
		</div>
		<div>
			<label class="label" for="groupId">Class or team</label>
			<select
				class="input"
				id="groupId"
				name="groupId"
				value={groupFilter && groupFilter !== 'none' ? groupFilter : ''}
			>
				<option value="">None</option>
				{@render groupOptions()}
			</select>
		</div>
		<div>
			<label class="label" for="levelId">Level</label>
			<LevelSelect programs={list.programs} levels={list.levels} id="levelId" none="No level" />
		</div>
		<div>
			<label class="label" for="birthYear"
				>Birth year <span class="font-normal text-slate-400">(optional)</span></label
			>
			<input class="input" id="birthYear" name="birthYear" type="number" min="1950" max="2100" />
		</div>
		<div class="flex justify-end md:col-span-2"><button class="btn-primary">Add</button></div>
	</form>
{/if}

<div class="mt-6 flex flex-wrap gap-3">
	<input class="input max-w-xs" placeholder="Search by name…" bind:value={q} type="search" />
	<select class="input w-auto" bind:value={groupFilter} aria-label="Filter by class or team">
		<option value="">All classes & teams</option>
		<option value="none">Not in any</option>
		{@render groupOptions()}
	</select>
	<select class="input w-auto" bind:value={levelFilter} aria-label="Filter by level">
		<option value="">All levels</option>
		<option value="none">No level</option>
		{#if multi}
			{#each list.programs as p (p.id)}
				<optgroup label={p.name}>
					{#each list.levels.filter((l) => l.programId === p.id) as l (l.id)}<option value={l.id}
							>{l.name}</option
						>{/each}
				</optgroup>
			{/each}
		{:else}
			{#each list.levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
		{/if}
	</select>
</div>

{#if selected.length}
	<form
		method="POST"
		action="?/bulkUpdate"
		class="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-indigo-50 px-4 py-2.5 text-sm"
		use:enhance={submit({
			success: () => `Updated ${selected.length} athlete${selected.length === 1 ? '' : 's'}`,
			onSuccess: () => (selected = [])
		})}
	>
		{#each selected as id (id)}<input type="hidden" name="ids" value={id} />{/each}
		<span class="font-medium text-indigo-900">{selected.length} selected</span>
		<span class="text-indigo-300">|</span>
		<select
			name="field"
			class="input w-auto py-1 text-xs"
			id="bulk-field"
			aria-label="Change"
			bind:value={bulkField}
		>
			<option value="level">Set level</option>
			<option value="addGroup">Add to class or team</option>
			<option value="removeGroup">Remove from class or team</option>
		</select>
		{#key bulkField}
			<select name="value" class="input w-auto py-1 text-xs" aria-label="Value" required>
				{#if bulkField === 'level'}
					{#each list.programs as p (p.id)}
						<optgroup label={multi ? p.name : 'Levels'}>
							{#each list.levels.filter((l) => l.programId === p.id) as l (l.id)}<option
									value={l.id}>{l.name}</option
								>{/each}
							<option value="none:{p.id}">— no level{multi ? ` in ${p.name}` : ''} —</option>
						</optgroup>
					{/each}
				{:else}
					{@render groupOptions()}
				{/if}
			</select>
		{/key}
		<button class="btn-primary btn-sm">Apply</button>
		<button type="button" class="btn-ghost btn-sm" onclick={() => (selected = [])}>Clear</button>
	</form>
{/if}

{#snippet levelCell(a: List['athletes'][number], programId: string)}
	{@const lid = a.levels[programId]}
	{@const p = a.progress[programId]}
	{#if lid && p}
		<p class="text-xs text-slate-600">{levelName[lid]}</p>
		<div class="mt-1 flex items-center gap-2">
			<div class="flex-1">
				<ProgressBar size="sm" mastered={p.mastered} working={p.working} total={p.total} />
			</div>
			<span class="w-9 text-right text-xs text-slate-500">{p.percent}%</span>
		</div>
		{#if p.readyToMoveUp}<p class="mt-0.5 text-xs font-medium text-emerald-700">
				Ready for {p.nextLevel?.name}
			</p>{/if}
	{:else}
		<span class="text-xs text-slate-400">—</span>
	{/if}
{/snippet}

<div class="mt-4">
	{#if list.athletes.length === 0}
		<Empty title="No athletes yet">Add your first athletes to start tracking their skills.</Empty>
	{:else}
		<div class="overflow-x-auto card">
			<table class="w-full text-sm">
				<thead
					class="border-b border-slate-200 bg-slate-50/60 text-left text-xs font-medium text-slate-500"
				>
					<tr>
						<th class="w-10 px-4 py-2.5"
							><input
								type="checkbox"
								class="rounded border-slate-300 text-indigo-600"
								checked={allSelected}
								onchange={toggleAll}
								aria-label="Select all"
							/></th
						>
						<th class="px-4 py-2.5">Name</th>
						<th class="px-4 py-2.5">Classes & teams</th>
						{#each list.programs as p (p.id)}
							<th class="min-w-44 px-4 py-2.5">{multi ? p.name : 'Level'}</th>
						{/each}
						<th class="px-4 py-2.5">Login</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-100">
					{#each filtered as a (a.id)}
						<tr class="hover:bg-slate-50">
							<td class="px-4 py-2.5"
								><input
									type="checkbox"
									class="rounded border-slate-300 text-indigo-600"
									bind:group={selected}
									value={a.id}
									aria-label="Select {a.name}"
								/></td
							>
							<td class="px-4 py-2.5 font-medium"
								><a href="{base}/athletes/{a.id}" class="hover:text-indigo-600">{a.name}</a></td
							>
							<td class="px-4 py-2.5">
								<div class="flex max-w-64 flex-wrap gap-1">
									{#each a.groupIds as gid (gid)}
										{@const g = groupById.get(gid)}
										{#if g}<a
												href="{base}/{g.kind === 'class' ? 'classes' : 'teams'}/{g.id}"
												class="rounded-full px-2 py-0.5 text-xs {g.kind === 'class'
													? 'bg-sky-50 text-sky-800 ring-1 ring-sky-200'
													: 'bg-slate-100 text-slate-700'} ring-inset hover:underline">{g.name}</a
											>{/if}
									{:else}
										<span class="text-xs text-slate-400">—</span>
									{/each}
								</div>
							</td>
							{#each list.programs as p (p.id)}
								<td class="px-4 py-2.5">{@render levelCell(a, p.id)}</td>
							{/each}
							<td class="px-4 py-2.5 text-xs"
								>{#if a.hasLogin}<span class="text-emerald-700">Active</span>{:else}<span
										class="text-slate-400">Not invited</span
									>{/if}</td
							>
						</tr>
					{:else}
						<tr
							><td colspan={4 + list.programs.length} class="px-4 py-8 text-center text-slate-500"
								>No athletes match these filters.</td
							></tr
						>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
