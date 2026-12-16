<script lang="ts">
	import { enhance } from '$app/forms';
	import { navigating, page } from '$app/state';
	import FormError from '$lib/components/FormError.svelte';
	import Bone from '$lib/components/skeletons/Bone.svelte';
	import { copRef, matchEvent } from '$lib/cop';
	import { submit } from '$lib/forms';
	import { latest } from '$lib/latest.svelte';

	let { data, form } = $props();
	const base = $derived(`/g/${data.gym.id}/library`);
	const canEdit = $derived(data.role === 'owner');
	const isVault = $derived(data.apparatus === 'Vault');

	// Gym curriculum (levels/events/existing skills) streams in from the layout and is
	// reused across tab switches; the element table never waits for it.
	const cur = latest(() => data.libraryCurriculum);
	const programs = $derived(cur.value?.v.programs ?? []);
	const allLevels = $derived(cur.value?.v.levels ?? []);
	const events = $derived(cur.value?.v.events ?? []);
	const inCurriculum = $derived(cur.value?.v.inCurriculum ?? {});
	const suggestedEventId = $derived(matchEvent(events, data.apparatus)?.id ?? null);

	// Tabs highlight immediately on click; the current table dims until the new one arrives.
	const pendingUrl = $derived(
		navigating.to?.url.pathname === page.url.pathname ? navigating.to.url : null
	);
	const shownDiscipline = $derived(
		pendingUrl ? (pendingUrl.searchParams.get('d') === 'MAG' ? 'MAG' : 'WAG') : data.discipline
	);
	const shownApparatus = $derived(
		pendingUrl
			? (pendingUrl.searchParams.get('a') ??
					(shownDiscipline === data.discipline ? data.apparatus : null))
			: data.apparatus
	);

	let q = $state('');
	let group = $state('');
	let values = $state<string[]>([]);
	let selected = $state<string[]>([]);
	let programChoice = $state<string | null>(null);
	let levelChoice = $state<string | null>(null);
	let eventChoice = $state<string | null>(null);
	// Program step only shows when the gym has more than one.
	const programId = $derived(programChoice ?? allLevels[0]?.programId ?? programs[0]?.id ?? '');
	const levels = $derived(allLevels.filter((l) => l.programId === programId));
	const levelId = $derived(
		(levelChoice && levels.some((l) => l.id === levelChoice) ? levelChoice : null) ??
			levels[0]?.id ??
			''
	);
	const eventId = $derived(eventChoice ?? suggestedEventId ?? 'new');

	// reset filters/selection when switching apparatus
	$effect(() => {
		void data.apparatus;
		void data.discipline;
		q = '';
		group = '';
		values = [];
		selected = [];
		eventChoice = null;
	});

	const groups = $derived(
		[...new Map(data.elements.map((e) => [e.group ?? '', e.groupName ?? ''])).entries()].filter(
			([g]) => g
		)
	);
	// Vault elements have a fixed score instead of a letter; men's are stored as "2.4", women's
	// as "1.60". Show both with two decimals.
	const showValue = (v: string | null) => (v && isVault ? Number(v).toFixed(2) : (v ?? ''));
	const valueOptions = $derived(
		isVault ? [] : [...new Set(data.elements.map((e) => e.value ?? ''))].filter(Boolean).sort()
	);
	const filtered = $derived.by(() => {
		const needle = q.trim().toLowerCase();
		return data.elements.filter(
			(e) =>
				(!group || e.group === group) &&
				(!values.length || values.includes(e.value ?? '')) &&
				(!needle ||
					`${e.description} ${e.names.join(' ')} ${e.code}`.toLowerCase().includes(needle))
		);
	});
	const selectedSet = $derived(new Set(selected));
	const allSelected = $derived(filtered.length > 0 && filtered.every((e) => selectedSet.has(e.id)));

	function toggleValue(v: string) {
		values = values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
	}
	function toggleAll() {
		const ids = new Set(filtered.map((e) => e.id));
		selected = allSelected
			? selected.filter((id) => !ids.has(id))
			: [...new Set([...selected, ...ids])];
	}

	const valueCls = (v: string | null) => {
		const i = 'ABCDEFGHIJ'.indexOf(v ?? '');
		if (i < 0) return 'bg-indigo-50 text-indigo-700 ring-indigo-200';
		if (i < 2) return 'bg-slate-100 text-slate-700 ring-slate-200';
		if (i < 4) return 'bg-sky-50 text-sky-700 ring-sky-200';
		if (i < 6) return 'bg-violet-50 text-violet-700 ring-violet-200';
		return 'bg-rose-50 text-rose-700 ring-rose-200';
	};
</script>

{#snippet badge(v: string)}
	<span
		class="inline-flex min-w-7 justify-center rounded-md px-1.5 py-0.5 font-sans text-xs font-semibold ring-1 ring-inset {valueCls(
			v
		)}">{showValue(v)}</span
	>
{/snippet}

<svelte:head><title>Skill library · {data.gym.name}</title></svelte:head>

<h1 class="page-title">Skill library</h1>
<p class="mt-1 muted">
	Every element from the FIG Code of Points 2025–2028.
	{canEdit
		? 'Select skills to add them to one of your levels.'
		: 'Ask a gym owner to add skills to your curriculum.'}
</p>

<div class="mt-6 flex flex-wrap items-center gap-3">
	<div class="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
		{#each [['WAG', "Women's"], ['MAG', "Men's"]] as [d, label] (d)}
			<a
				href="{base}?d={d}"
				data-sveltekit-noscroll
				aria-current={shownDiscipline === d ? 'page' : undefined}
				class="rounded-md px-3 py-1.5 font-medium {shownDiscipline === d
					? 'bg-white shadow-sm'
					: 'text-slate-600'}">{label}</a
			>
		{/each}
	</div>
	<div class="flex flex-wrap gap-2">
		{#each data.apparatusList as a (a)}
			<a
				href="{base}?d={data.discipline}&a={encodeURIComponent(a)}"
				data-sveltekit-noscroll
				aria-current={shownApparatus === a ? 'page' : undefined}
				class="rounded-full px-3.5 py-1.5 text-sm font-medium {shownApparatus === a
					? 'bg-indigo-600 text-white'
					: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}">{a}</a
			>
		{/each}
	</div>
</div>

<div class="mt-4 flex flex-col gap-3 sm:flex-row">
	<input
		class="input min-w-0 sm:max-w-sm sm:flex-1"
		type="search"
		placeholder="Search skills or names (e.g. Yurchenko)…"
		aria-label="Search skills"
		bind:value={q}
	/>
	{#if groups.length}
		<!-- Fixed width: option labels can be very long and would otherwise size the select. -->
		<select class="input sm:w-72" bind:value={group} aria-label="Element group">
			<option value="">All element groups</option>
			{#each groups as [g, name] (g)}<option value={g}
					>{isVault ? 'Group' : data.discipline === 'MAG' ? 'EG' : 'Group'}
					{g}{name ? ` – ${name}` : ''}</option
				>{/each}
		</select>
	{/if}
</div>
<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
	{#if valueOptions.length}
		<div class="flex flex-wrap items-center gap-1">
			<span class="mr-1 text-xs font-medium text-slate-500">Difficulty:</span>
			{#each valueOptions as v (v)}
				<button
					type="button"
					onclick={() => toggleValue(v)}
					class="size-7 rounded-md text-xs font-semibold ring-1 ring-inset {values.includes(v)
						? 'bg-slate-900 text-white ring-slate-900'
						: 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}">{v}</button
				>
			{/each}
		</div>
	{/if}
	<span class="text-sm text-slate-500">{filtered.length} of {data.elements.length}</span>
	{#if isVault}
		<span class="text-xs text-slate-500"
			>Vaults have a fixed difficulty score instead of a letter value.</span
		>
	{/if}
</div>

{#if form?.message}<div class="mt-4"><FormError message={form.message} /></div>{/if}

{#if canEdit && selected.length}
	<form
		method="POST"
		action="?/add"
		class="sticky top-2 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm text-white shadow-lg"
		use:enhance={submit({
			reset: false,
			success: (r) => {
				if (r.type !== 'success') return;
				const n = Number(r.data?.added ?? 0);
				const skipped = Number(r.data?.skipped ?? 0);
				return `Added ${n} skill${n === 1 ? '' : 's'}${skipped ? ` (${skipped} already there)` : ''}`;
			},
			onSuccess: () => (selected = [])
		})}
	>
		{#each selected as id (id)}<input type="hidden" name="ids" value={id} />{/each}
		<span class="font-medium">{selected.length} selected — add to</span>
		{#if !cur.value}
			<Bone class="h-7 w-48 rounded-lg bg-indigo-400/60" />
		{:else if allLevels.length}
			{#if programs.length > 1}
				<select
					aria-label="Program"
					bind:value={() => programId, (v) => (programChoice = v)}
					class="input w-auto border-0 py-1 text-xs text-slate-900"
				>
					{#each programs as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
				</select>
			{/if}
			<select
				aria-label="Level"
				name="levelId"
				bind:value={() => levelId, (v) => (levelChoice = v)}
				class="input w-auto border-0 py-1 text-xs text-slate-900"
			>
				{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
			</select>
			<select
				name="eventId"
				bind:value={() => eventId, (v) => (eventChoice = v)}
				class="input w-auto border-0 py-1 text-xs text-slate-900"
			>
				{#each events as e (e.id)}<option value={e.id}>{e.name}</option>{/each}
				<option value="new">+ New event “{data.apparatus}”</option>
			</select>
			<button class="btn bg-white btn-sm text-indigo-700 hover:bg-indigo-50"
				>Add to curriculum</button
			>
		{:else}
			<span
				>— create a level on the <a class="underline" href="/g/{data.gym.id}/curriculum"
					>Curriculum</a
				> page first.</span
			>
		{/if}
		<button
			type="button"
			class="ml-auto rounded-lg btn-sm px-2 py-1 text-indigo-100 hover:bg-indigo-500"
			onclick={() => (selected = [])}>Clear</button
		>
	</form>
{/if}

<div
	class="mt-4 overflow-x-auto card transition-opacity duration-150 {pendingUrl
		? 'pointer-events-none opacity-50'
		: ''}"
	aria-busy={!!pendingUrl}
>
	<table class="w-full text-sm">
		<thead
			class="border-b border-slate-200 bg-slate-50/60 text-left text-xs font-medium text-slate-500"
		>
			<tr>
				{#if canEdit}
					<th class="w-10 px-4 py-2.5"
						><input
							type="checkbox"
							class="rounded border-slate-300 text-indigo-600"
							checked={allSelected}
							onchange={toggleAll}
							aria-label="Select all shown"
						/></th
					>
				{/if}
				<th class="w-20 px-3 py-2.5 sm:w-24">{isVault ? 'Vault' : 'Element'}</th>
				<th class="hidden w-24 px-3 py-2.5 sm:table-cell">Difficulty</th>
				<th class="px-3 py-2.5">Description</th>
			</tr>
		</thead>
		<tbody class="divide-y divide-slate-100">
			{#each filtered as e (e.id)}
				{@const levelsIn = inCurriculum[copRef(e)]}
				<tr class="align-top hover:bg-slate-50">
					{#if canEdit}
						<td class="px-4 py-2.5"
							><input
								type="checkbox"
								class="rounded border-slate-300 text-indigo-600"
								bind:group={selected}
								value={e.id}
								aria-label="Select {e.code}"
							/></td
						>
					{/if}
					<td class="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-slate-500">
						{e.code}
						<!-- On phones the difficulty sits under the code instead of in its own column. -->
						{#if e.value}<div class="mt-1 sm:hidden">{@render badge(e.value)}</div>{/if}
					</td>
					<td class="hidden px-3 py-2.5 sm:table-cell">
						{#if e.value}{@render badge(e.value)}{/if}
					</td>
					<td class="px-3 py-2.5">
						<p class="text-slate-800">
							{e.description}
							{#if e.names.length}<span class="text-slate-500"> · {e.names.join(', ')}</span>{/if}
						</p>
						{#if (e.groupName && !group) || e.dance || levelsIn}
							<div class="mt-0.5 flex flex-wrap gap-1.5 text-xs">
								{#if e.groupName && !group}<span class="text-slate-400">{e.groupName}</span>{/if}
								{#if e.dance}<span class="rounded bg-pink-50 px-1.5 text-pink-700">Dance</span>{/if}
								{#if levelsIn}<span
										class="rounded bg-emerald-50 px-1.5 text-emerald-700"
										title="Already in {levelsIn.join(', ')}">In curriculum</span
									>{/if}
							</div>
						{/if}
					</td>
				</tr>
			{:else}
				<tr
					><td colspan="4" class="px-4 py-10 text-center text-slate-500"
						>No skills match these filters.</td
					></tr
				>
			{/each}
		</tbody>
	</table>
</div>

<p class="mt-4 text-xs text-slate-400">
	Source: {data.source}. Element numbers, values and names come from the Code; the descriptions are
	Chalkboard's own short summaries. Always check the official Code and the latest FIG newsletters
	for the authoritative values and wording.
</p>
