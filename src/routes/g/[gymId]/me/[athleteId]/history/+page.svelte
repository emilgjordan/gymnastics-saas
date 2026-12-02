<script lang="ts">
	import { page } from '$app/state';
	import AthleteHistoryPage from '$lib/components/history/AthleteHistoryPage.svelte';

	let { data } = $props();
</script>

<svelte:head><title>{data.athlete.name} · History · {data.gym.name}</title></svelte:head>

<AthleteHistoryPage {data} back={{ href: `/g/${page.params.gymId}/me`, label: 'My progress' }} />
