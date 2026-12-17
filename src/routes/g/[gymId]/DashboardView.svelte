<script lang="ts">
	import { onMount } from 'svelte';
	import ActivityList from '$lib/components/ActivityList.svelte';
	import ProgressBar from '$lib/components/ProgressBar.svelte';
	import {
		byNextMeeting,
		formatMeeting,
		meetsToday,
		todaysMeetings,
		type Meeting,
		type TimeZone
	} from '$lib/schedule';
	import type { PageData } from './$types';

	let {
		d,
		gymId,
		role,
		timeZone
	}: { d: Awaited<PageData['dashboard']>; gymId: string; role: string; timeZone: TimeZone } =
		$props();
	const base = $derived(`/g/${gymId}`);
	const cards = $derived([
		{ label: 'Athletes', value: d.stats.athletes, href: `${base}/athletes` },
		{ label: 'Classes', value: d.stats.classes, href: `${base}/classes` },
		{ label: 'Teams', value: d.stats.teams, href: `${base}/teams` },
		{ label: 'Skills in curriculum', value: d.stats.skills, href: `${base}/curriculum` },
		{ label: 'Mastered (30 days)', value: d.stats.mastered30, href: null }
	]);

	// "Today" is the gym's day (the viewer's own if the gym has no time zone). Worked out in the
	// browser once mounted, so the clock is read when the page is seen, not when it was rendered.
	let now = $state<Date | null>(null);
	onMount(() => (now = new Date()));
	const classList = $derived.by(() => {
		if (!now) return { title: 'My classes', items: d.myClasses };
		if (d.myClasses.length)
			return { title: 'My classes', items: byNextMeeting(d.myClasses, timeZone, now) };
		const today = d.classes.filter((c) => meetsToday(c.meetings, timeZone, now!));
		return { title: "Today's classes", items: byNextMeeting(today, timeZone, now) };
	});
	const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
	const todaysTimes = (ms: Meeting[]) => (now ? todaysMeetings(ms, timeZone, now) : []);
</script>

{#snippet progress(g: { avg: number; athleteCount: number })}
	<div class="w-32 shrink-0">
		{#if g.athleteCount}
			<ProgressBar size="sm" mastered={g.avg} total={100} />
			<p class="mt-1 text-right text-xs whitespace-nowrap text-slate-500">
				Avg. {g.avg}% of level
			</p>
		{/if}
	</div>
{/snippet}

{#if d.stats.athletes === 0}
	<div class="mt-6 card p-6">
		<h2 class="font-semibold">Getting started</h2>
		<ol class="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
			<li>
				Review your <a class="text-indigo-600 hover:underline" href="{base}/curriculum"
					>levels and skills</a
				>.
			</li>
			<li>
				Create <a class="text-indigo-600 hover:underline" href="{base}/classes">classes</a> (e.g.
				Tue 4pm Beginner 1) and
				<a class="text-indigo-600 hover:underline" href="{base}/teams">teams</a> (e.g. Girls Level 3).
			</li>
			<li>
				Add <a class="text-indigo-600 hover:underline" href="{base}/athletes?new=1">athletes</a> and give
				each a level.
			</li>
			{#if role === 'owner'}<li>
					Invite your <a class="text-indigo-600 hover:underline" href="{base}/staff">coaches</a>.
				</li>{/if}
		</ol>
	</div>
{/if}

<div class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
	{#each cards as c (c.label)}
		<svelte:element
			this={c.href ? 'a' : 'div'}
			href={c.href}
			class="card p-5 {c.href ? 'hover:border-indigo-300' : ''}"
		>
			<p class="text-xs font-medium text-slate-500">{c.label}</p>
			<p class="mt-1 text-3xl font-semibold">{c.value}</p>
		</svelte:element>
	{/each}
</div>

<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
	<div class="space-y-6 lg:col-span-2">
		<section class="card">
			<div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
				<h2 class="font-semibold">{classList.title}</h2>
				<a href="{base}/classes" class="text-xs text-indigo-600 hover:underline">All classes</a>
			</div>
			<ul class="divide-y divide-slate-100">
				{#each classList.items as c (c.id)}
					{@const today = todaysTimes(c.meetings)}
					<li>
						<a
							href="{base}/classes/{c.id}"
							class="flex items-center gap-4 px-4 py-3 text-sm hover:bg-slate-50"
						>
							<div class="min-w-0 flex-1">
								<p class="font-medium">
									{c.name}
									{#if today.length}<span
											class="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase"
											>Today</span
										>{/if}
								</p>
								<p class="text-xs text-slate-500">
									{(today.length ? today : c.meetings).map(formatMeeting).join(', ') ||
										'No meeting times'} · {plural(c.athleteCount, 'athlete')}{c.ready
										? ` · ${c.ready} ready to move up`
										: ''}
								</p>
							</div>
							{@render progress(c)}
						</a>
					</li>
				{:else}
					<li class="px-4 py-6 text-center muted">
						{d.classes.length ? 'No classes today.' : 'No classes yet.'}
						<a href="{base}/classes" class="text-indigo-600 hover:underline"
							>{d.classes.length ? 'See all classes' : 'Create one'}</a
						>
					</li>
				{/each}
			</ul>
		</section>

		<section class="card">
			<div
				class="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-slate-100 px-4 py-3"
			>
				<h2 class="font-semibold">Ready to move up</h2>
				<span class="text-xs text-slate-500">Mastered every skill in their level</span>
			</div>
			{#if d.ready.length}
				<ul class="divide-y divide-slate-100">
					{#each d.ready as a (a.key)}
						<li>
							<a
								href="{base}/athletes/{a.id}"
								class="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50"
							>
								<span class="font-medium whitespace-nowrap">{a.name}</span>
								<span class="text-right text-slate-500"
									>{a.level} →
									<span class="font-medium whitespace-nowrap text-emerald-700">{a.next}</span></span
								>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="px-4 py-6 text-center muted">Nobody yet — keep going!</p>
			{/if}
		</section>

		<section class="card">
			<div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
				<h2 class="font-semibold">Teams</h2>
				<a href="{base}/teams" class="text-xs text-indigo-600 hover:underline">View all</a>
			</div>
			{#if d.teams.length}
				<ul class="divide-y divide-slate-100">
					{#each d.teams as t (t.id)}
						<li>
							<a
								href="{base}/teams/{t.id}"
								class="flex items-center gap-4 px-4 py-3 text-sm hover:bg-slate-50"
							>
								<div class="min-w-0 flex-1">
									<p class="font-medium">
										{t.name}
										{#if t.mine}<span
												class="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 uppercase"
												>My team</span
											>{/if}
									</p>
									<p class="text-xs text-slate-500">
										{t.athleteCount ? plural(t.athleteCount, 'athlete') : 'No athletes yet'}
									</p>
								</div>
								{@render progress(t)}
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="px-4 py-6 text-center muted">No teams yet.</p>
			{/if}
		</section>
		{#if d.unassigned > 0}
			<p
				class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200 ring-inset"
			>
				{d.unassigned} athlete{d.unassigned === 1 ? ' has' : 's have'} no level yet.
				<a href="{base}/athletes?level=none" class="font-medium underline">Assign levels</a>
			</p>
		{/if}
	</div>

	<section class="self-start card">
		<h2 class="border-b border-slate-100 px-4 py-3 font-semibold">Recent activity</h2>
		<ActivityList items={d.activity} {gymId} />
	</section>
</div>
