<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { getErrorMessage, plural } from '#lib/utils.js';
	import { toast } from 'svelte-sonner';
	import {
		groupBillingItems,
		isServiceItem,
		parseLineGroups,
		type LineGroup
	} from '#lib/billing-lines.js';
	import { SvelteSet } from 'svelte/reactivity';
	import { localizedName } from '#lib/category.js';
	import { formatQuantity, serviceUnitShort } from '#lib/service-lines.svelte.js';
	import {
		deleteServiceLine,
		moveServiceLine,
		setHideZeroLines,
		ungroupBillingLines,
		updateBillingLineGroup
	} from '#lib/remote/offers.remote.js';
	import { ChevronDown, ChevronUp } from '@lucide/svelte';
	import { ProductThumb } from '#lib/components/ui/product-thumb/index.js';
	import ServiceLineModal from './service-line-modal.svelte';
	import LineGroupModal from './line-group-modal.svelte';
	import type { BillingItem, DurationInfo, EditedServiceLine, ServiceLineTarget } from './types';
	import { billingTotals, type DiscountType } from '#lib/billing-totals.js';
	import { loanMargins, type LoanCostEntry, type LoanLine } from '#lib/loan-margins.js';

	let {
		items,
		emptyMessage,
		editable,
		dayCount,
		fullDuration,
		showDuration,
		discountType,
		discountValue,
		vatRatePercent,
		noVat,
		onSaveDayCount,
		onSaveDiscount,
		onSaveItemRate,
		categoryRates = [],
		serviceTarget,
		afterItems,
		asideTop,
		loanCosts = null,
		lineGroups = [],
		hideZeroLines = false
	}: {
		/** The document's collective lines, its `lineGroups` column (billing-lines.ts). */
		lineGroups?: unknown;
		/** Whether 0,00 € lines are left off the PDF. */
		hideZeroLines?: boolean;
		/**
		 * What the lenders charge for the borrowed equipment on this document
		 * (`getLoanCosts`); each such line then shows what passing it on earns.
		 */
		loanCosts?: LoanCostEntry[] | null;
		/** Where service lines are added; without it the document takes none. */
		serviceTarget?: ServiceLineTarget;
		/** Rendered under the line items, in the wide column. */
		afterItems?: Snippet;
		/** Rendered above the day count, at the top of the side column. */
		asideTop?: Snippet;
		items: BillingItem[];
		emptyMessage: string;
		editable: boolean;
		dayCount: number;
		fullDuration: DurationInfo;
		showDuration: DurationInfo;
		discountType: DiscountType | null;
		discountValue: number | null;
		vatRatePercent: number;
		noVat: boolean;
		onSaveDayCount: (dayCount: number) => Promise<void>;
		onSaveDiscount: (
			discountType: DiscountType | undefined,
			discountValue: number | undefined
		) => Promise<void>;
		onSaveItemRate: (itemIds: string[], ratePercent: number) => Promise<void>;
		categoryRates?: { categoryId: string; percentage: unknown }[];
	} = $props();

	function fmtEUR(n: number): string {
		return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	}

	function fmtDateRange(d: DurationInfo): string {
		if (!d.start && !d.end) return '—';
		const fmt = (v: Date | string) => new Date(v).toLocaleDateString('de-DE');
		if (d.start && d.end) {
			return fmt(d.start) === fmt(d.end) ? fmt(d.start) : `${fmt(d.start)} – ${fmt(d.end)}`;
		}
		return fmt((d.start ?? d.end)!);
	}

	// Units of one product show as a single quantity line — see $lib/billing-lines.
	let groups = $derived(
		groupBillingItems(
			items,
			(item) =>
				localizedName(item.categoryName, item.categoryNameDe) ||
				(item.kind === 'SERVICE' ? 'Other' : 'Uncategorized'),
			{ lineGroups, hideZeroLines }
		)
	);

	let totals = $derived(billingTotals({ items, discountType, discountValue, vatRatePercent }));
	let subtotal = $derived(totals.subtotal);
	let discountAmount = $derived(totals.discount);
	let netTotal = $derived(totals.net);
	let vatAmount = $derived(totals.vat);
	let grossTotal = $derived(totals.gross);

	// ── Margin on borrowed equipment ──
	let margins = $derived(
		loanCosts ? loanMargins(items, loanCosts, subtotal > 0 ? netTotal / subtotal : 1) : null
	);
	/** A display line's share: the sum over its units, open if any of them is. */
	function lineMargin(line: LineGroup<BillingItem>) {
		if (!margins) return null;
		const parts = line.items
			.map((item) => margins!.lines.get(item.id))
			.filter((part): part is LoanLine => !!part);
		if (parts.length === 0) return null;
		const open = parts.some((part) => part.cost === null);
		const cost = open ? null : parts.reduce((sum, part) => sum + part.cost!, 0);
		const revenue = parts.reduce((sum, part) => sum + part.revenue, 0);
		return {
			lenderName: parts[0].lenderName,
			free: parts.every((part) => part.free),
			cost,
			margin: cost === null ? null : revenue - cost
		};
	}
	function signedEUR(n: number) {
		return `${n >= 0 ? '+' : '−'}${fmtEUR(Math.abs(n))}`;
	}

	// ── Day count ──
	let dayCountDraft = $derived(String(dayCount));
	let savingDayCount = $state(false);
	// Same rule as the discount: Save only for a different, valid count.
	let dayCountDirty = $derived(
		String(dayCountDraft).trim() !== '' &&
			Number(dayCountDraft) >= 1 &&
			Number(dayCountDraft) !== dayCount
	);
	async function saveDayCount() {
		savingDayCount = true;
		try {
			await onSaveDayCount(Number(dayCountDraft));
			toast.success('Day count updated');
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			savingDayCount = false;
		}
	}

	// ── Discount ──
	// "Until" is the editor's word for a fixed price: the customer pays this
	// much, whatever the lines add up to. It is stored as that price
	// (TARGET_NET / TARGET_GROSS) and the discount follows the lines — see
	// billingTotals. It used to be stored as the amount it worked out to on the
	// day, and the next line added left the total off the agreed price.
	let discountTypeDraft = $state<'NONE' | 'PERCENT' | 'AMOUNT' | 'UNTIL'>('NONE');
	let discountValueDraft = $state('');
	let untilTargetDraft = $state('');
	let untilMode = $state<'NET' | 'GROSS'>('NET');
	let isTarget = $derived(discountType === 'TARGET_NET' || discountType === 'TARGET_GROSS');

	function resetDiscountDrafts() {
		if (discountType === 'TARGET_NET' || discountType === 'TARGET_GROSS') {
			discountTypeDraft = 'UNTIL';
			untilTargetDraft = discountValue?.toString() ?? '';
			untilMode = discountType === 'TARGET_GROSS' ? 'GROSS' : 'NET';
			discountValueDraft = '';
		} else {
			discountTypeDraft = discountType ?? 'NONE';
			discountValueDraft = discountValue?.toString() ?? '';
			untilTargetDraft = '';
		}
	}
	$effect(resetDiscountDrafts);
	let savingDiscount = $state(false);

	/** What the drafted fixed price is stored as. */
	let untilType = $derived<DiscountType>(
		untilMode === 'GROSS' && !noVat ? 'TARGET_GROSS' : 'TARGET_NET'
	);
	/** The discount the drafted fixed price works out to on today's lines. */
	let untilComputedDiscount = $derived.by(() => {
		const target = Number(untilTargetDraft);
		if (!untilTargetDraft || Number.isNaN(target)) return null;
		return billingTotals({
			items,
			discountType: untilType,
			discountValue: target,
			vatRatePercent
		}).discount;
	});

	// Save only appears once the draft says something the document doesn't. The
	// drafts are reset from the props after a save, which is also what hides it
	// again. Read through String(): a number field bound to them hands back a
	// number once something is typed, and `.trim()` on that threw — taking the
	// whole offer page down with it.
	let discountDirty = $derived.by(() => {
		const differs = (a: number, b: number | null) => b == null || Math.abs(a - b) > 0.000001;
		switch (discountTypeDraft) {
			case 'NONE':
				return discountType != null;
			case 'UNTIL':
				return (
					String(untilTargetDraft).trim() !== '' &&
					(discountType !== untilType || differs(Number(untilTargetDraft), discountValue))
				);
			default:
				if (discountTypeDraft !== discountType) return true;
				return (
					String(discountValueDraft).trim() !== '' &&
					differs(Number(discountValueDraft), discountValue)
				);
		}
	});

	// The discount is a single line of the totals until someone reaches for the
	// pen; closing it again throws away whatever wasn't saved.
	let editingDiscount = $state(false);
	function toggleDiscountEditor() {
		if (editingDiscount) resetDiscountDrafts();
		editingDiscount = !editingDiscount;
	}

	async function saveDiscount() {
		if (discountTypeDraft === 'UNTIL' && untilComputedDiscount == null) {
			toast.error('Enter a target amount');
			return;
		}
		savingDiscount = true;
		try {
			if (discountTypeDraft === 'UNTIL') {
				await onSaveDiscount(untilType, Number(untilTargetDraft));
			} else {
				await onSaveDiscount(
					discountTypeDraft === 'NONE' ? undefined : discountTypeDraft,
					discountTypeDraft === 'NONE' ? undefined : Number(discountValueDraft)
				);
			}
			toast.success('Discount updated');
			editingDiscount = false;
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			savingDiscount = false;
		}
	}

	// ── Per-line rate override ──
	// Keyed by the collapsed line, and saved onto every unit behind it.
	let rateEdits = $state<Record<string, string>>({});
	let savingCategory = $state<string | null>(null);
	let categoryRateById = $derived(
		new Map(categoryRates.map((rate) => [rate.categoryId, Number(rate.percentage)]))
	);
	async function saveRate(lineKey: string, itemIds: string[]) {
		const value = rateEdits[lineKey];
		if (value === undefined || value === '') return;
		try {
			await onSaveItemRate(itemIds, Number(value));
			toast.success('Rate updated');
			delete rateEdits[lineKey];
		} catch (err) {
			toast.error(getErrorMessage(err));
		}
	}

	// ── Service lines ──
	let serviceModalOpen = $state(false);
	let editedService = $state<EditedServiceLine | null>(null);
	let busyServiceLine = $state<string | null>(null);

	function openAddService() {
		editedService = null;
		serviceModalOpen = true;
	}

	function openEditService(line: LineGroup<BillingItem>) {
		const item = line.items[0];
		editedService = {
			id: item.id,
			serviceId: item.serviceId ?? null,
			name: item.description,
			note: item.note ?? null,
			categoryId: item.categoryId,
			quantity: Number(item.quantity),
			unit: item.unit ?? null,
			unitPrice: Number(item.unitPrice),
			perDay: item.perDay ?? false
		};
		serviceModalOpen = true;
	}

	async function serviceAction(lineId: string, action: () => Promise<void>) {
		busyServiceLine = lineId;
		try {
			await action();
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			busyServiceLine = null;
		}
	}

	function removeService(line: LineGroup<BillingItem>) {
		if (!serviceTarget || !confirm(`Remove "${line.label}" from this document?`)) return;
		const kind = serviceTarget.kind;
		const lineId = line.items[0].id;
		return serviceAction(lineId, async () => {
			await deleteServiceLine({ kind, lineId });
			toast.success('Service removed');
		});
	}

	function moveService(line: LineGroup<BillingItem>, direction: 'up' | 'down') {
		if (!serviceTarget) return;
		const kind = serviceTarget.kind;
		const lineId = line.items[0].id;
		return serviceAction(lineId, () => moveServiceLine({ kind, lineId, direction }));
	}

	// ── Collective lines ──
	// Lines are picked by their product (or kit), which is what a group keeps.
	let canGroup = $derived(editable && !!serviceTarget);
	let existingGroups = $derived(parseLineGroups(lineGroups));
	const selectedKeys = new SvelteSet<string>();
	const expandedGroups = new SvelteSet<string>();
	let groupModalOpen = $state(false);
	let renamedGroup = $state<{ id: string; label: string } | null>(null);
	let busyGroup = $state<string | null>(null);
	let savingZeroLines = $state(false);
	let hasZeroLines = $derived(
		items.some((item) => item.kind !== 'SERVICE' && Math.round(Number(item.lineTotal) * 100) === 0)
	);

	function toggleSelected(key: string) {
		if (selectedKeys.has(key)) selectedKeys.delete(key);
		else selectedKeys.add(key);
	}

	/** The lines of a section that can be picked: equipment not already folded into one. */
	function selectableKeys(lines: LineGroup<BillingItem>[]): string[] {
		return lines.flatMap((line) =>
			line.groupKey && !line.service && !line.collective ? [line.groupKey] : []
		);
	}

	function toggleSection(keys: string[], select: boolean) {
		for (const key of keys) {
			if (select) selectedKeys.add(key);
			else selectedKeys.delete(key);
		}
	}

	function toggleExpanded(id: string) {
		if (expandedGroups.has(id)) expandedGroups.delete(id);
		else expandedGroups.add(id);
	}

	function openGroupSelected() {
		renamedGroup = null;
		groupModalOpen = true;
	}

	function openRenameGroup(id: string, label: string) {
		renamedGroup = { id, label };
		groupModalOpen = true;
	}

	async function groupAction(groupId: string, action: () => Promise<void>) {
		busyGroup = groupId;
		try {
			await action();
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			busyGroup = null;
		}
	}

	function ungroup(groupId: string) {
		if (!serviceTarget) return;
		const { kind, documentId } = serviceTarget;
		return groupAction(groupId, async () => {
			await ungroupBillingLines({ kind, documentId, groupId });
			toast.success('Collective line split');
		});
	}

	function takeOut(groupId: string, key: string) {
		if (!serviceTarget) return;
		const { kind, documentId } = serviceTarget;
		return groupAction(groupId, () =>
			updateBillingLineGroup({ kind, documentId, groupId, removeKeys: [key] })
		);
	}

	async function toggleZeroLines(hide: boolean) {
		if (!serviceTarget) return;
		savingZeroLines = true;
		try {
			await setHideZeroLines({
				kind: serviceTarget.kind,
				documentId: serviceTarget.documentId,
				hide
			});
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			savingZeroLines = false;
		}
	}

	async function applyCategoryRate(categoryId: string, itemIds: string[], ratePercent: number) {
		savingCategory = categoryId;
		try {
			await onSaveItemRate(itemIds, ratePercent);
			toast.success('Category rate applied');
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			savingCategory = null;
		}
	}
</script>

<div class="grid gap-6 lg:grid-cols-3">
	<div class="min-w-0 lg:col-span-2">
		{#if items.length === 0}
			<div class="rounded-md border py-12 text-center text-muted-foreground">
				{emptyMessage}
			</div>
		{:else}
			<div class="overflow-x-auto rounded-md border">
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b bg-muted/30">
							<th class="px-4 py-3 text-left font-medium text-muted-foreground">Item</th>
							<th class="px-4 py-3 text-right font-medium text-muted-foreground">Qty</th>
							<th class="px-4 py-3 text-right font-medium text-muted-foreground">Purchase price</th>
							<th class="px-4 py-3 text-right font-medium text-muted-foreground">Rate %/day</th>
							<th class="px-4 py-3 text-right font-medium text-muted-foreground">Daily rate</th>
							<th class="px-4 py-3 text-right font-medium text-muted-foreground">Line total</th>
						</tr>
					</thead>
					<tbody>
						{#each groups as group (group.key)}
							{@const categoryRate = categoryRateById.get(group.key)}
							<!-- By item, not by line: a collective line has no rate of its own, and it may
							hold lines of other sections, which keep their own category's rate. -->
							{@const offRate =
								categoryRate === undefined
									? []
									: group.lines
											.flatMap((line) => line.items)
											.filter(
												(item) =>
													!isServiceItem(item) &&
													item.categoryId === group.key &&
													Math.abs(Number(item.ratePercent) - categoryRate) > 0.000001
											)}
							{@const sectionKeys = selectableKeys(group.lines)}
							{@const sectionPicked = sectionKeys.filter((key) => selectedKeys.has(key)).length}
							<tr class="border-b bg-muted/20">
								<td colspan="6" class="px-4 py-2 text-xs font-semibold tracking-wide">
									<div class="flex flex-wrap items-center justify-between gap-2">
										<span class="inline-flex items-center gap-1.5">
											{#if canGroup && sectionKeys.length > 0}
												<input
													type="checkbox"
													class="mr-1 shrink-0"
													aria-label="Select the whole section"
													checked={sectionPicked === sectionKeys.length}
													indeterminate={sectionPicked > 0 && sectionPicked < sectionKeys.length}
													onchange={() =>
														toggleSection(sectionKeys, sectionPicked < sectionKeys.length)}
												/>
											{/if}
											<span
												class="h-2 w-2 shrink-0 rounded-full"
												style="background-color: {group.color ?? '#a1a1aa'}"
											></span>
											{group.name}
										</span>
										{#if categoryRate !== undefined}
											<div class="flex items-center gap-2 font-normal tracking-normal normal-case">
												<span class="text-muted-foreground"
													>Category rate: {categoryRate}% / day</span
												>
												{#if editable && offRate.length > 0}
													<Button
														size="sm"
														variant="outline"
														disabled={savingCategory === group.key}
														onclick={() =>
															applyCategoryRate(
																group.key,
																offRate.map((item) => item.id),
																categoryRate
															)}
													>
														{savingCategory === group.key ? 'Applying…' : 'Apply to all'}
													</Button>
												{/if}
											</div>
										{/if}
									</div>
								</td>
							</tr>
							{#each group.lines as line, lineIndex (line.key)}
								{#if line.service}
									{@const service = line.service}
									{@const busy = busyServiceLine === line.items[0].id}
									<tr class="border-b transition-colors last:border-0 hover:bg-muted/30">
										<td class="px-4 py-3">
											<div class="flex items-start justify-between gap-2">
												<div class="min-w-0">
													<p>{line.label}</p>
													{#if service.note}
														<p class="text-xs whitespace-pre-line text-muted-foreground">
															{service.note}
														</p>
													{/if}
												</div>
												{#if editable && serviceTarget}
													<div class="flex shrink-0 items-center">
														<Button
															size="icon-xs"
															variant="ghost"
															title="Move up"
															disabled={busy || lineIndex === 0}
															onclick={() => moveService(line, 'up')}><ChevronUp /></Button
														>
														<Button
															size="icon-xs"
															variant="ghost"
															title="Move down"
															disabled={busy || lineIndex === group.lines.length - 1}
															onclick={() => moveService(line, 'down')}><ChevronDown /></Button
														>
														<Button
															size="icon-xs"
															variant="ghost"
															icon="edit"
															title="Edit service"
															disabled={busy}
															onclick={() => openEditService(line)}
														/>
														<Button
															size="icon-xs"
															variant="ghost"
															icon="delete"
															title="Remove service"
															disabled={busy}
															onclick={() => removeService(line)}
														/>
													</div>
												{/if}
											</div>
										</td>
										<td class="px-4 py-3 text-right whitespace-nowrap tabular-nums">
											{formatQuantity(line.quantity)}
											{serviceUnitShort(service.unit)}
										</td>
										<td colspan="3" class="px-4 py-3 text-right text-muted-foreground tabular-nums">
											× {fmtEUR(service.unitPrice)}
											{#if service.perDay}
												<span class="whitespace-nowrap">× {dayCount} d</span>
											{/if}
										</td>
										<td class="px-4 py-3 text-right font-medium tabular-nums"
											>{fmtEUR(line.lineTotal)}</td
										>
									</tr>
								{:else if line.collective}
									{@const collective = line.collective}
									{@const open = expandedGroups.has(collective.id)}
									<tr
										class="border-b transition-colors last:border-0 hover:bg-muted/30 {line.hidden
											? 'opacity-60'
											: ''}"
									>
										<td class="px-4 py-3">
											<div class="flex items-start justify-between gap-2">
												<div class="flex min-w-0 items-start gap-2">
													<Button
														size="icon-xs"
														variant="ghost"
														title={open ? 'Hide lines' : 'Show lines'}
														aria-expanded={open}
														onclick={() => toggleExpanded(collective.id)}
														>{#if open}<ChevronUp />{:else}<ChevronDown />{/if}</Button
													>
													<div class="min-w-0">
														<p class="font-medium">{line.label}</p>
														{#if collective.contents}
															<p class="text-xs text-muted-foreground">{collective.contents}</p>
														{/if}
													</div>
												</div>
												{#if canGroup}
													<div class="flex shrink-0 items-center">
														<Button
															size="icon-xs"
															variant="ghost"
															icon="edit"
															title="Rename collective line"
															disabled={busyGroup === collective.id}
															onclick={() => openRenameGroup(collective.id, line.label)}
														/>
														<Button
															size="icon-xs"
															variant="ghost"
															icon="delete"
															title="Split into its lines"
															disabled={busyGroup === collective.id}
															onclick={() => ungroup(collective.id)}
														/>
													</div>
												{/if}
											</div>
										</td>
										<td class="px-4 py-3 text-right whitespace-nowrap tabular-nums">1 flat</td>
										<td colspan="3" class="px-4 py-3 text-right text-muted-foreground">
											{plural(collective.members.length, ['# line', '# lines'])}
										</td>
										<td class="px-4 py-3 text-right font-medium tabular-nums"
											>{fmtEUR(line.lineTotal)}</td
										>
									</tr>
									{#if open}
										{#each collective.members as member (member.key)}
											{@render equipmentRow(member, collective.id)}
										{/each}
									{/if}
								{:else}
									{@render equipmentRow(line, null)}
								{/if}
							{/each}
							<tr class="border-b bg-muted/10 last:border-0">
								<td colspan="5" class="px-4 py-2 text-right text-xs text-muted-foreground">
									Subtotal {group.name}
								</td>
								<td class="px-4 py-2 text-right text-xs font-semibold tabular-nums"
									>{fmtEUR(group.subtotal)}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		{#if editable && serviceTarget}
			<!-- Sticky, so the selection can be grouped from wherever the list was scrolled to. -->
			<div
				class="sticky bottom-2 mt-3 flex flex-wrap items-center gap-2 rounded-md border bg-background px-3 py-2 shadow-sm"
			>
				<Button icon="add" variant="outline" size="sm" onclick={openAddService}>Add line</Button>
				{#if selectedKeys.size > 0}
					<Button size="sm" onclick={openGroupSelected}>
						{plural(selectedKeys.size, ['Combine # line…', 'Combine # lines…'])}
					</Button>
					<Button size="sm" variant="ghost" onclick={() => selectedKeys.clear()}>Clear</Button>
				{/if}
				{#if hasZeroLines || !hideZeroLines}
					<label class="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
						<input
							type="checkbox"
							checked={hideZeroLines}
							disabled={savingZeroLines}
							onchange={(e) => toggleZeroLines((e.target as HTMLInputElement).checked)}
						/>
						<span>Leave 0,00 € lines off the PDF</span>
					</label>
				{/if}
			</div>
		{/if}
		{#if afterItems}
			<div class="mt-6">{@render afterItems()}</div>
		{/if}
	</div>

	<div class="min-w-0 space-y-4">
		{@render asideTop?.()}
		<Card.Root>
			<Card.Header>
				<Card.Title>Day count</Card.Title>
			</Card.Header>
			<Card.Content class="space-y-3">
				<div class="space-y-1 text-xs text-muted-foreground">
					<div class="flex justify-between gap-2">
						<span>Full production duration</span>
						<span class="text-right"
							>{fullDuration.days != null ? `${fullDuration.days} d` : '—'} · {fmtDateRange(
								fullDuration
							)}</span
						>
					</div>
					<div class="flex justify-between gap-2">
						<span>Show duration</span>
						<span class="text-right"
							>{showDuration.days != null ? `${showDuration.days} d` : '—'} · {fmtDateRange(
								showDuration
							)}</span
						>
					</div>
				</div>
				{#if editable}
					<div class="flex items-center gap-2 border-t pt-3">
						<Input type="number" min="1" bind:value={dayCountDraft} class="w-24" />
						{#if dayCountDirty || savingDayCount}
							<Button size="sm" variant="outline" disabled={savingDayCount} onclick={saveDayCount}
								>Save</Button
							>
						{/if}
					</div>
					<p class="text-xs text-muted-foreground">Applies to all line items.</p>
				{:else}
					<p class="border-t pt-3 text-sm font-medium">{dayCount} d billed</p>
				{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Total</Card.Title>
			</Card.Header>
			<Card.Content class="space-y-2 text-sm">
				<div class="flex justify-between">
					<span>Subtotal</span><span>{fmtEUR(subtotal)}</span>
				</div>
				<!-- The discount is edited on the line it produces, so the effect of a
				     change can be read off right where it is made. -->
				{#if editable}
					<div class="space-y-1.5">
						<div class="flex items-center justify-between text-muted-foreground">
							<!-- The label in its own span, so the catalogue keeps the plain
							     "Discount" rather than a message with the button inside it. -->
							<span class="inline-flex items-center gap-1"
								><span>Discount</span><button
									type="button"
									onclick={toggleDiscountEditor}
									aria-expanded={editingDiscount}
									title="Edit discount"
									class="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground {editingDiscount
										? 'bg-muted text-foreground'
										: ''}"
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="13"
										height="13"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
									>
										<path
											d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
										/>
										<path d="m15 5 4 4" />
									</svg>
								</button></span
							><span>{discountAmount > 0 ? `−${fmtEUR(discountAmount)}` : '—'}</span>
						</div>
						{#if editingDiscount}
							<div class="flex flex-wrap items-center gap-1.5">
								<select
									bind:value={discountTypeDraft}
									class="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs focus:ring-2 focus:ring-ring focus:outline-none"
								>
									<option value="NONE">No discount</option>
									<option value="PERCENT">Percent</option>
									<option value="AMOUNT">Amount (€)</option>
									<option value="UNTIL">Until (fixed price)</option>
								</select>
								{#if discountTypeDraft === 'PERCENT' || discountTypeDraft === 'AMOUNT'}
									<Input
										type="number"
										min="0"
										step="0.01"
										bind:value={discountValueDraft}
										class="h-8 w-20 text-right text-xs"
									/>
								{:else if discountTypeDraft === 'UNTIL'}
									<Input
										type="number"
										min="0"
										step="0.01"
										placeholder="Target price"
										bind:value={untilTargetDraft}
										class="h-8 w-24 text-right text-xs"
									/>
									{#if !noVat}
										<select
											bind:value={untilMode}
											class="h-8 rounded-md border border-input bg-background px-1.5 text-xs focus:ring-2 focus:ring-ring focus:outline-none"
										>
											<option value="NET">Net</option>
											<option value="GROSS">Gross</option>
										</select>
									{/if}
								{/if}
								{#if discountDirty || savingDiscount}
									<Button
										size="sm"
										variant="outline"
										disabled={savingDiscount}
										onclick={saveDiscount}>Save</Button
									>
								{/if}
							</div>
							{#if discountTypeDraft === 'UNTIL' && untilComputedDiscount != null}
								<p class="text-xs text-muted-foreground">
									Discount right now: {fmtEUR(untilComputedDiscount)} — it follows when lines are added
									or removed.
								</p>
							{/if}
						{:else if isTarget && discountValue != null}
							<p class="text-xs text-muted-foreground">
								{discountType === 'TARGET_GROSS'
									? `Fixed price ${fmtEUR(discountValue)} gross`
									: `Fixed price ${fmtEUR(discountValue)} net`}
							</p>
						{/if}
					</div>
				{:else if discountAmount > 0}
					<div class="flex justify-between text-muted-foreground">
						<span>Discount</span><span>−{fmtEUR(discountAmount)}</span>
					</div>
					{#if isTarget && discountValue != null}
						<p class="text-xs text-muted-foreground">
							{discountType === 'TARGET_GROSS'
								? `Fixed price ${fmtEUR(discountValue)} gross`
								: `Fixed price ${fmtEUR(discountValue)} net`}
						</p>
					{/if}
				{/if}
				<div class="flex justify-between border-t pt-2">
					<span>Net total</span><span>{fmtEUR(netTotal)}</span>
				</div>
				{#if vatRatePercent > 0}
					<div class="flex justify-between text-muted-foreground">
						<span>VAT ({vatRatePercent}%)</span><span>{fmtEUR(vatAmount)}</span>
					</div>
				{/if}
				<div class="flex justify-between border-t pt-2 text-base font-semibold">
					<span>Total</span><span>{fmtEUR(grossTotal)}</span>
				</div>
				<p class="text-xs text-muted-foreground">
					{noVat
						? 'No VAT charged (§19 UStG Kleinunternehmer) — net = gross'
						: `Includes ${vatRatePercent}% German VAT`}
				</p>
			</Card.Content>
		</Card.Root>
		{#if margins && (margins.lines.size > 0 || margins.unbilled.units > 0)}
			{@const m = margins}
			<Card.Root>
				<Card.Header>
					<Card.Title>Borrowed equipment</Card.Title>
					<Card.Description>What passing it on earns — not shown to the customer.</Card.Description>
				</Card.Header>
				<Card.Content class="space-y-3 text-sm">
					{#if m.lines.size > 0}
						<dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
							<dt class="text-muted-foreground">Charged here</dt>
							<dd class="text-right tabular-nums">{fmtEUR(m.revenue)}</dd>
							<dt class="text-muted-foreground">Lenders charge</dt>
							<dd class="text-right tabular-nums">{fmtEUR(m.cost)}</dd>
							<dt class="font-medium">Margin</dt>
							<dd
								class="text-right font-semibold tabular-nums {m.revenue - m.cost > 0
									? 'text-emerald-600 dark:text-emerald-400'
									: 'text-red-600 dark:text-red-400'}"
							>
								{signedEUR(m.revenue - m.cost)}
							</dd>
						</dl>
						{#if m.open > 0}
							<p class="text-xs text-muted-foreground">
								{plural(m.open, [
									'# line is left out: its lender has not sent an offer or invoice yet.',
									'# lines are left out: their lenders have not sent an offer or invoice yet.'
								])}
							</p>
						{/if}
					{/if}
					{#if m.unbilled.units > 0}
						<p
							class="rounded-md border border-red-500/40 bg-red-50/60 px-3 py-2 text-red-700 dark:bg-red-950/20 dark:text-red-300"
						>
							{plural(m.unbilled.units, [
								'# borrowed unit is not passed on here.',
								'# borrowed units are not passed on here.'
							])}
							{#if m.unbilled.cost > 0}
								The lenders charge {fmtEUR(m.unbilled.cost)} for it.
							{/if}
						</p>
					{/if}
				</Card.Content>
			</Card.Root>
		{/if}
	</div>
</div>

{#if serviceTarget}
	<ServiceLineModal
		bind:open={serviceModalOpen}
		target={serviceTarget}
		{dayCount}
		line={editedService}
	/>
	<LineGroupModal
		bind:open={groupModalOpen}
		target={serviceTarget}
		keys={[...selectedKeys]}
		groups={existingGroups}
		renamed={renamedGroup}
		onDone={() => selectedKeys.clear()}
	/>
{/if}

<!-- Last in the file: a snippet ends wuchale's extraction of plain text after it. -->
{#snippet equipmentRow(line: LineGroup<BillingItem>, memberOf: string | null)}
	{@const loan = lineMargin(line)}
	<tr
		class="border-b transition-colors last:border-0 hover:bg-muted/30 {memberOf
			? 'bg-muted/10'
			: ''} {line.hidden ? 'opacity-60' : ''}"
	>
		<td class="px-4 py-3 {memberOf ? 'pl-10' : ''}">
			<div class="flex items-center gap-2">
				{#if canGroup && line.groupKey && !memberOf}
					<input
						type="checkbox"
						class="shrink-0"
						aria-label="Select for a collective line"
						checked={selectedKeys.has(line.groupKey)}
						onchange={() => toggleSelected(line.groupKey!)}
					/>
				{/if}
				<ProductThumb path={line.items[0].imagePath} alt={line.label} />
				<div class="min-w-0">
					<span>{line.label}</span>
					{#if line.hidden}
						<p class="text-xs text-muted-foreground">Not printed: 0,00 €</p>
					{/if}
					{#if loan}
						<p class="text-xs text-muted-foreground">
							{#if loan.free}
								Borrowed free of charge from {loan.lenderName}
							{:else if loan.cost === null}
								Borrowed from {loan.lenderName} · cost not known yet
							{:else}
								Borrowed from {loan.lenderName} · costs {fmtEUR(loan.cost)}
							{/if}
							{#if loan.margin !== null}
								<span
									class="font-medium {loan.margin > 0
										? 'text-emerald-600 dark:text-emerald-400'
										: 'text-red-600 dark:text-red-400'}">· {signedEUR(loan.margin)}</span
								>
							{/if}
						</p>
					{/if}
				</div>
				{#if memberOf && canGroup && line.groupKey}
					<Button
						size="icon-xs"
						variant="ghost"
						icon="close"
						class="ml-auto shrink-0"
						title="Take out of the collective line"
						disabled={busyGroup === memberOf}
						onclick={() => takeOut(memberOf, line.groupKey!)}
					/>
				{/if}
			</div>
		</td>
		<td class="px-4 py-3 text-right tabular-nums">{line.quantity}×</td>
		<td class="px-4 py-3 text-right tabular-nums">{fmtEUR(line.netPurchasePrice)}</td>
		<td class="px-4 py-3 text-right">
			{#if editable}
				<div class="flex items-center justify-end gap-1">
					<Input
						type="number"
						min="0"
						step="0.01"
						value={rateEdits[line.key] ?? String(line.ratePercent)}
						oninput={(e) => {
							rateEdits[line.key] = (e.target as HTMLInputElement).value;
						}}
						class="w-20 text-right"
					/>
					{#if rateEdits[line.key] !== undefined}
						<Button
							size="sm"
							variant="outline"
							onclick={() =>
								saveRate(
									line.key,
									line.items.map((i) => i.id)
								)}>Save</Button
						>
					{/if}
				</div>
			{:else}
				{line.ratePercent}%
			{/if}
		</td>
		<td class="px-4 py-3 text-right tabular-nums">{fmtEUR(line.dailyRate)}</td>
		<td class="px-4 py-3 text-right font-medium tabular-nums">{fmtEUR(line.lineTotal)}</td>
	</tr>
{/snippet}
