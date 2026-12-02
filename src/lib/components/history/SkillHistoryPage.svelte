<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import SkillHistory from './SkillHistory.svelte';
	import type { HistoryPage } from '$lib/history';
	import type { SkillStatus } from '$lib/progress';

	/** Full-page version of the skill history drawer (direct visits, reloads, no JS). */
	let {
		data
	}: {
		data: {
			area: 'staff' | 'me';
			base: string;
			athlete: { name: string };
			skill: { id: string; name: string; levelName: string; apparatusName: string };
			status: SkillStatus;
			canPost: boolean;
			page: Promise<HistoryPage>;
		};
	} = $props();
</script>

<a
	href={data.area === 'staff' ? data.base : `/g/${page.params.gymId}/me`}
	class="text-sm text-slate-500 hover:text-slate-700"
	>← {data.area === 'staff' ? data.athlete.name : 'My progress'}</a
>
<div class="mt-3 max-w-2xl card p-5">
	<p class="mb-2 text-xs font-medium text-slate-500">{data.athlete.name}</p>
	{#key data.skill.id}
		<SkillHistory
			skill={data.skill}
			status={data.status}
			page={data.page}
			endpoint="{data.base}/history/entries"
			actionUrl={data.canPost ? page.url.pathname : null}
			me={page.data.user?.name}
			onChanged={() => invalidateAll()}
		/>
	{/key}
	<a href="{data.base}/history" class="mt-6 inline-block text-sm text-indigo-600 hover:underline"
		>All history for {data.athlete.name.split(' ')[0]} →</a
	>
</div>
