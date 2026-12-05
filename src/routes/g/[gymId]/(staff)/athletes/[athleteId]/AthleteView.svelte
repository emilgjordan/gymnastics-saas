<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll, pushState } from '$app/navigation';
	import { page } from '$app/state';
	import SkillBoard from '$lib/components/SkillBoard.svelte';
	import HistoryList from '$lib/components/history/HistoryList.svelte';
	import SkillHistoryDrawer from '$lib/components/history/SkillHistoryDrawer.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import MoveUpOffer, { type Offer } from '$lib/components/groups/MoveUpOffer.svelte';
	import { submit } from '$lib/forms';
	import { createOptimistic } from '$lib/optimistic.svelte';
	import { nextLevelOf, summarize, type SkillStatus } from '$lib/progress';
	import type { LatestNote } from '$lib/history';
	import type { PageData } from './$types';

	let {
		v,
		athlete,
		editing = $bindable()
	}: {
		v: Awaited<PageData['view']>;
		athlete: PageData['athlete'];
		editing: boolean;
	} = $props();
	const c = $derived(v.curriculum);
	const multi = $derived(c.programs.length > 1);
	const currentLevelIds = $derived(
		Object.fromEntries(athlete.levels.map((l) => [l.programId, l.levelId]))
	);
	const groupIds = $derived(new Set(athlete.groups.map((g) => g.id)));
	const joinable = $derived(v.groups.filter((g) => !groupIds.has(g.id)));
	let copied = $state(false);
	let offer = $state<Offer | null>(null);

	// Status clicks show instantly (incl. the progress card); the server catches up in the background.
	const opt = createOptimistic<SkillStatus>(() => v.statuses);
	const statuses = $derived.by(() => {
		const entries = Object.entries(opt.overrides);
		if (!entries.length) return v.statuses;
		const out = { ...v.statuses };
		for (const [id, status] of entries) {
			const prev = out[id];
			out[id] = {
				status,
				masteredAt:
					status === 'mastered'
						? prev?.status === 'mastered'
							? prev.masteredAt
							: new Date()
						: null
			};
		}
		return out;
	});
	// One progress card per program the athlete has a level in.
	const cards = $derived(
		athlete.levels.map((l) => ({
			...l,
			progress: summarize(
				c.skills
					.filter((s) => s.levelId === l.levelId)
					.map((s) => statuses[s.id]?.status ?? 'not_started')
			),
			next: nextLevelOf(c.levels, l.levelId)
		}))
	);

	// New notes show on the card instantly, the same way.
	const noteOpt = createOptimistic<LatestNote>(() => v.latestNotes);
	const latestNotes = $derived(
		Object.keys(noteOpt.overrides).length
			? { ...v.latestNotes, ...noteOpt.overrides }
			: v.latestNotes
	);

	const athleteBase = $derived(`/g/${page.params.gymId}/athletes/${athlete.id}`);
	const skillHref = (skillId: string) => `${athleteBase}/skills/${skillId}`;

	function openHistory(skillId: string, e: MouseEvent) {
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		pushState(skillHref(skillId), { skillHistory: { athleteId: athlete.id, skillId } });
	}

	async function copy(text: string) {
		await navigator.clipboard.writeText(text);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}
</script>

{#if editing}
	<form
		method="POST"
		action="?/update"
		class="mt-4 grid gap-4 card p-5 sm:grid-cols-2"
		use:enhance={submit({ reset: false, success: 'Saved', onSuccess: () => (editing = false) })}
	>
		<div>
			<label class="label" for="name">Name</label>
			<input class="input" id="name" name="name" value={athlete.name} required />
		</div>
		<div>
			<label class="label" for="birthYear">Birth year</label>
			<input
				class="input"
				id="birthYear"
				name="birthYear"
				type="number"
				value={athlete.birthYear ?? ''}
			/>
		</div>
		{#each c.programs as p (p.id)}
			<div>
				<label class="label" for="level-{p.id}">{multi ? `Level in ${p.name}` : 'Level'}</label>
				<select
					class="input"
					id="level-{p.id}"
					name="level:{p.id}"
					value={currentLevelIds[p.id] ?? ''}
				>
					<option value="">No level</option>
					{#each c.levels.filter((l) => l.programId === p.id) as l (l.id)}<option value={l.id}
							>{l.name}</option
						>{/each}
				</select>
			</div>
		{/each}
		<div class="sm:col-span-2">
			<label class="label" for="notes">Coach notes</label>
			<textarea class="input" id="notes" name="notes" rows="3">{athlete.notes ?? ''}</textarea>
		</div>
		<div class="flex justify-between sm:col-span-2">
			<button
				class="btn-danger"
				formaction="?/delete"
				onclick={(e) => {
					if (!confirm(`Delete ${athlete.name} and all their progress? This can't be undone.`))
						e.preventDefault();
				}}>Delete athlete</button
			>
			<button class="btn-primary">Save</button>
		</div>
	</form>
{/if}

<MoveUpOffer bind:offer />

<div class="mt-6 grid gap-4 lg:grid-cols-3">
	<div class="space-y-4 lg:col-span-2">
		{#each cards as l (l.programId)}
			{@const current = l.progress}
			{@const label = multi ? `${l.programName} · ${l.levelName}` : l.levelName}
			<div class="card p-5">
				<div class="flex items-baseline justify-between">
					<p class="text-xs font-medium text-slate-500">Progress in {label}</p>
					<p class="text-xs text-slate-500">
						{current.mastered} mastered · {current.working} working on · {current.total} skills
					</p>
				</div>
				<p class="mt-1 text-3xl font-semibold">{current.percent}%</p>
				<div class="mt-3">
					<ProgressBar
						mastered={current.mastered}
						working={current.working}
						total={current.total}
					/>
				</div>
				{#if current.complete && l.next}
					<form
						method="POST"
						action="?/moveUp"
						use:enhance={submit({
							success: (r) =>
								`🎉 Moved up to ${r.type === 'success' ? r.data?.movedUp?.levelName : ''}!`,
							onSuccess: (r) => {
								if (r.type === 'success' && r.data?.movedUp) offer = r.data.movedUp as Offer;
							}
						})}
						class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200 ring-inset"
					>
						<input type="hidden" name="programId" value={l.programId} />
						<p class="text-sm text-emerald-800">
							<span class="font-semibold">Ready to move up!</span> Every {l.levelName} skill is mastered.
						</p>
						<button class="btn-primary bg-emerald-600 hover:bg-emerald-500"
							>Move to {l.next.name}</button
						>
					</form>
				{:else if current.complete}
					<p class="mt-4 text-sm text-emerald-700">All skills in the top level are mastered. 🏆</p>
				{/if}
			</div>
		{:else}
			<div class="card p-5">
				<p class="text-sm text-slate-600">
					This athlete has no level yet. <button
						class="text-indigo-600 hover:underline"
						onclick={() => (editing = true)}>Assign one</button
					> to track level progress.
				</p>
			</div>
		{/each}

		<div class="card p-5">
			<p class="text-xs font-medium text-slate-500">Classes & teams</p>
			{#if athlete.groups.length}
				<ul class="mt-2 divide-y divide-slate-100">
					{#each athlete.groups as g (g.id)}
						<li class="flex items-center justify-between gap-2 py-1.5 text-sm">
							<a
								class="font-medium hover:text-indigo-600"
								href="/g/{page.params.gymId}/{g.kind === 'class' ? 'classes' : 'teams'}/{g.id}"
								>{g.name}</a
							>
							<span class="flex-1 text-xs text-slate-400"
								>{g.kind === 'class' ? 'Class' : 'Team'} · since {new Date(
									g.joinedOn
								).toLocaleDateString()}</span
							>
							<form
								method="POST"
								action="?/leaveGroup"
								use:enhance={submit({ success: `Removed from ${g.name}` })}
							>
								<input type="hidden" name="groupId" value={g.id} />
								<button class="text-xs text-slate-400 hover:text-red-600">Remove</button>
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-2 text-sm text-slate-600">Not in any class or team.</p>
			{/if}
			{#if joinable.length}
				<form
					method="POST"
					action="?/joinGroup"
					use:enhance={submit({ success: 'Added' })}
					class="mt-3 flex gap-2"
				>
					<select name="groupId" class="input py-1.5" aria-label="Class or team">
						{#each ['class', 'team'] as k (k)}
							{@const gs = joinable.filter((g) => g.kind === k)}
							{#if gs.length}<optgroup label={k === 'class' ? 'Classes' : 'Teams'}
									>{#each gs as g (g.id)}<option value={g.id}>{g.name}</option>{/each}</optgroup
								>{/if}
						{/each}
					</select>
					<button class="btn-secondary btn-sm">Add</button>
				</form>
			{/if}
			{#if athlete.pastGroups.length}
				<details class="mt-3 text-sm">
					<summary class="cursor-pointer text-xs text-slate-500"
						>Past classes & teams ({athlete.pastGroups.length})</summary
					>
					<ul class="mt-1 space-y-0.5 text-xs text-slate-600">
						{#each athlete.pastGroups as g, i (i)}
							<li>
								{g.name} · {new Date(g.joinedOn).toLocaleDateString()} – {new Date(
									g.leftOn!
								).toLocaleDateString()}
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	</div>

	<div class="self-start card p-5">
		<p class="text-xs font-medium text-slate-500">Athlete login</p>
		{#if v.login}
			<p class="mt-2 text-sm">Linked to <span class="font-medium">{v.login.email}</span></p>
			<form
				method="POST"
				action="?/unlink"
				use:enhance={submit({ success: 'Login unlinked' })}
				class="mt-3"
			>
				<button
					class="btn-ghost btn-sm text-red-600"
					onclick={(e) => {
						if (!confirm('Remove this login from the athlete?')) e.preventDefault();
					}}>Unlink login</button
				>
			</form>
		{:else if v.inviteUrl}
			<p class="mt-2 text-sm text-slate-600">
				Share this link with {athlete.name.split(' ')[0]} (or their parent) so they can log in and see
				their progress:
			</p>
			<div class="mt-2 flex gap-2">
				<input
					class="input py-1 text-xs"
					readonly
					value={v.inviteUrl}
					onfocus={(e) => e.currentTarget.select()}
				/>
				<button class="btn-secondary btn-sm" onclick={() => copy(v.inviteUrl!)}
					>{copied ? 'Copied!' : 'Copy'}</button
				>
			</div>
			<form
				method="POST"
				action="?/invite"
				use:enhance={submit({ success: 'New link created' })}
				class="mt-2"
			>
				<button class="text-xs text-slate-500 hover:underline">Generate a new link</button>
			</form>
		{:else}
			<p class="mt-2 text-sm text-slate-600">
				Let this athlete log in to follow their own progress.
			</p>
			<form
				method="POST"
				action="?/invite"
				use:enhance={submit({ success: 'Invite link created' })}
				class="mt-3"
			>
				<button class="btn-secondary btn-sm">Create invite link</button>
			</form>
		{/if}
	</div>
</div>

{#if athlete.notes && !editing}
	<div class="mt-4 card p-4 text-sm text-slate-700">
		<span class="text-xs font-medium text-slate-500">Coach notes · </span>{athlete.notes}
	</div>
{/if}

<h2 class="mt-8 mb-3 font-semibold">Skills</h2>
<SkillBoard
	programs={c.programs}
	levels={c.levels}
	events={c.events}
	skills={c.skills}
	{statuses}
	{currentLevelIds}
	editable
	onStatus={(skillId) => opt.enhance(skillId, (fd) => String(fd.get('status')) as SkillStatus)}
	{latestNotes}
	onNote={(skillId) =>
		noteOpt.enhance(skillId, (fd) => ({
			body: String(fd.get('note') ?? '').trim(),
			at: new Date()
		}))}
	historyHref={skillHref}
	onHistory={openHistory}
/>

<SkillHistoryDrawer
	athleteId={athlete.id}
	base={athleteBase}
	skills={c.skills}
	levels={c.levels}
	events={c.events}
	{statuses}
	canPost
	me={page.data.user?.name}
	onChanged={() => invalidateAll()}
/>

<section class="mt-8 card">
	<div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
		<h2 class="font-semibold">History</h2>
		<a href="{athleteBase}/history" class="text-sm text-indigo-600 hover:underline"
			>See full history →</a
		>
	</div>
	<div class="px-4 py-3">
		{#key v.history}
			<HistoryList
				initial={v.history}
				endpoint="{athleteBase}/history/entries"
				actionUrl={athleteBase}
				showSkill
				{skillHref}
				paginate={false}
				empty="No history yet. Status changes and notes will appear here."
				onChanged={() => invalidateAll()}
			/>
		{/key}
	</div>
</section>
