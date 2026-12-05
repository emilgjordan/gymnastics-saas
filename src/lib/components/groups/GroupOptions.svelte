<script lang="ts" generics="G extends { id: string; name: string; kind: GroupKind }">
	/** `<optgroup>`s of classes then teams, for use inside a `<select>`. */
	import type { GroupKind } from '$lib/groups';

	let { groups, label = (g) => g.name }: { groups: G[]; label?: (g: G) => string } = $props();
	const sections = $derived(
		[
			{ title: 'Classes', items: groups.filter((g) => g.kind === 'class') },
			{ title: 'Teams', items: groups.filter((g) => g.kind === 'team') }
		].filter((s) => s.items.length)
	);
</script>

{#each sections as s (s.title)}
	<optgroup label={s.title}>
		{#each s.items as g (g.id)}<option value={g.id}>{label(g)}</option>{/each}
	</optgroup>
{/each}
