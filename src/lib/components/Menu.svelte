<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Small "⋯" dropdown built on <details>. Closes on outside click, Escape, or a click on
	 * any item. Items are plain buttons/links; use the `menu-item` class for the row style.
	 */
	let { label, children }: { label: string; children: Snippet } = $props();
	let el = $state<HTMLDetailsElement>();

	function onWindowClick(e: MouseEvent) {
		if (el?.open && !el.contains(e.target as Node)) el.open = false;
	}
</script>

<svelte:window
	onclick={onWindowClick}
	onkeydown={(e) => e.key === 'Escape' && el?.open && (el.open = false)}
/>

<details bind:this={el} class="relative">
	<summary
		class="btn-ghost cursor-pointer list-none btn-sm px-2 [&::-webkit-details-marker]:hidden"
		aria-label={label}
		title={label}
	>
		<svg viewBox="0 0 24 24" class="size-4" fill="currentColor" aria-hidden="true"
			><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle
				cx="19"
				cy="12"
				r="1.8"
			/></svg
		>
	</summary>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="absolute right-0 z-30 mt-1 w-52 card py-1 text-sm"
		onclick={(e) => {
			if ((e.target as HTMLElement).closest('button, a') && el) el.open = false;
		}}
	>
		{@render children()}
	</div>
</details>
