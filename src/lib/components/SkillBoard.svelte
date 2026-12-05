<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { submit } from '$lib/forms';
	import ProgressBar from './ProgressBar.svelte';
	import StatusBadge from './StatusBadge.svelte';
	import { statusLabel, statusOrder, summarize, type SkillStatus } from '$lib/progress';
	import { shortDate, type LatestNote } from '$lib/history';

	type Lvl = { id: string; name: string; programId: string };
	type Prog = { id: string; name: string };
	type Ev = { id: string; name: string };
	type Sk = {
		id: string;
		name: string;
		description: string | null;
		levelId: string;
		apparatusId: string;
	};
	type St = { status: SkillStatus; masteredAt: Date | string | null };

	let {
		programs,
		levels,
		events,
		skills,
		statuses,
		currentLevelIds,
		editable = false,
		onStatus,
		latestNotes = {},
		historyHref,
		onHistory,
		onNote
	}: {
		programs: Prog[];
		levels: Lvl[];
		events: Ev[];
		skills: Sk[];
		statuses: Record<string, St>;
		/** The athlete's level in each program (programId -> levelId). */
		currentLevelIds: Record<string, string>;
		editable?: boolean;
		/** Optimistic handler for status buttons; falls back to a plain reload when omitted. */
		onStatus?: (skillId: string) => SubmitFunction;
		/** Latest note per skill id, shown on the card. */
		latestNotes?: Record<string, LatestNote>;
		/** URL of a skill's history page; shows a "History" link on each card. */
		historyHref?: (skillId: string) => string;
		/** Intercepts a plain click on "History" (e.g. to open it in a drawer). */
		onHistory?: (skillId: string, e: MouseEvent) => void;
		/** Optimistic handler for adding a note (posts to `?/addEntry`). */
		onNote?: (skillId: string) => SubmitFunction;
	} = $props();

	const isCurrent = (id: string) => Object.values(currentLevelIds).includes(id);
	// Levels with no skills (and programs left with no levels) are hidden, unless it is the
	// athlete's own level: there is nothing to track in them.
	const shownLevels = $derived.by(() => {
		const withSkills = new Set(skills.map((s) => s.levelId));
		return levels.filter((l) => withSkills.has(l.id) || isCurrent(l.id));
	});
	const shownPrograms = $derived(
		programs.filter((p) => shownLevels.some((l) => l.programId === p.id))
	);

	// Program tabs only show with more than one program. Start on the first program the
	// athlete has a level in, at that level.
	// svelte-ignore state_referenced_locally
	let selectedProgram = $state(
		shownPrograms.find((p) => currentLevelIds[p.id])?.id ?? shownPrograms[0]?.id ?? null
	);
	// svelte-ignore state_referenced_locally
	let selected = $state(
		(selectedProgram && currentLevelIds[selectedProgram]) ||
			shownLevels.find((l) => l.programId === selectedProgram)?.id ||
			null
	);
	const programLevels = $derived(shownLevels.filter((l) => l.programId === selectedProgram));

	function pickProgram(id: string) {
		selectedProgram = id;
		selected = currentLevelIds[id] ?? shownLevels.find((l) => l.programId === id)?.id ?? null;
	}
	let filter = $state<'all' | SkillStatus>('all');
	let editingNote = $state<string | null>(null);
	/** Text of a note whose save failed, so it isn't lost. */
	let drafts = $state<Record<string, string>>({});

	function noteSubmit(skillId: string): SubmitFunction {
		const inner = onNote
			? onNote(skillId)
			: submit({ reset: false, success: 'Note added', onSuccess: () => (editingNote = null) });
		return (input) => {
			const text = String(input.formData.get('note') ?? '').trim();
			if (!text) return input.cancel();
			drafts[skillId] = text;
			if (onNote) editingNote = null; // optimistic: the card shows the note right away
			const after = inner(input);
			return async (opts) => {
				if (opts.result.type === 'success') delete drafts[skillId];
				else if (onNote) editingNote = skillId;
				const cb = await after;
				if (typeof cb === 'function') await cb(opts);
			};
		};
	}

	const statusOf = (id: string): SkillStatus => statuses[id]?.status ?? 'not_started';

	const perLevel = $derived.by(() => {
		const byLevel: Record<string, SkillStatus[]> = {};
		for (const s of skills) (byLevel[s.levelId] ??= []).push(statusOf(s.id));
		return Object.fromEntries(levels.map((l) => [l.id, summarize(byLevel[l.id] ?? [])]));
	});

	const groups = $derived(
		events
			.map((e) => ({
				event: e,
				skills: skills.filter(
					(s) =>
						s.levelId === selected &&
						s.apparatusId === e.id &&
						(filter === 'all' || statusOf(s.id) === filter)
				)
			}))
			.filter((g) => g.skills.length > 0)
	);

	const segCls: Record<SkillStatus, string> = {
		not_started: 'bg-slate-600 text-white',
		working: 'bg-amber-500 text-white',
		mastered: 'bg-emerald-600 text-white'
	};
</script>

{#if shownLevels.length === 0}
	<p class="muted">No levels have been set up yet.</p>
{:else}
	{#if shownPrograms.length > 1}
		<div class="mb-3 inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-sm">
			{#each shownPrograms as p (p.id)}
				<button
					type="button"
					class="rounded-md px-3 py-1.5 font-medium {selectedProgram === p.id
						? 'bg-white shadow-sm'
						: 'text-slate-600'}"
					onclick={() => pickProgram(p.id)}>{p.name}</button
				>
			{/each}
		</div>
	{/if}
	<!-- Scrolls sideways; the padding keeps the selected ring and focus outline from being clipped. -->
	<div class="-mx-1.5 -mt-1.5 flex gap-2 overflow-x-auto px-1.5 pt-1.5 pb-2">
		{#each programLevels as l (l.id)}
			{@const p = perLevel[l.id]}
			<button
				type="button"
				onclick={() => (selected = l.id)}
				aria-pressed={selected === l.id}
				class="min-w-36 shrink-0 rounded-xl border px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 {selected ===
				l.id
					? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500'
					: 'border-slate-200 bg-white hover:border-slate-300'}"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-sm font-semibold">{l.name}</span>
					{#if isCurrent(l.id)}
						<span
							class="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white uppercase"
							>Current</span
						>
					{:else if p.complete}
						<span class="text-emerald-600" title="All mastered">✓</span>
					{/if}
				</div>
				<div class="mt-2">
					<ProgressBar size="sm" mastered={p.mastered} working={p.working} total={p.total} />
				</div>
				<p class="mt-1 text-xs text-slate-500">{p.mastered}/{p.total} mastered</p>
			</button>
		{/each}
	</div>

	<div class="mt-4 flex flex-wrap items-center gap-2">
		<span class="text-xs font-medium text-slate-500">Show:</span>
		{#each ['all', ...statusOrder] as f (f)}
			<button
				type="button"
				class="rounded-full px-3 py-1 text-xs font-medium {filter === f
					? 'bg-slate-900 text-white'
					: 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}"
				onclick={() => (filter = f as typeof filter)}
			>
				{f === 'all' ? 'All' : statusLabel[f as SkillStatus]}
			</button>
		{/each}
	</div>

	<div class="mt-4 grid gap-4 md:grid-cols-2">
		{#each groups as g (g.event.id)}
			<section class="overflow-hidden card">
				<h3
					class="border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-sm font-semibold text-slate-700"
				>
					{g.event.name}
				</h3>
				<ul class="divide-y divide-slate-100">
					{#each g.skills as s (s.id)}
						{@const st = statusOf(s.id)}
						{@const rec = statuses[s.id]}
						{@const note = latestNotes[s.id]}
						<li class="px-4 py-3">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<div class="min-w-0">
									<p class="text-sm font-medium text-slate-900">{s.name}</p>
									{#if s.description}<p class="text-xs text-slate-500">{s.description}</p>{/if}
								</div>
								{#if editable}
									<form
										method="POST"
										action="?/setStatus"
										use:enhance={onStatus ? onStatus(s.id) : submit({ reset: false })}
									>
										<input type="hidden" name="skillId" value={s.id} />
										<div
											class="inline-flex overflow-hidden rounded-lg ring-1 ring-slate-200"
											role="group"
											aria-label="Status for {s.name}"
										>
											{#each statusOrder as opt (opt)}
												<button
													name="status"
													value={opt}
													class="px-2.5 py-1 text-xs font-medium transition {st === opt
														? segCls[opt]
														: 'bg-white text-slate-600 hover:bg-slate-50'}"
													aria-pressed={st === opt}
												>
													{opt === 'not_started'
														? 'Not yet'
														: opt === 'working'
															? 'Working'
															: 'Mastered'}
												</button>
											{/each}
										</div>
									</form>
								{:else}
									<StatusBadge status={st} />
								{/if}
							</div>

							{#if editingNote === s.id}
								<form
									method="POST"
									action="?/addEntry"
									class="mt-2 flex gap-2"
									use:enhance={noteSubmit(s.id)}
								>
									<input type="hidden" name="skillId" value={s.id} />
									<label class="sr-only" for="note-{s.id}">New note for {s.name}</label>
									<!-- svelte-ignore a11y_autofocus -->
									<input
										id="note-{s.id}"
										class="input py-1 text-xs"
										name="note"
										value={drafts[s.id] ?? ''}
										maxlength="2000"
										required
										placeholder="New note (e.g. needs a spot, work on arms)"
										autofocus
										onkeydown={(e) => e.key === 'Escape' && (editingNote = null)}
									/>
									<button class="btn-primary btn-sm">Add</button>
									<button
										type="button"
										class="btn-ghost btn-sm"
										onclick={() => (editingNote = null)}>Cancel</button
									>
								</form>
							{:else if note || rec?.masteredAt || editable || historyHref}
								<div
									class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500"
								>
									{#if note}<span class="min-w-0 italic"
											>“{note.body}”
											<span class="text-slate-400 not-italic">· {shortDate(note.at)}</span></span
										>{/if}
									{#if st === 'mastered' && rec?.masteredAt}<span
											>Mastered {shortDate(rec.masteredAt)}</span
										>{/if}
									{#if editable}
										<button
											type="button"
											class="text-indigo-600 hover:underline"
											onclick={() => (editingNote = s.id)}
										>
											Add note
										</button>
									{/if}
									{#if historyHref}
										<a
											href={historyHref(s.id)}
											class="text-indigo-600 hover:underline"
											onclick={(e) => onHistory?.(s.id, e)}>History</a
										>
									{/if}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<div class="md:col-span-2">
				<p class="muted rounded-xl border border-dashed border-slate-300 p-8 text-center">
					{filter === 'all'
						? 'No skills in this level yet.'
						: `No skills marked “${statusLabel[filter as SkillStatus]}” in this level.`}
				</p>
			</div>
		{/each}
	</div>
{/if}
