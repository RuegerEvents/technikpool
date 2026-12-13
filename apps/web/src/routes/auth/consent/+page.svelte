<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { authClient } from '#lib/auth-client.js';
	import { getErrorMessage } from '#lib/utils.js';

	let { data } = $props();
	let busy = $state(false);
	let error = $state('');

	// The client plugin adds the signed OAuth query from this page's URL, and the
	// answer's url is the client's redirect with a code (or access_denied).
	async function decide(accept: boolean) {
		busy = true;
		error = '';
		const { data: result, error: failure } = await authClient.$fetch<{ url?: string }>(
			'/oauth2/consent',
			{ method: 'POST', body: { accept } }
		);
		if (failure || !result?.url) {
			error = failure ? getErrorMessage(failure) : 'The request could not be completed';
			busy = false;
			return;
		}
		window.location.href = result.url;
	}
</script>

<svelte:head><title>Allow access | Technikpool</title></svelte:head>

<div
	class="flex min-h-screen flex-col items-center justify-center gap-6 bg-zinc-50 p-4 dark:bg-zinc-950"
>
	<Card.Root class="w-full max-w-md">
		<Card.Header>
			<Card.Title class="text-2xl font-bold">
				{#if data.clientName}
					Allow {data.clientName} to use Technikpool?
				{:else}
					Allow this app to use Technikpool?
				{/if}
			</Card.Title>
			<Card.Description>
				It will act as you, signed in as {data.user?.email}, with exactly your rights: it can read
				and change everything you can, in every organization you belong to.
			</Card.Description>
		</Card.Header>
		<Card.Content class="space-y-4">
			{#if data.redirectHost}
				<p class="text-sm text-muted-foreground">
					After this you go back to <span class="font-medium text-foreground"
						>{data.redirectHost}</span
					>. Only allow it if you set this connection up yourself just now.
				</p>
			{/if}
			<p class="text-sm text-muted-foreground">
				You can take the access back at any time under Connected apps on your profile.
			</p>
			{#if !data.signed}
				<p class="text-sm text-destructive">
					This page was opened without a sign-in request. Start again from the app.
				</p>
			{/if}
			{#if error}
				<p class="text-sm text-destructive">{error}</p>
			{/if}
			<div class="flex gap-2">
				<Button onclick={() => decide(true)} disabled={busy || !data.signed}>Allow</Button>
				<Button variant="outline" onclick={() => decide(false)} disabled={busy || !data.signed}
					>Deny</Button
				>
			</div>
		</Card.Content>
	</Card.Root>
</div>
