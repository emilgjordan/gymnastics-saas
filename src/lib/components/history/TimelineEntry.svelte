<script lang="ts">
	import StatusBadge from '../StatusBadge.svelte';
	import { timeLabel, type HistoryEntry } from '$lib/history';

	let {
		entry,
		showSkill = false,
		skillHref,
		pending = false,
		onSave,
		onDelete
	}: {
		entry: HistoryEntry;
		showSkill?: boolean;
		/** Link target for the skill name (opens that skill's history). */
		skillHref?: (skillId: string) => string;
		pending?: boolean;
		onSave?: (body: string) => void;
		onDelete?: () => void;
	} = $props();

	let editing = $state(false);
	let draft = $state('');

	function startEdit() {
		if (entry.kind !== 'note') return;
		draft = entry.body;
		editing = true;
	}

	function save(e: SubmitEvent) {
		e.preventDefault();
		const body = draft.trim();
		if (!body) return;
		editing = false;
		if (entry.kind === 'note' && body !== entry.body) onSave?.(body);
	}
</script>

<li class="flex gap-3 py-2.5 {pending ? 'opacity-60' : ''}">
	<span
		class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full {entry.kind === 'note'
			? 'bg-indigo-400'
			: entry.to === 'mastered'
				? 'bg-emerald-500'
				: entry.to === 'working'
					? 'bg-amber-400'
					: 'bg-slate-300'}"
		aria-hidden="true"
	></span>
	<div class="min-w-0 flex-1">
		{#if showSkill}
			<p class="text-sm">
				{#if skillHref}
					<a
						href={skillHref(entry.skill.id)}
						class="font-medium text-slate-900 hover:text-indigo-600">{entry.skill.name}</a
					>
				{:else}
					<span class="font-medium text-slate-900">{entry.skill.name}</span>
				{/if}
				<span class="text-xs text-slate-400"
					>{entry.skill.apparatusName} · {entry.skill.levelName}</span
				>
			</p>
		{/if}

		{#if entry.kind === 'status'}
			<p class="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
				<StatusBadge status={entry.from} />
				<span aria-hidden="true">→</span>
				<span class="sr-only">changed to</span>
				<StatusBadge status={entry.to} />
			</p>
		{:else if editing}
			<form class="mt-1 space-y-2" onsubmit={save}>
				<label class="sr-only" for="edit-{entry.id}">Edit note</label>
				<!-- svelte-ignore a11y_autofocus -->
				<textarea
					id="edit-{entry.id}"
					class="input text-sm"
					rows="3"
					maxlength="2000"
					required
					bind:value={draft}
					autofocus
					onkeydown={(e) => {
						if (e.key !== 'Escape') return;
						e.preventDefault(); // don't close the drawer too
						e.stopPropagation();
						editing = false;
					}}
				></textarea>
				<div class="flex gap-2">
					<button class="btn-primary btn-sm">Save</button>
					<button type="button" class="btn-ghost btn-sm" onclick={() => (editing = false)}
						>Cancel</button
					>
				</div>
			</form>
		{:else}
			<p
				class="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-sm whitespace-pre-line text-slate-800 ring-1 ring-slate-100 ring-inset"
			>
				{entry.body}
			</p>
		{/if}

		<p class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
			<span>{timeLabel(entry.at)}</span>
			<span>· {entry.kind === 'note' ? 'Note by' : 'by'} {entry.by?.name ?? 'Unknown'}</span>
			{#if entry.kind === 'note' && entry.editedAt}
				<span class="text-slate-400" title="Edited {new Date(entry.editedAt).toLocaleString()}"
					>· edited</span
				>
			{/if}
			{#if entry.kind === 'note' && !pending && !editing}
				{#if entry.canEdit}
					<button type="button" class="text-indigo-600 hover:underline" onclick={startEdit}
						>Edit</button
					>
				{/if}
				{#if entry.canDelete}
					<button type="button" class="text-red-600 hover:underline" onclick={() => onDelete?.()}
						>Delete</button
					>
				{/if}
			{/if}
		</p>
	</div>
</li>
