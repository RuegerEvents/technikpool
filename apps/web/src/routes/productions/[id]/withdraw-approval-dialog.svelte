<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Modal } from '#lib/components/ui/modal/index.js';
	import { getErrorMessage, plural } from '#lib/utils.js';
	import { withdrawProductionApprovals } from '#lib/remote/productions.remote.js';

	// A lender takes back units it approved for this production (see
	// `withdrawProductionApprovals`). Held by the page, not the selection bar,
	// so the overlay covers the page rather than the bar.

	let {
		open = $bindable(false),
		itemIds,
		onDone
	}: {
		open: boolean;
		itemIds: string[];
		onDone: () => void;
	} = $props();

	let reason = $state('');
	let working = $state(false);

	async function withdraw() {
		if (!reason.trim()) return;
		working = true;
		try {
			const result = await withdrawProductionApprovals({ itemIds, reason });
			toast.success(
				plural(result.withdrawn, [
					'Approval withdrawn for # unit',
					'Approval withdrawn for # units'
				])
			);
			open = false;
			reason = '';
			onDone();
			// The lender's part ended with it, and so did its view of the production.
			if (!result.stillVisible) await goto(resolve('productions'));
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			working = false;
		}
	}
</script>

<Modal bind:open title="Withdraw approval" size="md" dismissible={!working}>
	{#snippet children()}
		<div class="space-y-4">
			<p class="text-sm text-muted-foreground">
				{plural(itemIds.length, [
					'# approved unit is no longer held for this production.',
					'# approved units are no longer held for this production.'
				])}
				The borrowing organization is told by email, with your reason.
			</p>
			<div class="space-y-2">
				<Label for="withdrawReason">Reason *</Label>
				<textarea
					id="withdrawReason"
					bind:value={reason}
					rows="3"
					placeholder="We no longer work together"
					class="w-full rounded-md border bg-background px-3 py-2 text-sm"></textarea>
			</div>
		</div>
	{/snippet}
	{#snippet footer()}
		<Button variant="destructive" disabled={working || !reason.trim()} onclick={withdraw}>
			{working ? 'Withdrawing…' : 'Withdraw approval'}
		</Button>
		<Button variant="outline" disabled={working} onclick={() => (open = false)}
			>Keep approval</Button
		>
	{/snippet}
</Modal>
