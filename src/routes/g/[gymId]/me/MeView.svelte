<script lang="ts">
	import { pushState } from '$app/navigation';
	import { page } from '$app/state';
	import SkillBoard from '$lib/components/SkillBoard.svelte';
	import HistoryList from '$lib/components/history/HistoryList.svelte';
	import SkillHistoryDrawer from '$lib/components/history/SkillHistoryDrawer.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import { summarize } from '$lib/progress';
	import { formatMeeting } from '$lib/schedule';
	import type { PageData } from './$types';

	let { me }: { me: Awaited<PageData['me']> } = $props();
	const c = $derived(me.curriculum);
	const multi = $derived(c.programs.length > 1);
	const levelById = $derived(new Map(c.levels.map((l) => [l.id, l])));
	const programName = $derived(Object.fromEntries(c.programs.map((p) => [p.id, p.name])));
	const base = (athleteId: string) => `/g/${page.params.gymId}/me/${athleteId}`;

	function openHistory(athleteId: string) {
		return (skillId: string, e: MouseEvent) => {
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			pushState(`${base(athleteId)}/skills/${skillId}`, { skillHistory: { athleteId, skillId } });
		};
	}
</script>

{#if me.profiles.length === 0}
	<div class="mx-auto max-w-lg card p-8 text-center">
		<h1 class="text-xl font-semibold">You're in!</h1>
		<p class="mt-2 muted">
			No athlete is linked to your login yet. Ask your gym to send you an invite link.
		</p>
	</div>
{/if}

{#each me.profiles as p (p.athlete.id)}
	{@const cards = c.programs
		.filter((pr) => p.levels[pr.id])
		.map((pr) => {
			const lvl = levelById.get(p.levels[pr.id])!;
			const lvlSkills = c.skills.filter((s) => s.levelId === lvl.id);
			return {
				programId: pr.id,
				title: multi ? `${programName[pr.id]} · ${lvl.name}` : lvl.name,
				prog: summarize(lvlSkills.map((s) => p.statuses[s.id]?.status ?? 'not_started')),
				working: lvlSkills.filter((s) => p.statuses[s.id]?.status === 'working')
			};
		})}
	{@const working = cards.flatMap((x) => x.working)}
	{@const totalMastered = Object.values(p.statuses).filter((s) => s.status === 'mastered').length}
	{@const first = p.athlete.name.split(' ')[0]}
	<div class="mb-12">
		<h1 class="page-title">{p.self ? `Hi, ${first}! 👋` : `${first}'s progress`}</h1>
		<p class="mt-1 muted">
			{cards.length ? cards.map((x) => x.title).join(' · ') : 'No level assigned yet'}
			· {totalMastered} skill{totalMastered === 1 ? '' : 's'} mastered
		</p>

		{#if p.groups.length}
			<section class="mt-6 card">
				<h2 class="border-b border-slate-100 px-5 py-3 font-semibold">
					{p.self ? 'My' : `${first}'s`} classes & teams
				</h2>
				<ul class="divide-y divide-slate-100">
					{#each p.groups as g (g.id)}
						<li
							class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm"
						>
							<div>
								<p class="font-medium">{g.name}</p>
								<p class="text-xs text-slate-500">
									{g.kind === 'class' ? 'Class' : 'Team'}{g.levelId && levelById.get(g.levelId)
										? ` · ${levelById.get(g.levelId)?.label}`
										: ''}{g.coaches.length
										? ` · ${g.coaches.length === 1 ? 'Coach' : 'Coaches'} ${g.coaches.join(', ')}`
										: ''}
								</p>
							</div>
							<p class="text-slate-700">
								{g.meetings.length ? g.meetings.map(formatMeeting).join(', ') : ''}
							</p>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<div class="mt-6 grid gap-4 {cards.length > 1 ? 'md:grid-cols-2' : ''}">
			{#each cards as x (x.programId)}
				{@const prog = x.prog}
				<div class="card p-5">
					<p class="text-xs font-medium text-slate-500">Progress in {x.title}</p>
					<p class="mt-1 text-3xl font-semibold">{prog.percent}%</p>
					<div class="mt-3">
						<ProgressBar mastered={prog.mastered} working={prog.working} total={prog.total} />
					</div>
					<p class="mt-2 text-sm text-slate-600">
						{prog.mastered} mastered · {prog.working} working on · {prog.total -
							prog.mastered -
							prog.working} to go
					</p>
					{#if prog.complete}
						<p class="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
							🎉 {p.self
								? "You've mastered every skill in this level! Talk to your coach about moving up."
								: `${first} has mastered every skill in this level! Ask ${first}'s coach about moving up.`}
						</p>
					{/if}
				</div>
			{:else}
				<div class="card p-5">
					<p class="text-sm text-slate-600">
						{p.self
							? "Your coach hasn't set your level yet."
							: `${first}'s coach hasn't set a level yet.`}
					</p>
				</div>
			{/each}
		</div>

		{#if working.length}
			<section class="mt-6 card p-5">
				<h2 class="font-semibold">Currently working on</h2>
				<ul class="mt-3 flex flex-wrap gap-2">
					{#each working as s (s.id)}
						<li
							class="rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-800 ring-1 ring-amber-200 ring-inset"
						>
							{s.name}{#if p.latestNotes[s.id]}<span class="text-amber-600"
									>&nbsp;— {p.latestNotes[s.id].body}</span
								>{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<h2 class="mt-8 mb-3 font-semibold">All skills</h2>
		<SkillBoard
			programs={c.programs}
			levels={c.levels}
			events={c.events}
			skills={c.skills}
			statuses={p.statuses}
			currentLevelIds={p.levels}
			latestNotes={p.latestNotes}
			historyHref={(skillId) => `${base(p.athlete.id)}/skills/${skillId}`}
			onHistory={openHistory(p.athlete.id)}
		/>

		<SkillHistoryDrawer
			athleteId={p.athlete.id}
			base={base(p.athlete.id)}
			skills={c.skills}
			levels={c.levels}
			events={c.events}
			statuses={p.statuses}
			canPost={false}
		/>

		<section class="mt-8 card">
			<div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
				<h2 class="font-semibold">Recent progress</h2>
				<a href="{base(p.athlete.id)}/history" class="text-sm text-indigo-600 hover:underline"
					>See full history →</a
				>
			</div>
			<div class="px-4 py-3">
				{#key p.history}
					<HistoryList
						initial={p.history}
						endpoint="{base(p.athlete.id)}/history/entries"
						showSkill
						skillHref={(skillId) => `${base(p.athlete.id)}/skills/${skillId}`}
						paginate={false}
						empty="No progress recorded yet."
					/>
				{/key}
			</div>
		</section>
	</div>
{/each}
