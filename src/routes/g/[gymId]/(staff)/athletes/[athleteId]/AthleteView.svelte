<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll, pushState } from '$app/navigation';
	import { page } from '$app/state';
	import SkillBoard from '$lib/components/SkillBoard.svelte';
	import HistoryList from '$lib/components/history/HistoryList.svelte';
	import SkillHistoryDrawer from '$lib/components/history/SkillHistoryDrawer.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import MoveUpOffer, { type Offer } from '$lib/components/groups/MoveUpOffer.svelte';
	import GroupOptions from '$lib/components/groups/GroupOptions.svelte';
	import LevelSelect from '$lib/components/groups/LevelSelect.svelte';
	import { submit } from '$lib/forms';
	import { groupHref } from '$lib/groups';
	import { shortDate } from '$lib/history';
	import { relationLabel } from '$lib/family';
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
	let copied = $state<string | null>(null);
	let inviteFor = $state<'guardian' | 'self'>('guardian');
	const isOwner = $derived(page.data.role === 'owner');
	const firstName = $derived(athlete.name.split(' ')[0]);
	const selfBlocked = $derived(athlete.selfInvite === 'parent_only' || v.refusal);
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

	async function copy(id: string, text: string) {
		await navigator.clipboard.writeText(text);
		copied = id;
		setTimeout(() => (copied = null), 2000);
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
				<LevelSelect
					programs={[p]}
					levels={c.levels.filter((l) => l.programId === p.id)}
					id="level-{p.id}"
					name="level:{p.id}"
					value={currentLevelIds[p.id] ?? ''}
					none="No level"
				/>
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

<div class="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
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
								href={groupHref(`/g/${page.params.gymId}`, g)}>{g.name}</a
							>
							<span class="flex-1 text-xs text-slate-400"
								>{g.kind === 'class' ? 'Class' : 'Team'} · since {shortDate(g.joinedOn)}</span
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
						<GroupOptions groups={joinable} />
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
								{g.name} · {shortDate(g.joinedOn)} – {shortDate(g.leftOn!)}
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	</div>

	<div class="self-start card p-5">
		<p class="text-xs font-medium text-slate-500">Family logins</p>
		{#if isOwner}
			{#if v.logins.length}
				<ul class="mt-2 space-y-2">
					{#each v.logins as l (l.userId)}
						<li class="flex items-start gap-2 text-sm">
							<div class="min-w-0 flex-1">
								<p class="font-medium">
									{l.name}
									<span class="text-xs font-normal text-slate-500"
										>({relationLabel(l.relation)})</span
									>
								</p>
								<p class="truncate text-xs text-slate-500">{l.email}</p>
								{#if !l.confirmed}
									<p class="text-xs text-amber-700">Linked before confirmations</p>
								{/if}
							</div>
							<form
								method="POST"
								action="?/unlink"
								use:enhance={submit({ success: 'Login removed' })}
							>
								<input type="hidden" name="userId" value={l.userId} />
								<button
									class="text-xs text-slate-400 hover:text-red-600"
									onclick={(e) => {
										if (!confirm(`Remove ${l.name}'s access to ${athlete.name}?`))
											e.preventDefault();
									}}>Remove</button
								>
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-2 text-sm text-slate-600">No one is following {firstName} yet.</p>
			{/if}
		{:else}
			<p class="mt-2 text-sm text-slate-600">
				{v.loginCount === 0
					? `No one is following ${firstName} yet.`
					: `${v.loginCount} family ${v.loginCount === 1 ? 'login' : 'logins'}.`}
			</p>
		{/if}

		{#if v.invites.length}
			<ul class="mt-4 space-y-3 border-t border-slate-100 pt-3">
				{#each v.invites as i (i.id)}
					<li class="text-sm">
						<p class="text-xs font-medium text-slate-500">
							{i.relation === 'self'
								? `Invite for ${firstName}`
								: 'Invite for a parent or guardian'}
						</p>
						{#if i.refused}
							<p class="mt-1 text-xs text-slate-600">
								Someone who opened this link said they were under 13, so no account was made. Send a
								parent invite instead.
							</p>
							{#if isOwner}
								<form
									method="POST"
									action="?/revokeInvite"
									use:enhance={submit({ success: 'Cleared' })}
									class="mt-1"
								>
									<input type="hidden" name="id" value={i.id} />
									<button
										class="text-xs text-slate-400 hover:text-red-600"
										onclick={(e) => {
											if (
												!confirm(
													`Only clear this if you know ${firstName} is now 13 or older. It lets you send ${firstName} their own link again.`
												)
											)
												e.preventDefault();
										}}>Clear</button
									>
								</form>
							{/if}
						{:else if i.url}
							<div class="mt-1 flex gap-2">
								<input
									class="input py-1 text-xs"
									readonly
									value={i.url}
									onfocus={(e) => e.currentTarget.select()}
								/>
								<button class="btn-secondary btn-sm" onclick={() => copy(i.id, i.url!)}
									>{copied === i.id ? 'Copied!' : 'Copy'}</button
								>
							</div>
							<div class="mt-1 flex items-center gap-3 text-xs text-slate-400">
								<span>Works once · expires {shortDate(i.expiresAt)}</span>
								<form
									method="POST"
									action="?/revokeInvite"
									use:enhance={submit({ success: 'Invite revoked' })}
								>
									<input type="hidden" name="id" value={i.id} />
									<button class="hover:text-red-600">Revoke</button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		<form
			method="POST"
			action="?/invite"
			use:enhance={submit({
				success: 'Invite link created',
				reset: false,
				onSuccess: () => (inviteFor = 'guardian')
			})}
			class="mt-4 space-y-2 border-t border-slate-100 pt-3"
		>
			<p class="text-xs font-medium text-slate-500">Who is this link for?</p>
			<label class="flex items-center gap-2 text-sm">
				<input type="radio" name="relation" value="guardian" bind:group={inviteFor} />
				A parent or guardian
			</label>
			<label class="flex items-center gap-2 text-sm" class:text-slate-400={selfBlocked}>
				<input
					type="radio"
					name="relation"
					value="self"
					bind:group={inviteFor}
					disabled={selfBlocked}
				/>
				{firstName} themselves
			</label>
			{#if athlete.selfInvite === 'parent_only'}
				<p class="text-xs text-slate-500">
					{firstName} is under 13 (born {athlete.birthYear}), so only a parent can have a login.
				</p>
			{:else if v.refusal}
				<p class="text-xs text-slate-500">
					Someone who opened an earlier link for {firstName} said they were under 13.
				</p>
			{:else if inviteFor === 'self' && athlete.selfInvite === 'needs_staff_confirmation'}
				<label class="flex items-start gap-2 text-sm">
					<input type="checkbox" name="confirm13" required class="mt-0.5" />
					<span
						>This athlete is 13 or older
						<span class="block text-xs text-slate-500"
							>{athlete.birthYear
								? `Born in ${athlete.birthYear}, so 13 only after this year's birthday.`
								: 'No birth year on file.'}</span
						></span
					>
				</label>
			{/if}
			<button class="btn-secondary btn-sm">Create invite link</button>
		</form>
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
