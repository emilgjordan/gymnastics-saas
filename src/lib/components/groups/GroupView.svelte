<script lang="ts">
	import { enhance } from '$app/forms';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import { submit } from '$lib/forms';
	import { createOptimistic } from '$lib/optimistic.svelte';
	import { nextStatus, statusLabel, type SkillStatus } from '$lib/progress';
	import { formatMeeting } from '$lib/schedule';
	import type { groupView, loadGroupPage } from '$lib/server/groups';
	import GroupFields from './GroupFields.svelte';
	import LevelSelect from './LevelSelect.svelte';
	import MoveUpOffer, { type Offer } from './MoveUpOffer.svelte';

	let {
		v,
		g,
		base,
		editing = $bindable()
	}: {
		v: Awaited<ReturnType<typeof groupView>>;
		g: Awaited<ReturnType<typeof loadGroupPage>>['group'];
		base: string;
		editing: boolean;
	} = $props();
	const c = $derived(v.curriculum);
	const isClass = $derived(g.kind === 'class');
	const word = $derived(isClass ? 'class' : 'team');
	const archived = $derived(!!g.archivedAt);

	let adding = $state<null | 'existing' | 'new'>(null);
	let selected = $state<string[]>([]);
	let offer = $state<Offer | null>(null);
	// svelte-ignore state_referenced_locally
	let matrixLevel = $state(v.defaultLevelId ?? '');
	// A group with a level shows all its members against it (mismatches flagged); a mixed team
	// starts filtered to the athletes at the chosen level.
	// svelte-ignore state_referenced_locally
	let onlyAtLevel = $state(!g.levelId);

	const cells = createOptimistic<SkillStatus>(() => v.statuses);

	const levelById = $derived(new Map(c.levels.map((l) => [l.id, l])));
	const multi = $derived(c.programs.length > 1);

	const matrixSkills = $derived(
		c.events.flatMap((e) =>
			c.skills
				.filter((s) => s.levelId === matrixLevel && s.apparatusId === e.id)
				.map((s) => ({ ...s, eventName: e.name }))
		)
	);
	const eventSpans = $derived(
		c.events
			.map((e) => ({ name: e.name, n: matrixSkills.filter((s) => s.apparatusId === e.id).length }))
			.filter((e) => e.n > 0)
	);
	const matrixAthletes = $derived(
		onlyAtLevel
			? v.athletes.filter((a) => Object.values(a.levels).includes(matrixLevel))
			: v.athletes
	);
	const allSelected = $derived(
		v.athletes.length > 0 && v.athletes.every((a) => selected.includes(a.id))
	);
	const targetClasses = $derived(v.targets.filter((t) => t.kind === 'class'));
	const targetTeams = $derived(v.targets.filter((t) => t.kind === 'team'));

	const st = (aid: string, sid: string) =>
		cells.get(`${aid}:${sid}`) ?? ((v.statuses[aid]?.[sid] ?? 'not_started') as SkillStatus);
	const cellCls: Record<SkillStatus, string> = {
		not_started: 'bg-white hover:bg-slate-100 text-slate-300',
		working: 'bg-amber-100 hover:bg-amber-200 text-amber-700',
		mastered: 'bg-emerald-500 hover:bg-emerald-600 text-white'
	};
	const namesPlaceholder = 'One athlete per line, e.g.\nEmma Johnson\nLiam Chen';
	const fmtDate = (d: string | Date | null) => (d ? new Date(d).toLocaleDateString() : '');
	const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
</script>

{#if editing}
	<form
		method="POST"
		action="?/update"
		use:enhance={submit({
			reset: false,
			success: `${isClass ? 'Class' : 'Team'} saved`,
			onSuccess: () => (editing = false)
		})}
		class="mt-4 grid gap-4 card p-5 sm:grid-cols-2"
	>
		<GroupFields
			kind={g.kind}
			programs={c.programs}
			levels={c.levels}
			values={{ ...g, meetings: v.meetings }}
		/>
		<div class="flex flex-wrap items-end justify-between gap-2 sm:col-span-2">
			<div class="flex gap-2">
				<button
					class="btn-secondary"
					formaction="?/archive"
					formnovalidate
					onclick={(e) => {
						if (
							!confirm(
								`Archive ${g.name}? It disappears from lists and its ${plural(v.athletes.length, 'athlete')} are marked as having left today.`
							)
						)
							e.preventDefault();
					}}>Archive {word}</button
				>
				{#if !v.athletes.length && !v.pastMembers.length}
					<button
						class="btn-danger"
						formaction="?/delete"
						formnovalidate
						onclick={(e) => {
							if (!confirm(`Delete ${g.name}?`)) e.preventDefault();
						}}>Delete</button
					>
				{/if}
			</div>
			<button class="btn-primary">Save</button>
		</div>
	</form>
{/if}

<MoveUpOffer bind:offer exclude={g.id} />

<div class="mt-6 grid gap-6 lg:grid-cols-3">
	<section class="card lg:col-span-2">
		<div
			class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"
		>
			<h2 class="font-semibold">
				Athletes ({v.athletes.length}){#if g.levelName}<span
						class="ml-2 text-sm font-normal text-slate-500">{word} level: {g.levelName}</span
					>{/if}
			</h2>
			{#if !archived}
				<div class="flex gap-2">
					<button
						class="btn-secondary btn-sm"
						onclick={() => (adding = adding === 'existing' ? null : 'existing')}
						>Add athletes</button
					>
					<button
						class="btn-ghost btn-sm"
						onclick={() => (adding = adding === 'new' ? null : 'new')}>Paste new names</button
					>
				</div>
			{/if}
		</div>

		{#if adding === 'existing'}
			<form
				method="POST"
				action="?/addAthletes"
				use:enhance={submit({
					success: (r) =>
						`Added ${plural(Number(r.type === 'success' && r.data?.added) || 0, 'athlete')}`,
					onSuccess: () => (adding = null)
				})}
				class="border-b border-slate-100 bg-slate-50 p-4"
			>
				{#if v.otherAthletes.length}
					<div class="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
						{#each v.otherAthletes as a (a.id)}
							<label class="flex items-center gap-2 text-sm"
								><input
									type="checkbox"
									name="athleteIds"
									value={a.id}
									class="rounded border-slate-300 text-indigo-600"
								/>{a.name}</label
							>
						{/each}
					</div>
					<div class="mt-3 flex justify-end">
						<button class="btn-primary btn-sm">Add to {word}</button>
					</div>
				{:else}
					<p class="muted">Every athlete is already in this {word}. Paste new names instead.</p>
				{/if}
			</form>
		{:else if adding === 'new'}
			<form
				method="POST"
				action="?/createAthletes"
				use:enhance={submit({
					success: (r) =>
						`Created ${plural(Number(r.type === 'success' && r.data?.created) || 0, 'athlete')}`,
					onSuccess: () => (adding = null)
				})}
				class="grid gap-3 border-b border-slate-100 bg-slate-50 p-4 sm:grid-cols-3"
			>
				<div class="sm:col-span-2">
					<label class="label" for="names">New athletes</label>
					<textarea
						class="input h-28"
						id="names"
						name="names"
						required
						placeholder={namesPlaceholder}
					></textarea>
				</div>
				<div class="flex flex-col justify-between gap-2">
					<div>
						<label class="label" for="by"
							>Birth year <span class="font-normal text-slate-400">(optional)</span></label
						>
						<input class="input" id="by" name="birthYear" type="number" min="1950" max="2100" />
					</div>
					<p class="text-xs text-slate-500">
						{g.levelName
							? `They start at ${g.levelName} and join this ${word}.`
							: `They join this ${word}.`}
					</p>
					<button class="btn-primary btn-sm">Create</button>
				</div>
			</form>
		{/if}

		{#if selected.length}
			<form
				method="POST"
				class="flex flex-wrap items-center gap-2 bg-indigo-50 px-4 py-2.5 text-sm"
				use:enhance={submit({
					success: (r) =>
						r.type === 'success' && r.data?.to
							? `Moved ${plural(Number(r.data.moved), 'athlete')} to ${r.data.to}`
							: `Removed ${plural(Number(r.type === 'success' && r.data?.removed) || 0, 'athlete')}`,
					onSuccess: () => (selected = [])
				})}
			>
				{#each selected as id (id)}<input type="hidden" name="athleteIds" value={id} />{/each}
				<span class="font-medium text-indigo-900">{selected.length} selected</span>
				{#if v.targets.length}
					<select name="toGroupId" class="input w-auto py-1 text-xs" aria-label="Move to">
						{#if targetClasses.length}<optgroup label="Classes"
								>{#each targetClasses as t (t.id)}<option value={t.id}
										>{t.name}{t.levelId && levelById.get(t.levelId)
											? ` (${levelById.get(t.levelId)?.label})`
											: ''}</option
									>{/each}</optgroup
							>{/if}
						{#if targetTeams.length}<optgroup label="Teams"
								>{#each targetTeams as t (t.id)}<option value={t.id}>{t.name}</option
									>{/each}</optgroup
							>{/if}
					</select>
					<button class="btn-primary btn-sm" formaction="?/moveAthletes">Move</button>
				{/if}
				<button class="btn-secondary btn-sm" formaction="?/removeAthletes"
					>Remove from {word}</button
				>
				<button type="button" class="btn-ghost btn-sm" onclick={() => (selected = [])}>Clear</button
				>
			</form>
		{/if}

		{#if v.athletes.length}
			<ul class="divide-y divide-slate-100">
				<li class="flex items-center gap-3 px-4 py-1.5 text-xs text-slate-500">
					<input
						type="checkbox"
						class="rounded border-slate-300 text-indigo-600"
						checked={allSelected}
						onchange={() => (selected = allSelected ? [] : v.athletes.map((a) => a.id))}
						aria-label="Select all"
					/>
					Select all
				</li>
				{#each v.athletes as a (a.id)}
					{@const own = a.ownLevelId ? levelById.get(a.ownLevelId) : null}
					<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
						<input
							type="checkbox"
							class="rounded border-slate-300 text-indigo-600"
							bind:group={selected}
							value={a.id}
							aria-label="Select {a.name}"
						/>
						<a
							href="{base}/athletes/{a.id}"
							class="min-w-0 flex-1 font-medium hover:text-indigo-600">{a.name}</a
						>
						{#if a.mismatch}
							<span
								class="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-800 ring-1 ring-amber-200 ring-inset"
								title="This athlete's own level differs from the {word}'s level"
								>{own ? `Own level: ${own.name}` : 'No level yet'}</span
							>
						{:else}
							<span class="w-28 truncate text-xs text-slate-500"
								>{own ? (multi && !g.levelId ? own.label : own.name) : 'No level'}</span
							>
						{/if}
						<div class="w-24">
							{#if a.progress}<ProgressBar
									size="sm"
									mastered={a.progress.mastered}
									working={a.progress.working}
									total={a.progress.total}
								/>{/if}
						</div>
						{#if a.progress?.readyToMoveUp && a.programId && !archived}
							<form
								method="POST"
								action="?/moveUp"
								use:enhance={submit({
									success: (r) =>
										r.type === 'success' && r.data?.movedUp
											? `🎉 ${a.name} moved up to ${r.data.movedUp.levelName}`
											: undefined,
									onSuccess: (r) => {
										if (r.type === 'success' && r.data?.movedUp) offer = r.data.movedUp as Offer;
									}
								})}
							>
								<input type="hidden" name="athleteId" value={a.id} />
								<input type="hidden" name="programId" value={a.programId} />
								<button
									class="w-28 rounded px-1.5 py-0.5 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50"
									title="Move to {a.progress.nextLevel?.name}">Ready ↑ Move up</button
								>
							</form>
						{:else}
							<span class="w-28 text-xs text-slate-500"
								>{a.progress ? `${a.progress.percent}%` : ''}</span
							>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="p-6 text-center muted">
				No athletes in this {word}
				{archived ? 'any more' : 'yet'}.
			</p>
		{/if}

		{#if v.pastMembers.length}
			<details class="border-t border-slate-100 px-4 py-3 text-sm">
				<summary class="cursor-pointer text-slate-500"
					>Past members ({v.pastMembers.length})</summary
				>
				<ul class="mt-2 space-y-1">
					{#each v.pastMembers as p, i (i)}
						<li class="flex justify-between text-slate-600">
							<a href="{base}/athletes/{p.id}" class="hover:text-indigo-600">{p.name}</a>
							<span class="text-xs text-slate-400">{fmtDate(p.joinedOn)} – {fmtDate(p.leftOn)}</span
							>
						</li>
					{/each}
				</ul>
			</details>
		{/if}
	</section>

	<div class="space-y-6 self-start">
		<section class="card">
			<h2 class="border-b border-slate-100 px-4 py-3 font-semibold">Schedule</h2>
			<div class="px-4 py-3 text-sm">
				{#if v.meetings.length}
					<ul class="space-y-1">
						{#each v.meetings as m, i (i)}<li>{formatMeeting(m)}</li>{/each}
					</ul>
				{:else}
					<p class="muted">No meeting times.</p>
				{/if}
				{#if g.minAge !== null || g.maxAge !== null}
					<p class="mt-2 text-xs text-slate-500">Ages {g.minAge ?? '?'}–{g.maxAge ?? '?'}</p>
				{/if}
				{#if !archived}
					<button
						class="mt-2 text-xs text-indigo-600 hover:underline"
						onclick={() => (editing = true)}>Edit</button
					>
				{/if}
			</div>
		</section>

		<section class="card">
			<h2 class="border-b border-slate-100 px-4 py-3 font-semibold">Coaches</h2>
			<ul class="divide-y divide-slate-100">
				{#each v.coaches as co (co.memberId)}
					<li class="flex items-center justify-between px-4 py-2.5 text-sm">
						<div>
							<p class="font-medium">{co.name}</p>
							<p class="text-xs text-slate-500">{co.email}</p>
						</div>
						<form method="POST" action="?/removeCoach" use:enhance={submit()}>
							<input type="hidden" name="memberId" value={co.memberId} />
							<button class="text-xs text-slate-400 hover:text-red-600">Remove</button>
						</form>
					</li>
				{:else}
					<li class="muted px-4 py-4">No coaches assigned.</li>
				{/each}
			</ul>
			{#if v.availableCoaches.length}
				<form
					method="POST"
					action="?/addCoach"
					use:enhance={submit({ success: 'Coach assigned' })}
					class="flex gap-2 border-t border-slate-100 p-4"
				>
					<select name="memberId" class="input py-1.5" aria-label="Coach">
						{#each v.availableCoaches as s (s.memberId)}<option value={s.memberId}>{s.name}</option
							>{/each}
					</select>
					<button class="btn-secondary btn-sm">Assign</button>
				</form>
			{/if}
		</section>
	</div>
</div>

<section class="mt-8">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="font-semibold">Skill matrix</h2>
			<p class="muted">Click a cell to cycle: not started → working on → mastered.</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<label class="flex items-center gap-2 text-sm text-slate-600"
				><input
					type="checkbox"
					bind:checked={onlyAtLevel}
					class="rounded border-slate-300 text-indigo-600"
				/> Only athletes at this level</label
			>
			<LevelSelect
				programs={c.programs}
				levels={c.levels}
				name="matrixLevel"
				bind:value={matrixLevel}
				class="input w-auto"
			/>
		</div>
	</div>

	<div class="mt-4">
		{#if !matrixSkills.length}
			<Empty title="No skills in this level">Add skills on the curriculum page.</Empty>
		{:else if !v.athletes.length}
			<Empty title="No athletes yet">Add athletes to see their progress here.</Empty>
		{:else if !matrixAthletes.length}
			<Empty title="No athletes at this level"
				>Untick “Only athletes at this level” to see everyone in the {word}.</Empty
			>
		{:else}
			<div class="overflow-x-auto card">
				<table class="text-xs">
					<thead>
						<tr class="border-b border-slate-200 bg-slate-50/60">
							<th class="sticky left-0 z-10 bg-slate-50"></th>
							{#each eventSpans as e (e.name)}
								<th
									colspan={e.n}
									class="border-l border-slate-200 px-2 py-1.5 text-center font-semibold text-slate-600"
									>{e.name}</th
								>
							{/each}
						</tr>
						<tr class="border-b border-slate-200">
							<th class="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium text-slate-500"
								>Athlete</th
							>
							{#each matrixSkills as s, i (s.id)}
								<th
									class="h-32 w-10 min-w-10 align-bottom {i === 0 ||
									matrixSkills[i - 1].apparatusId !== s.apparatusId
										? 'border-l border-slate-200'
										: ''}"
								>
									<div
										class="mx-auto w-6 rotate-180 pb-2 text-left font-medium whitespace-nowrap text-slate-700 [writing-mode:vertical-rl]"
										title={s.name}
									>
										{s.name}
									</div>
								</th>
							{/each}
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each matrixAthletes as a (a.id)}
							<tr>
								<td class="sticky left-0 z-10 bg-white px-3 py-1 font-medium whitespace-nowrap">
									<a href="{base}/athletes/{a.id}" class="hover:text-indigo-600">{a.name}</a>
									{#if a.mismatch}<span
											class="ml-1 text-amber-600"
											title="Own level: {a.ownLevelId ? levelById.get(a.ownLevelId)?.name : 'none'}"
											>●</span
										>{/if}
								</td>
								{#each matrixSkills as s, i (s.id)}
									{@const cur = st(a.id, s.id)}
									<td
										class="p-0.5 {i === 0 || matrixSkills[i - 1].apparatusId !== s.apparatusId
											? 'border-l border-slate-200'
											: ''}"
									>
										<form
											method="POST"
											action="?/setStatus"
											use:enhance={cells.enhance(
												`${a.id}:${s.id}`,
												(fd) => String(fd.get('status')) as SkillStatus
											)}
										>
											<input type="hidden" name="athleteId" value={a.id} />
											<input type="hidden" name="skillId" value={s.id} />
											<button
												name="status"
												value={nextStatus(cur)}
												class="grid size-9 place-items-center rounded text-sm font-bold ring-1 ring-slate-200 transition ring-inset {cellCls[
													cur
												]}"
												title="{a.name} — {s.name}: {statusLabel[cur]}"
												>{#if cur === 'mastered'}✓{:else if cur === 'working'}<span
														class="size-2.5 rounded-full bg-amber-500"
													></span>{/if}</button
											>
										</form>
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<div class="mt-2 flex gap-4 text-xs text-slate-500">
				<span
					><span class="inline-block size-3 rounded bg-white align-middle ring-1 ring-slate-200"
					></span> Not started</span
				>
				<span
					><span class="inline-block size-3 rounded bg-amber-100 align-middle ring-1 ring-amber-200"
					></span> Working on</span
				>
				<span
					><span class="inline-block size-3 rounded bg-emerald-500 align-middle"></span> Mastered</span
				>
				<span><span class="text-amber-600">●</span> Own level differs from the {word}'s</span>
			</div>
		{/if}
	</div>
</section>
