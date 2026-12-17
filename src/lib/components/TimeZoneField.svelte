<script lang="ts">
	import { onMount } from 'svelte';
	import { isTimeZone } from '$lib/schedule';

	/**
	 * Searchable IANA time zone input (a text input over a datalist of every zone the browser knows),
	 * with this device's zone offered as the suggested choice.
	 */
	let {
		value = null,
		prefill = false,
		id = 'timeZone',
		name = 'timeZone'
	}: {
		/** The saved zone, if any. */
		value?: string | null;
		/** Fill in the device's zone when there is no saved one (onboarding). */
		prefill?: boolean;
		id?: string;
		name?: string;
	} = $props();

	// svelte-ignore state_referenced_locally
	let zone = $state(value ?? '');
	let device = $state<string | null>(null);
	let zones = $state<{ value: string; label: string }[]>([]);
	let now = $state<Date | null>(null);

	// The zone list and the device's zone exist only in the browser (and differ between runtimes),
	// so they are read after mount rather than rendered on the server.
	onMount(() => {
		device = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
		if (prefill && !zone && device) zone = device;
		now = new Date();
		// The device's and the saved zone may be aliases the list leaves out ("Asia/Calcutta").
		const names = [...(Intl.supportedValuesOf?.('timeZone') ?? []), device, value].filter(
			(z, i, all): z is string => !!z && all.indexOf(z) === i
		);
		zones = names.sort().map((z) => ({ value: z, label: describe(z, now!) }));
	});

	/** "Pacific Time · GMT-8" */
	function describe(tz: string, at: Date) {
		const part = (style: 'longGeneric' | 'shortOffset') =>
			new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: style })
				.formatToParts(at)
				.find((p) => p.type === 'timeZoneName')?.value ?? '';
		const generic = part('longGeneric');
		const offset = part('shortOffset');
		return generic && generic !== offset ? `${generic} · ${offset}` : offset;
	}

	const valid = $derived(zone.trim() !== '' && isTimeZone(zone.trim()));
	const localNow = $derived(
		now && valid
			? new Intl.DateTimeFormat('en-US', {
					timeZone: zone.trim(),
					weekday: 'long',
					hour: 'numeric',
					minute: '2-digit'
				}).format(now)
			: null
	);
</script>

<div>
	<label class="label" for={id}>Time zone</label>
	<input
		class="input"
		{id}
		{name}
		list="{id}-list"
		bind:value={zone}
		placeholder="Search, e.g. Chicago or Los Angeles"
		autocomplete="off"
		spellcheck="false"
	/>
	<datalist id="{id}-list">
		{#each zones as z (z.value)}<option value={z.value}>{z.label}</option>{/each}
	</datalist>
	<p class="mt-1 text-xs text-slate-500">
		{#if zone.trim() && !valid}
			<span class="text-red-600">Pick a time zone from the list.</span>
		{:else if localNow}
			Decides “Today” for your classes. It's {localNow} there now.
		{:else}
			Decides “Today” for your classes. Until it's set, everyone sees their own device's day.
		{/if}
		{#if device && zone.trim() !== device}
			<button
				type="button"
				class="ml-1 text-indigo-600 hover:underline"
				onclick={() => (zone = device!)}>Use this device's zone ({device})</button
			>
		{/if}
	</p>
</div>
