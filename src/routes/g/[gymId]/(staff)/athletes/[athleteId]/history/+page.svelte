<script lang="ts">
	import AthleteHistoryPage from '$lib/components/history/AthleteHistoryPage.svelte';

	let { data } = $props();
</script>

<svelte:head><title>{data.athlete.name} · History · {data.gym.name}</title></svelte:head>

<AthleteHistoryPage {data} back={{ href: data.base, label: data.athlete.name }} />
