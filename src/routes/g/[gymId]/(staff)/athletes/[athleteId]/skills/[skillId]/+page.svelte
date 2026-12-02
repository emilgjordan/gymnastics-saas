<script lang="ts">
	import SkillHistoryPage from '$lib/components/history/SkillHistoryPage.svelte';

	let { data } = $props();
</script>

<svelte:head><title>{data.skill.name} · {data.athlete.name} · {data.gym.name}</title></svelte:head>

<SkillHistoryPage {data} />
