<script lang="ts">
	import Streamed from '../Streamed.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import TimelineSkeleton from '../skeletons/TimelineSkeleton.svelte';
	import HistoryList from './HistoryList.svelte';
	import { toast } from '$lib/toast.svelte';
	import { actionMessage, callAction } from '$lib/historyClient';
	import { statusOrder, type SkillStatus } from '$lib/progress';
	import type { HistoryEntry, HistoryPage } from '$lib/history';

	/**
	 * One athlete's history for one skill, newest first. Used as a full page and inside the
	 * skill-board drawer. With `actionUrl` (staff) it shows a composer that can change the
	 * status and add a note in one go; without it the view is read-only.
	 */
	let {
		skill,
		status,
		page,
		endpoint,
		actionUrl = null,
		me,
		onChanged
	}: {
		skill: { id: string; name: string; levelName: string; apparatusName: string };
		status: SkillStatus;
		page: Promise<HistoryPage> | HistoryPage;
		endpoint: string;
		/** The skill page URL (it has addEntry/editNote/deleteNote actions); null = read-only. */
		actionUrl?: string | null;
		/** Name shown on entries while they are being saved. */
		me?: string;
		onChanged?: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let current = $state<SkillStatus>(status);
	// svelte-ignore state_referenced_locally
	let chosen = $state<SkillStatus>(status);
	let note = $state('');
	let saving = $state(false);
	let list = $state<HistoryList>();

	const short: Record<SkillStatus, string> = {
		not_started: 'Not yet',
		working: 'Working',
		mastered: 'Mastered'
	};
	const segCls: Record<SkillStatus, string> = {
		not_started: 'bg-slate-600 text-white',
		working: 'bg-amber-500 text-white',
		mastered: 'bg-emerald-600 text-white'
	};

	const statusChanged = $derived(chosen !== current);
	const canSave = $derived(!saving && (statusChanged || note.trim().length > 0));

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!canSave || !actionUrl) return;
		const body = note.trim();
		const prev = current;
		const next = chosen;
		// read before `current` changes below, which would reset the derived flag
		const changed = statusChanged;
		const now = new Date();
		const base = {
			at: now,
			by: { name: me ?? 'You' },
			skill: { ...skill, apparatusId: '' }
		};
		const optimistic: HistoryEntry[] = [];
		if (body)
			optimistic.push({
				...base,
				id: `pending-note-${now.getTime()}`,
				kind: 'note',
				body,
				editedAt: null,
				canEdit: false,
				canDelete: false
			});
		if (changed)
			optimistic.push({
				...base,
				id: `pending-status-${now.getTime()}`,
				kind: 'status',
				from: prev,
				to: next
			});

		saving = true;
		list?.addPending(optimistic);
		current = next;
		note = '';

		const data: Record<string, string> = {};
		if (changed) data.status = next;
		if (body) data.note = body;
		const r = await callAction(`${actionUrl}?/addEntry`, data);
		saving = false;
		if (r.type === 'success') {
			toast(body && changed ? 'Status and note saved' : body ? 'Note added' : 'Status saved');
			await list?.refresh();
			onChanged?.();
		} else {
			list?.clearPending();
			current = prev;
			chosen = next;
			note = body;
			toast(actionMessage(r), 'error');
		}
	}
</script>

<div>
	<p class="text-xs text-slate-500">{skill.apparatusName} · {skill.levelName}</p>
	<div class="mt-0.5 flex flex-wrap items-center gap-2">
		<h2 class="text-lg font-semibold text-slate-900">{skill.name}</h2>
		<StatusBadge status={current} />
	</div>

	{#if actionUrl}
		<form
			class="mt-4 space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset"
			onsubmit={submit}
		>
			<div
				class="inline-flex overflow-hidden rounded-lg bg-white ring-1 ring-slate-200"
				role="radiogroup"
				aria-label="Status"
			>
				{#each statusOrder as s (s)}
					<button
						type="button"
						role="radio"
						aria-checked={chosen === s}
						class="px-2.5 py-1 text-xs font-medium transition {chosen === s
							? segCls[s]
							: 'text-slate-600 hover:bg-slate-50'}"
						onclick={() => (chosen = s)}>{short[s]}</button
					>
				{/each}
			</div>
			<label class="sr-only" for="note-{skill.id}">Note</label>
			<textarea
				id="note-{skill.id}"
				class="input text-sm"
				rows="2"
				maxlength="2000"
				placeholder="Add a note (visible to the athlete and parents)"
				bind:value={note}
			></textarea>
			<div class="flex items-center justify-between gap-2">
				<p class="text-xs text-slate-500">
					{#if statusChanged && note.trim()}Saves a status change and a note{:else if statusChanged}Saves
						a status change{/if}
				</p>
				<button class="btn-primary btn-sm" disabled={!canSave}>{saving ? 'Saving…' : 'Save'}</button
				>
			</div>
		</form>
	{/if}

	<div class="mt-5">
		<Streamed promise={page}>
			{#snippet skeleton()}
				<TimelineSkeleton rows={4} />
			{/snippet}
			{#snippet children(p)}
				{#key p}
					<HistoryList
						bind:this={list}
						initial={p}
						{endpoint}
						params={{ skill: skill.id }}
						{actionUrl}
						{onChanged}
						empty="No history for this skill yet."
					/>
				{/key}
			{/snippet}
		</Streamed>
	</div>
</div>
