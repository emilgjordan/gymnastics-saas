<script lang="ts">
	import GroupPage from '$lib/components/groups/GroupPage.svelte';
	let { data, form } = $props();
</script>

<GroupPage {data} message={form?.message} />
