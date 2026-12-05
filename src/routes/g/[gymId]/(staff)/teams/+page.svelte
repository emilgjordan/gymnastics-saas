<script lang="ts">
	import GroupList from '$lib/components/groups/GroupList.svelte';
	let { data, form } = $props();
</script>

<GroupList kind="team" {data} message={form?.message} />
