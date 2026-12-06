<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import FormError from '$lib/components/FormError.svelte';

	let { form } = $props();
	let loading = $state(false);
	const qs = $derived(page.url.search);
</script>

<svelte:head><title>Forgot password</title></svelte:head>

<h1 class="text-xl font-semibold">Reset your password</h1>

{#if form?.sent}
	<p class="mt-4 text-sm text-slate-700">
		If an account exists for <strong>{form.email}</strong>, we've sent a link to reset your
		password. It expires in 1 hour.
	</p>
	<p class="mt-2 muted text-sm">Nothing there? Check your spam folder, or try again.</p>
{:else}
	<p class="mt-1 muted">Enter your email and we'll send you a link to choose a new password.</p>
	<form
		method="POST"
		class="mt-6 space-y-4"
		use:enhance={() => {
			loading = true;
			return async ({ update }) => {
				await update({ reset: false });
				loading = false;
			};
		}}
	>
		<FormError message={form?.message} />
		<div>
			<label class="label" for="email">Email</label>
			<input
				class="input"
				id="email"
				name="email"
				type="email"
				required
				defaultValue={form?.email ?? ''}
				autocomplete="email"
			/>
		</div>
		<button class="btn-primary w-full" disabled={loading}>
			{loading ? 'Please wait…' : 'Send reset link'}
		</button>
	</form>
{/if}

<p class="mt-6 text-center text-sm text-slate-600">
	<a href="/login{qs}" class="font-medium text-indigo-600 hover:text-indigo-500">Back to sign in</a>
</p>
