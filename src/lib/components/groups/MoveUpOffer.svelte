<script lang="ts" module>
	export type Offer = {
		athleteId: string;
		athleteName: string;
		levelName: string;
		classes: { id: string; name: string }[];
	};
</script>

<script lang="ts">
	import { enhance } from '$app/forms';
	import { submit } from '$lib/forms';

	/**
	 * Shown after a successful move up: offers the active classes at the new level.
	 * Joining one ends the athlete's other classes in that program (teams are kept).
	 */
	let {
		offer = $bindable(),
		action = '?/joinClass',
		exclude
	}: { offer: Offer | null; action?: string; exclude?: string } = $props();
	const classes = $derived(offer?.classes.filter((c) => c.id !== exclude) ?? []);
</script>

{#if offer}
	<div
		class="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm ring-1 ring-emerald-200 ring-inset"
	>
		<p class="flex-1 text-emerald-900">
			<span class="font-semibold">{offer.athleteName} is now {offer.levelName}.</span>
			{#if classes.length}Move them into a class at that level?{:else}There's no active class at
				that level yet.{/if}
		</p>
		{#each classes as c (c.id)}
			<form
				method="POST"
				{action}
				use:enhance={submit({
					success: `${offer.athleteName} moved to ${c.name}`,
					onSuccess: () => (offer = null)
				})}
			>
				<input type="hidden" name="athleteId" value={offer.athleteId} />
				<input type="hidden" name="classId" value={c.id} />
				<button class="btn-primary bg-emerald-600 btn-sm hover:bg-emerald-500">Join {c.name}</button
				>
			</form>
		{/each}
		<button class="btn-ghost btn-sm" onclick={() => (offer = null)}>Not now</button>
	</div>
{/if}
