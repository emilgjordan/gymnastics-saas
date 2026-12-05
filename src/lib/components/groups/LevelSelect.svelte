<script lang="ts">
	/**
	 * Level picker. With several programs, levels are grouped under their program's name;
	 * with one, it's a plain list and the word "program" never shows.
	 */
	let {
		programs,
		levels,
		name = 'levelId',
		id,
		value = $bindable(''),
		none,
		required = false,
		class: cls = 'input'
	}: {
		programs: { id: string; name: string }[];
		levels: { id: string; name: string; programId: string }[];
		name?: string;
		id?: string;
		value?: string;
		/** Label of an empty option (omit for none). */
		none?: string;
		required?: boolean;
		class?: string;
	} = $props();
</script>

<select class={cls} {name} {id} {required} bind:value>
	{#if none !== undefined}<option value="">{none}</option>{/if}
	{#if programs.length > 1}
		{#each programs as p (p.id)}
			{@const ls = levels.filter((l) => l.programId === p.id)}
			{#if ls.length}
				<optgroup label={p.name}>
					{#each ls as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
				</optgroup>
			{/if}
		{/each}
	{:else}
		{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
	{/if}
</select>
