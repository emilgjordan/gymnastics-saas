<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import FormError from '$lib/components/FormError.svelte';

	let { data, form } = $props();
	let loading = $state(false);
	const invalid = $derived(!data.token || (form && 'invalidToken' in form));
	const next = $derived(page.url.searchParams.get('next'));
	const forgotHref = $derived(
		next ? `/forgot-password?next=${encodeURIComponent(next)}` : '/forgot-password'
	);
</script>

<svelte:head><title>{invalid ? 'Link expired' : 'Choose a new password'}</title></svelte:head>

{#if invalid}
	<h1 class="text-xl font-semibold">Link expired</h1>
	<p class="mt-2 text-sm text-slate-700">
		This reset link is invalid or has expired. Links work once and last 1 hour.
	</p>
	<a href={forgotHref} class="mt-6 btn-primary w-full">Request a new link</a>
{:else}
	<h1 class="text-xl font-semibold">Choose a new password</h1>
	<p class="mt-1 muted">You'll be signed out on your other devices.</p>
	<form
		method="POST"
		class="mt-6 space-y-4"
		use:enhance={() => {
			loading = true;
			return async ({ update }) => {
				await update();
				loading = false;
			};
		}}
	>
		<FormError message={form?.message} />
		<input type="hidden" name="token" value={data.token} />
		<div>
			<label class="label" for="password">New password</label>
			<input
				class="input"
				id="password"
				name="password"
				type="password"
				required
				minlength={8}
				maxlength={128}
				autocomplete="new-password"
			/>
		</div>
		<div>
			<label class="label" for="confirm">Confirm password</label>
			<input
				class="input"
				id="confirm"
				name="confirm"
				type="password"
				required
				minlength={8}
				maxlength={128}
				autocomplete="new-password"
			/>
		</div>
		<button class="btn-primary w-full" disabled={loading}>
			{loading ? 'Please wait…' : 'Update password'}
		</button>
	</form>
{/if}
