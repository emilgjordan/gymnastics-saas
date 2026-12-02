<script lang="ts">
	import Bone from './Bone.svelte';
	// Mirrors HistoryList: a day header, then entries with a dot, two lines and a badge.
	let { rows = 5 }: { rows?: number } = $props();
</script>

<div class="space-y-1">
	<Bone class="mb-3 h-3 w-20" />
	{#each { length: rows }, i (i)}
		<div class="flex gap-3 py-2.5">
			<Bone class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" />
			<div class="flex-1 space-y-1.5">
				<Bone class="h-4 {['w-48', 'w-36', 'w-56', 'w-40', 'w-44'][i % 5]}" />
				<Bone class="h-3 w-28" />
			</div>
			<Bone class="h-5 w-20 rounded-full" />
		</div>
	{/each}
</div>
