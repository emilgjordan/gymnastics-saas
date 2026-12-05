<script lang="ts">
	import { page } from '$app/state';
	import Drawer from '../Drawer.svelte';
	import SkillHistory from './SkillHistory.svelte';
	import { fetchHistory } from '$lib/historyClient';
	import type { SkillStatus } from '$lib/progress';

	/**
	 * Per-skill history in a drawer over the skill board. Opened with shallow routing
	 * (`pushState(skillUrl, { skillHistory })`), so Back closes it and the URL is the real
	 * skill page, which renders the same view as a full page on reload or direct visit.
	 */
	let {
		athleteId,
		base,
		skills,
		levels,
		events,
		statuses,
		canPost,
		me,
		onChanged
	}: {
		athleteId: string;
		/** `/g/<gym>/athletes/<id>` (staff) or `/g/<gym>/me/<id>` (athlete/parent) */
		base: string;
		skills: { id: string; name: string; levelId: string; apparatusId: string }[];
		levels: { id: string; name: string; label?: string }[];
		events: { id: string; name: string }[];
		statuses: Record<string, { status: SkillStatus }>;
		canPost: boolean;
		me?: string;
		onChanged?: () => void;
	} = $props();

	const lvlLabel = (l?: { name: string; label?: string }) => l?.label ?? l?.name ?? '';
	const state = $derived(
		page.state.skillHistory?.athleteId === athleteId ? page.state.skillHistory : undefined
	);
	const sk = $derived(state ? skills.find((s) => s.id === state.skillId) : undefined);
	const info = $derived(
		sk && {
			id: sk.id,
			name: sk.name,
			levelName: lvlLabel(levels.find((l) => l.id === sk.levelId)),
			apparatusName: events.find((e) => e.id === sk.apparatusId)?.name ?? ''
		}
	);
	const endpoint = $derived(`${base}/history/entries`);

	// The drawer lives in `page.state`, which `invalidateAll()` clears. So while it is open,
	// changes only refresh the drawer's own list; the board underneath (hidden by the modal)
	// is refreshed once the drawer closes.
	let dirty = false;
	$effect(() => {
		if (!info && dirty) {
			dirty = false;
			onChanged?.();
		}
	});
	// Keyed on the skill id only, so refreshing the board underneath doesn't refetch.
	const firstPage = $derived.by(() => {
		const id = state?.skillId;
		return id ? fetchHistory(endpoint, { skill: id }) : null;
	});
</script>

<Drawer
	open={!!info}
	label={info ? `${info.name} history` : 'Skill history'}
	onclose={() => history.back()}
>
	{#if info && firstPage}
		{#key info.id}
			<SkillHistory
				skill={info}
				status={statuses[info.id]?.status ?? 'not_started'}
				page={firstPage}
				{endpoint}
				actionUrl={canPost ? `${base}/skills/${info.id}` : null}
				{me}
				onChanged={() => (dirty = true)}
			/>
			<a
				href="{base}/skills/{info.id}"
				class="mt-6 inline-block text-xs text-slate-500 hover:text-indigo-600">Open as a page ↗</a
			>
		{/key}
	{/if}
</Drawer>
