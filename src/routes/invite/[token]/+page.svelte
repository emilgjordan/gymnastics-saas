<script lang="ts">
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import Logo from '$lib/components/Logo.svelte';
	import FormError from '$lib/components/FormError.svelte';
	import { APP_NAME } from '$lib';
	let { data, form } = $props();
	const next = $derived(encodeURIComponent(page.url.pathname));
	const athlete = $derived(data.athleteName ?? 'this athlete');
	const first = $derived(data.athleteName?.split(' ')[0] ?? 'the athlete');
	const isGuardian = $derived(data.relation === 'guardian');
	const isSelf = $derived(data.relation === 'self');
	const isStaff = $derived(data.existingRole === 'owner' || data.existingRole === 'coach');
	const roleText = $derived(
		isGuardian
			? `as ${athlete}'s parent or guardian`
			: isSelf
				? `as ${athlete}`
				: data.role === 'owner'
					? 'as an owner'
					: 'as a coach'
	);
	const alreadyStaffMember = $derived(
		!data.relation &&
			data.existingRole &&
			(data.existingRole === 'owner' || data.existingRole === data.role)
	);
</script>

<svelte:head><title>Join {data.gymName}</title></svelte:head>

<div
	class="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-indigo-50 to-white px-4"
>
	<div class="mb-8"><Logo /></div>
	<div class="w-full max-w-md card p-8 text-center">
		{#if data.refused}
			<h1 class="text-xl font-semibold">A parent needs to set this up</h1>
			<p class="mt-3 text-slate-600">
				Thanks! To follow {data.gymName} on {APP_NAME}, a parent or guardian needs to create the
				login. Ask a parent to get a parent invite link from your coach.
			</p>
		{:else if isSelf && !data.usable}
			<h1 class="text-xl font-semibold">This link can't be used</h1>
			<p class="mt-3 text-slate-600">Please ask {data.gymName} for a new invite link.</p>
		{:else}
			<p class="muted">You've been invited to join</p>
			<h1 class="mt-1 text-2xl font-semibold">{data.gymName}</h1>
			<p class="mt-1 text-slate-600">{roleText}</p>

			<div class="mt-6 space-y-3 text-left">
				<FormError message={form?.message} />
				{#if isSelf && !data.agePassed}
					<form method="POST" action="?/age" use:enhance class="space-y-3">
						<label class="block">
							<span class="text-sm font-medium text-slate-700">When were you born?</span>
							<input type="date" name="birthDate" required class="mt-1 input w-full" />
						</label>
						<button class="btn-primary w-full">Continue</button>
					</form>
				{:else if !data.user}
					{#if isGuardian}
						<p class="text-sm text-slate-600">
							This link is for {first}'s parent or guardian. Create your own account to follow {first}'s
							progress.
						</p>
					{/if}
					<a href="/signup?next={next}" class="btn-primary w-full">Create an account to accept</a>
					<a href="/login?next={next}" class="btn-secondary w-full">I already have an account</a>
				{:else if data.alreadyLinked}
					<p class="text-center text-sm text-slate-600">
						You can already see {first}'s progress.
					</p>
					<a href="/g/{data.gymId}/me" class="btn-primary w-full">Go to gym</a>
				{:else if alreadyStaffMember}
					<p class="text-center text-sm text-slate-600">You're already a member of this gym.</p>
					<a href="/g/{data.gymId}" class="btn-primary w-full">Go to gym</a>
				{:else}
					<form method="POST" action="?/accept" class="space-y-3">
						{#if isGuardian}
							<label class="flex items-start gap-2 text-sm text-slate-700">
								<input type="checkbox" name="confirmGuardian" required class="mt-0.5" />
								<span>I'm {athlete}'s parent or legal guardian and I'm 18 or older.</span>
							</label>
						{/if}
						{#if data.relation && isStaff}
							<p class="text-sm text-slate-600">
								You'll keep your {data.existingRole} access and can see {first}'s progress under My
								family.
							</p>
						{/if}
						<button class="btn-primary w-full">Accept invite as {data.user.name}</button>
					</form>
					<form method="POST" action="/logout" class="text-center text-xs text-slate-500">
						Not you? <button class="underline">Sign out</button>
					</form>
				{/if}
			</div>
		{/if}
	</div>
</div>
