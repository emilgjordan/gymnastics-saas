<script lang="ts">
	import { deserialize } from '$app/forms';
	import FormError from '$lib/components/FormError.svelte';
	import LevelSelect from '$lib/components/groups/LevelSelect.svelte';
	import GroupOptions from '$lib/components/groups/GroupOptions.svelte';
	import { readFile, type Table } from '$lib/import/csv';
	import {
		extractRows,
		fieldLabel,
		guessMapping,
		hasName,
		ignoredColumns,
		parseBirthYear,
		readRow,
		type Field,
		type Mapping
	} from '$lib/import/columns';
	import type { ImportRow, ImportStatus } from '$lib/import/match';
	import { MAX_FILE_BYTES, MAX_ROWS } from '$lib/import/limits';

	let { data } = $props();
	const base = $derived(`/g/${data.gym.id}`);

	type Preview = { rows: ImportRow[]; counts: Record<ImportStatus, number>; signature: string };
	type Summary = {
		created: number;
		existing: number;
		addedExisting: number;
		unticked: number;
		problems: { line: number; name: string; reason: string }[];
		group: { name: string; path: string } | null;
	};

	let step = $state<'file' | 'map' | 'preview' | 'done'>('file');
	let fileName = $state('');
	let table = $state<Table | null>(null);
	let mapping = $state<Mapping>({
		fullName: null,
		firstName: null,
		lastName: null,
		birth: null,
		studentId: null
	});
	let nameMode = $state<'full' | 'split'>('full');
	let levelId = $state('');
	let groupId = $state('');
	let preview = $state<Preview | null>(null);
	let unticked = $state<number[]>([]);
	let filter = $state<ImportStatus | 'all'>('all');
	let showAll = $state(false);
	let summary = $state<Summary | null>(null);
	let message = $state('');
	let busy = $state(false);
	let fileInput = $state<HTMLInputElement>();

	const plural = (n: number, one: string, many = one + 's') =>
		`${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

	/** The mapping that is sent: only the chosen name mode's columns. */
	const effective = $derived<Mapping>(
		nameMode === 'full'
			? { ...mapping, firstName: null, lastName: null }
			: { ...mapping, fullName: null }
	);
	const canContinue = $derived(hasName(effective));
	const ignored = $derived(table ? ignoredColumns(table.headers, effective) : []);
	const sample = $derived(
		table
			? extractRows({ headers: table.headers, rows: table.rows.slice(0, 3) }, effective).map((r) =>
					readRow(r)
				)
			: []
	);
	const groupName = $derived(data.groups.find((g) => g.id === groupId)?.name ?? '');
	const levelLabel = $derived(data.levels.find((l) => l.id === levelId)?.label ?? '');
	const toCreate = $derived(
		preview
			? preview.rows.filter((r) => r.status === 'new' && !unticked.includes(r.lines[0])).length
			: 0
	);
	const shown = $derived(
		preview ? preview.rows.filter((r) => filter === 'all' || r.status === filter) : []
	);
	const LIST_LIMIT = 200;
	/** Athletes already in Chalkboard that the import will add to the chosen class or team. */
	const toGroup = $derived(
		preview && groupId ? preview.rows.filter((r) => r.status === 'exists' && !r.inGroup).length : 0
	);
	const previewText = $derived.by(() => {
		if (!preview) return '';
		const where = `${levelLabel ? ` at ${levelLabel}` : ''}${groupName ? ` to ${groupName}` : ''}`;
		const parts = [
			toCreate
				? `${plural(toCreate, 'new athlete')} will be added${where}.`
				: 'No new athletes to add.'
		];
		const exists = preview.counts.exists;
		if (exists) {
			let s = `${plural(exists, 'athlete is', 'athletes are')} already in Chalkboard and won't be added again`;
			if (groupName)
				s += toGroup
					? `; ${exists === 1 ? 'it' : toGroup === exists ? 'they' : `${toGroup} of them`} will be added to ${groupName}`
					: `; ${exists === 1 ? "it's" : "they're all"} already in ${groupName}`;
			parts.push(s + '.');
		}
		if (preview.counts.problem)
			parts.push(`${plural(preview.counts.problem, 'row')} can't be imported.`);
		return parts.join(' ');
	});
	const mapFields = $derived<Field[]>(
		nameMode === 'full'
			? ['fullName', 'birth', 'studentId']
			: ['firstName', 'lastName', 'birth', 'studentId']
	);
	const chips = $derived<[ImportStatus | 'all', string, number][]>(
		preview
			? [
					['all', 'All', preview.rows.length],
					['new', 'New', preview.counts.new],
					['exists', 'Already in Chalkboard', preview.counts.exists],
					['problem', 'Problems', preview.counts.problem]
				]
			: []
	);

	async function chooseFile(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		message = '';
		if (!file) return;
		busy = true;
		const result = await readFile(file);
		busy = false;
		if (!result.ok) {
			message = result.error;
			if (fileInput) fileInput.value = '';
			return;
		}
		fileName = file.name;
		table = result.table;
		mapping = guessMapping(table.headers);
		nameMode = mapping.firstName !== null || mapping.lastName !== null ? 'split' : 'full';
		step = 'map';
	}

	function setColumn(field: Field, value: string) {
		mapping = { ...mapping, [field]: value === '' ? null : Number(value) };
	}

	function chooseGroup(id: string) {
		groupId = id;
		// A class with a level brings its level, as when names are pasted on the class page.
		const g = data.groups.find((x) => x.id === id);
		if (g?.levelId && !levelId) levelId = g.levelId;
	}

	async function post(action: 'preview' | 'import') {
		const body = new FormData();
		// Only what's needed leaves the device: a readable birth date is sent as its year (an unreadable one
		// as typed, so the server reports the same problem), and empty cells are left out.
		const rows = extractRows(table!, effective).map((r) => {
			const b = parseBirthYear(r.birth);
			return { ...r, birth: 'year' in b ? String(b.year ?? '') : r.birth };
		});
		body.set(
			'rows',
			JSON.stringify(rows, (_, v) => (v === '' ? undefined : v))
		);
		body.set('levelId', levelId);
		body.set('groupId', groupId);
		if (action === 'import') {
			body.set('skip', JSON.stringify(unticked));
			body.set('signature', preview!.signature);
		}
		const res = await fetch(`?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		try {
			return deserialize(await res.text());
		} catch {
			return {
				type: 'error' as const,
				status: res.status,
				error: {
					message:
						res.status === 413
							? 'This file is too big to send in one go. Split it into smaller files, or export fewer columns.'
							: `Something went wrong (error ${res.status}). Try again.`
				}
			};
		}
	}

	async function runPreview() {
		busy = true;
		message = '';
		try {
			const r = await post('preview');
			if (r.type === 'success') {
				preview = (r.data as { preview: Preview }).preview;
				unticked = unticked.filter((l) =>
					preview!.rows.some((x) => x.status === 'new' && x.lines[0] === l)
				);
				filter = 'all';
				showAll = false;
				step = 'preview';
			} else message = failure(r);
		} finally {
			busy = false;
		}
	}

	async function runImport() {
		busy = true;
		message = '';
		try {
			const r = await post('import');
			if (r.type === 'success') {
				summary = (r.data as { imported: Summary }).imported;
				step = 'done';
			} else if (r.type === 'failure' && r.data?.stale) {
				await runPreview();
				message = String(r.data.message);
			} else message = failure(r);
		} finally {
			busy = false;
		}
	}

	function failure(r: ReturnType<typeof deserialize>) {
		if (r.type === 'failure' && r.data?.message) return String(r.data.message);
		if (r.type === 'error') return r.error?.message ?? 'Something went wrong. Try again.';
		return 'Something went wrong. Try again.';
	}

	function toggle(line: number) {
		unticked = unticked.includes(line) ? unticked.filter((l) => l !== line) : [...unticked, line];
	}

	function restart() {
		step = 'file';
		table = null;
		preview = null;
		summary = null;
		unticked = [];
		message = '';
		fileName = '';
	}

	const statusStyle: Record<ImportStatus, string> = {
		new: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
		exists: 'bg-slate-100 text-slate-600 ring-slate-200',
		problem: 'bg-red-50 text-red-700 ring-red-200'
	};
	const statusText: Record<ImportStatus, string> = {
		new: 'New',
		exists: 'Already in Chalkboard',
		problem: 'Problem'
	};
	const lineText = (lines: number[]) =>
		lines.length === 1
			? `Row ${lines[0]}`
			: `Rows ${lines.slice(0, 4).join(', ')}${lines.length > 4 ? '…' : ''}`;
</script>

<svelte:head><title>Import athletes · {data.gym.name}</title></svelte:head>

<a href="{base}/athletes" class="text-sm text-slate-500 hover:text-slate-700">← Athletes</a>
<h1 class="mt-1 page-title">Import athletes</h1>
<p class="mt-1 muted">
	From a roster export (CSV) of iClassPro, Jackrabbit or another enrollment program.
</p>

<ol class="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Steps">
	{#each [['file', 'Choose file'], ['map', 'Columns'], ['preview', 'Preview'], ['done', 'Done']] as [key, label], i (key)}
		<li class={step === key ? 'font-semibold text-slate-900' : 'text-slate-400'}>
			{i + 1}. {label}
		</li>
	{/each}
</ol>

<div class="mt-4"><FormError {message} /></div>

{#if step === 'file'}
	<section class="mt-4 card p-5">
		<label class="label" for="file">Roster file (CSV)</label>
		<input
			bind:this={fileInput}
			id="file"
			type="file"
			accept=".csv,.txt,text/csv"
			class="block w-full text-sm file:mr-3 file:btn-secondary file:btn-sm"
			disabled={busy}
			onchange={chooseFile}
		/>
		<p class="mt-2 text-xs text-slate-500">
			Up to {MAX_FILE_BYTES / 1024 / 1024} MB and {MAX_ROWS.toLocaleString('en-US')} rows. The file is
			read on this device. Only names, birth years and (if you pick that column) student IDs are sent
			to Chalkboard, and only names and birth years are saved. Parent contacts, addresses and medical
			notes in the file stay on your device.
		</p>
	</section>

	<section class="mt-4 grid gap-3 md:grid-cols-2">
		<details class="card p-4 text-sm">
			<summary class="cursor-pointer font-medium">How to export from iClassPro</summary>
			<ol class="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
				<li>Go to <b>Reports</b> and open the <b>Custom Student List</b>.</li>
				<li>Filter to the students you want, e.g. Currently Enrolled, or one class.</li>
				<li>Under Columns, keep <b>Student Name</b> and add <b>Birthday</b>.</li>
				<li>Generate the report as <b>CSV</b> and choose that file here.</li>
			</ol>
		</details>
		<details class="card p-4 text-sm">
			<summary class="cursor-pointer font-medium">How to export from Jackrabbit</summary>
			<ol class="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
				<li>Go to <b>Students</b> › <b>Student Reports</b> › <b>Student Detail Report</b>.</li>
				<li>Show the first name, last name and birth date columns.</li>
				<li>Use the <b>More</b> (⋯) menu to <b>Export to Excel</b>.</li>
				<li>Open the file in Excel or Google Sheets and save or download it as <b>CSV</b>.</li>
			</ol>
		</details>
	</section>
{:else if step === 'map' && table}
	<section class="mt-4 card p-5">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 class="font-semibold">Match the columns</h2>
			<p class="text-sm text-slate-500">
				{fileName} · {plural(table.rows.length, 'row')}
			</p>
		</div>
		<p class="mt-1 text-sm text-slate-500">
			We guessed from the column names. Fix any that are wrong.
		</p>

		<fieldset class="mt-4">
			<legend class="label">Names are in</legend>
			<div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
				<label class="flex items-center gap-2">
					<input type="radio" bind:group={nameMode} value="full" /> One column (e.g. "Johnson, Emma")
				</label>
				<label class="flex items-center gap-2">
					<input type="radio" bind:group={nameMode} value="split" /> First and last name columns
				</label>
			</div>
		</fieldset>

		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			{#each mapFields as f (f)}
				<div>
					<label class="label" for="col-{f}">
						{fieldLabel[f]}
						{#if f === 'birth' || f === 'studentId'}
							<span class="font-normal text-slate-400">(optional)</span>
						{/if}
					</label>
					<select
						class="input"
						id="col-{f}"
						value={mapping[f] === null ? '' : String(mapping[f])}
						onchange={(e) => setColumn(f, e.currentTarget.value)}
					>
						<option value="">Not in this file</option>
						{#each table.headers as h, i (i)}<option value={String(i)}>{h}</option>{/each}
					</select>
					{#if f === 'birth'}
						<p class="mt-1 text-xs text-slate-500">Only the year is kept.</p>
					{:else if f === 'studentId'}
						<p class="mt-1 text-xs text-slate-500">
							Combines rows for the same child (one row per class). Not saved.
						</p>
					{/if}
				</div>
			{/each}
		</div>

		{#if sample.length}
			<div class="mt-5">
				<h3 class="label">First rows as they will be imported</h3>
				<ul class="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
					{#each sample as s (s.line)}
						<li class="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
							<span class={s.name ? '' : 'text-slate-400'}>{s.name || '—'}</span>
							<span class={s.problem ? 'text-red-700' : 'text-slate-500'}>
								{s.problem ?? (s.birthYear ? `Born ${s.birthYear}` : 'No birth year')}
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if ignored.length}
			<div class="mt-5">
				<h3 class="label">Not imported</h3>
				<ul class="flex flex-wrap gap-1.5">
					{#each ignored as h, i (i)}
						<li class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{h}</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>

	<section class="mt-4 card p-5">
		<h2 class="font-semibold">
			Where they go <span class="font-normal text-slate-400">(optional)</span>
		</h2>
		<p class="mt-1 text-sm text-slate-500">
			New athletes get this level. Athletes already in Chalkboard are added to the class or team but
			keep their level.
		</p>
		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			<div>
				<label class="label" for="groupId">Class or team</label>
				<select
					class="input"
					id="groupId"
					value={groupId}
					onchange={(e) => chooseGroup(e.currentTarget.value)}
				>
					<option value="">None</option>
					<GroupOptions groups={data.groups} />
				</select>
			</div>
			<div>
				<label class="label" for="levelId">Level</label>
				<LevelSelect
					programs={data.programs}
					levels={data.levels}
					id="levelId"
					none="No level"
					bind:value={levelId}
				/>
			</div>
		</div>
	</section>

	<div class="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
		<button class="btn-secondary" onclick={restart}>Choose another file</button>
		<button class="btn-primary" disabled={!canContinue || busy} onclick={runPreview}>
			{busy ? 'Checking…' : 'Preview import'}
		</button>
	</div>
	{#if !canContinue}
		<p class="mt-2 text-right text-sm text-slate-500">Pick the column with the athletes' names.</p>
	{/if}
{:else if step === 'preview' && preview}
	<section class="mt-4 card p-5">
		<h2 class="font-semibold">Check before importing</h2>
		<p class="mt-1 text-sm text-slate-600">
			{previewText}
			Nothing is saved until you import.
		</p>

		<div class="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show rows">
			{#each chips as [key, label, n] (key)}
				<button
					class="rounded-full px-3 py-1 text-sm ring-1 ring-inset {filter === key
						? 'bg-slate-900 text-white ring-slate-900'
						: 'bg-white text-slate-700 ring-slate-300'}"
					aria-pressed={filter === key}
					onclick={() => ((filter = key), (showAll = false))}>{label} · {n}</button
				>
			{/each}
		</div>

		<ul class="mt-4 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
			{#each showAll ? shown : shown.slice(0, LIST_LIMIT) as r (r.lines[0])}
				<li class="flex items-start gap-3 px-3 py-2.5">
					{#if r.status === 'new'}
						<input
							type="checkbox"
							class="mt-1"
							checked={!unticked.includes(r.lines[0])}
							onchange={() => toggle(r.lines[0])}
							aria-label="Import {r.name}"
						/>
					{:else}
						<span class="mt-1 size-4 shrink-0" aria-hidden="true"></span>
					{/if}
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
							<span class="font-medium {r.name ? '' : 'text-slate-400'}">{r.name || '—'}</span>
							{#if r.birthYear}<span class="text-sm text-slate-500">{r.birthYear}</span>{/if}
							<span
								class="rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset {statusStyle[
									r.status
								]}">{statusText[r.status]}</span
							>
						</div>
						<p class="mt-0.5 text-xs text-slate-500">
							{lineText(r.lines)}{r.lines.length > 1
								? ` · listed ${r.lines.length} times in the file, imported once`
								: ''}
						</p>
						{#if r.reason}<p class="mt-0.5 text-sm text-red-700">{r.reason}</p>{/if}
						{#if r.note}<p class="mt-0.5 text-sm text-amber-700">{r.note}</p>{/if}
						{#if r.status === 'exists' && r.athleteName && r.athleteName !== r.name}
							<p class="mt-0.5 text-sm text-slate-500">In Chalkboard as {r.athleteName}</p>
						{/if}
						{#if r.status === 'exists' && groupName}
							<p class="mt-0.5 text-sm text-slate-500">
								{r.inGroup ? `Already in ${groupName}` : `Will be added to ${groupName}`}
							</p>
						{/if}
					</div>
				</li>
			{:else}
				<li class="px-3 py-4 text-sm text-slate-500">No rows here.</li>
			{/each}
		</ul>
		{#if !showAll && shown.length > LIST_LIMIT}
			<button class="mt-3 btn-ghost btn-sm" onclick={() => (showAll = true)}
				>Show all {plural(shown.length, 'row')}</button
			>
		{/if}
	</section>

	<div class="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
		<button class="btn-secondary" disabled={busy} onclick={() => ((step = 'map'), (message = ''))}
			>Back</button
		>
		<button
			class="btn-primary"
			disabled={busy || (toCreate === 0 && toGroup === 0)}
			onclick={runImport}
		>
			{busy
				? 'Importing…'
				: toCreate
					? `Import ${plural(toCreate, 'athlete')}`
					: toGroup
						? `Add ${plural(toGroup, 'athlete')} to ${groupName}`
						: 'Nothing to import'}
		</button>
	</div>
{:else if step === 'done' && summary}
	<section class="mt-4 card p-5">
		<h2 class="font-semibold">
			{summary.created ? `Added ${plural(summary.created, 'athlete')}` : 'No new athletes added'}
		</h2>
		<ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
			{#if summary.created && (levelLabel || summary.group)}
				<li>
					New athletes are{levelLabel ? ` at ${levelLabel}` : ''}{levelLabel && summary.group
						? ' and'
						: ''}{summary.group ? ` in ${summary.group.name}` : ''}.
				</li>
			{/if}
			{#if summary.existing}
				<li>
					{plural(summary.existing, 'athlete was', 'athletes were')} already in Chalkboard{summary.group &&
					summary.addedExisting
						? `; ${plural(summary.addedExisting, 'was', 'were')} added to ${summary.group.name}`
						: ''}.
				</li>
			{/if}
			{#if summary.unticked}
				<li>{plural(summary.unticked, 'row')} left out by you.</li>
			{/if}
			{#if summary.problems.length}
				<li>{plural(summary.problems.length, 'row was', 'rows were')} not imported:</li>
			{/if}
		</ul>
		{#if summary.problems.length}
			<ul class="mt-2 divide-y divide-slate-100 rounded-lg text-sm ring-1 ring-slate-200">
				{#each summary.problems as p (p.line)}
					<li class="px-3 py-2">
						<span class="text-slate-500">Row {p.line}</span>
						{#if p.name}· {p.name}{/if} — <span class="text-red-700">{p.reason}</span>
					</li>
				{/each}
			</ul>
			<p class="mt-2 text-sm text-slate-500">
				Fix them in the file and import it again: athletes already added won't be duplicated.
			</p>
		{/if}
		<div class="mt-5 flex flex-col gap-2 sm:flex-row">
			<a class="btn-primary" href="{base}/athletes">Go to athletes</a>
			{#if summary.group}
				<a class="btn-secondary" href="{base}/{summary.group.path}">Open {summary.group.name}</a>
			{/if}
			<button class="btn-ghost" onclick={restart}>Import another file</button>
		</div>
	</section>
{/if}
