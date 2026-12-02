<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Side sheet (bottom sheet on small screens) built on a modal <dialog>, which gives
	 * focus trapping, Esc to close and an inert page behind it. Focus returns to the
	 * element that opened it when it closes.
	 */
	let {
		open,
		label,
		onclose,
		children
	}: { open: boolean; label: string; onclose: () => void; children: Snippet } = $props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	aria-label={label}
	class="drawer m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-white p-0 shadow-xl sm:mt-0 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-none sm:w-[28rem] sm:rounded-none sm:rounded-l-2xl"
	onclose={() => open && onclose()}
	onclick={(e) => e.target === dialog && onclose()}
>
	{#if open}
		<div class="sticky top-0 z-10 flex justify-end bg-white/90 px-3 pt-3 backdrop-blur">
			<button class="btn-ghost btn-sm" onclick={onclose} aria-label="Close">
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
					><path d="M18 6 6 18M6 6l12 12" /></svg
				>
			</button>
		</div>
		<div class="px-5 pb-6">
			{@render children()}
		</div>
	{/if}
</dialog>

<style>
	.drawer::backdrop {
		background: rgb(15 23 42 / 0.35);
	}
</style>
