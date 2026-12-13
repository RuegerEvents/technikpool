<script lang="ts">
	import { insuredFromChoice, unitInsuranceChoice, type UnitInsurance } from '#lib/insurance.js';
	import { EQUIPMENT_VIEWS } from '#lib/equipment-views.js';
	import { CableColorDot } from '#lib/components/ui/cable-color/index.js';
	import { BackButton } from '#lib/components/ui/back-button/index.js';
	import { CameraScanButton } from '#lib/components/ui/camera-scan/index.js';
	import { userLabel } from '#lib/user-label.svelte.js';
	import {
		manufacturerIdOf,
		manufacturerSelection,
		withNoManufacturer
	} from '#lib/no-manufacturer.svelte.js';
	import { productLabel } from '#lib/product-label.js';
	import { categoryLabel } from '#lib/category.js';
	import { getErrorMessage, orgLabel, plural } from '#lib/utils.js';
	import {
		CABLE_END_LABEL,
		connectorRole,
		formatLength,
		connectorLabel,
		isCable,
		isLoom,
		loomSummary
	} from '#lib/cable.js';
	import { getConnectors } from '#lib/remote/connectors.remote.js';
	import { imageSrc } from '#lib/images.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Modal } from '#lib/components/ui/modal/index.js';
	import { BundleVsAccessoryInfo } from '#lib/components/ui/bundle-vs-accessory-info/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { CategoryPill } from '#lib/components/ui/category-pill/index.js';
	import { OrgBadge } from '#lib/components/ui/org-badge/index.js';
	import { Fact } from '#lib/components/ui/fact/index.js';
	import { LocationSelect } from '#lib/components/ui/location-select/index.js';
	import { ProductDocuments } from '#lib/components/ui/product-documents/index.js';
	import SerialNumberWarning from '#lib/components/SerialNumberWarning.svelte';
	import {
		Activity,
		Building2,
		CalendarDays,
		ClipboardCheck,
		Ellipsis,
		Euro,
		Factory,
		Hash,
		ImageOff,
		Link2,
		MapPin,
		Package,
		Repeat,
		Shapes,
		Tag,
		Trash2
	} from '@lucide/svelte';
	import {
		ProductFields,
		cableDraftFrom,
		cableInputFrom,
		type ProductDraft
	} from '#lib/components/ui/product-fields/index.js';
	import { DropdownMenu } from 'bits-ui';
	import { resolve } from '$app/paths';
	import { getMyOrgs } from '#lib/remote/orgs.remote.js';
	import { canManageInventory } from '#lib/roles.js';
	import { goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import {
		getAsset,
		getAssets,
		getAssetHistory,
		getPlaceableLocations,
		getCategories,
		updateAsset,
		updateProduct,
		deleteAsset,
		attachAccessory,
		detachAccessory,
		addProductAccessories,
		getAccessoryFanoutPlan,
		getProductAccessoryProfile,
		getProducts,
		getManufacturers,
		getOrgProductPrices,
		setOrgProductPrice
	} from '#lib/remote/assets.remote.js';
	import { CreatableSelect } from '#lib/components/ui/creatable-select/index.js';
	import {
		NewAssetModal,
		type NewAssetModalHandle
	} from '#lib/components/ui/new-asset-modal/index.js';
	import { ProductThumb } from '#lib/components/ui/product-thumb/index.js';
	import { LicenseCredentials } from '#lib/components/ui/license-credentials/index.js';
	import {
		AssetStatusBadge,
		assetStatusDescription,
		assetStatusLabel
	} from '#lib/components/ui/asset-status/index.js';
	import type { TransactionData } from '#lib/types/asset-transaction.js';
	import {
		InspectionDialog,
		InspectionIntervalDialog
	} from '#lib/components/ui/inspection-dialog/index.js';
	import { MainsHint } from '#lib/components/ui/mains-hint/index.js';
	import { DEFAULT_INSPECTION_TYPE_ID, requiredInspectionTypes } from '#lib/inspection-due.js';
	import {
		deleteInspection,
		getAssetInspections,
		getInspectionTypes
	} from '#lib/remote/inspections.remote.js';
	import {
		formatInspectionDay,
		inspectionResultLabel,
		inspectionTypeLabel,
		inspectionState as stateOf,
		inspectionTone as toneOf
	} from '#lib/inspection-ui.svelte.js';
	import { confirmAction } from '#lib/confirm.svelte.js';
	import { page } from '$app/state';
	import { PRODUCT_VIEWS } from '#lib/product-views.js';
	import {
		ASSET_STATUSES,
		isBookableStatus,
		isRetiredStatus,
		type AssetStatus
	} from '#lib/asset-status.js';

	let { assetId }: { assetId: string } = $props();
	let asset = $derived(await getAsset(assetId));
	// Whoever may register equipment somewhere gets "Add devices": the form
	// starts as a copy of this unit and lets them pick one of their orgs.
	let canAddDevices = $derived((await getMyOrgs()).some(canManageInventory));
	let history = $derived(await getAssetHistory(assetId));
	let locations = $derived(await getPlaceableLocations());
	let categories = $derived(await getCategories());

	// Prices are per-org — this page shows and edits the owning org's price
	// for the unit's product. Null when the user only sees the org's equipment.
	let orgPrices = $derived(await getOrgProductPrices(asset.organizationId));
	let orgNetPurchasePrice = $derived.by(() => {
		const row = orgPrices?.find((p) => p.productId === asset.productId);
		return row == null ? undefined : Number(row.netPurchasePrice);
	});

	// Sold and decommissioned freeze everything but the status itself, so the
	// unit can be brought back if it was retired by mistake.
	let retired = $derived(isRetiredStatus(asset.status));
	let displayImagePath = $derived(
		asset.accessories.length > 0 ? asset.generatedImagePath : asset.product.imagePath
	);

	// ── Inspections ───────────────────────────────────────────────────────────
	// Recorded or deleted, never dated by hand: each type's next due date
	// follows from the latest inspection of that type and its interval (see
	// `inspectionDue`). `asset.nextInspectionDue` is the earliest of them.
	let inspections = $derived(await getAssetInspections(assetId));
	let inspectionTypes = $derived(await getInspectionTypes());
	let inspectionState = $derived(stateOf(asset.nextInspectionDue));
	let inspectionTone = $derived(toneOf(inspectionState));
	let requiredTypes = $derived(requiredInspectionTypes(asset.product));
	// Every type the unit is tracked for or its product needs, in type order —
	// a needed one without a schedule is the one worth pointing out.
	let typeRows = $derived(
		inspectionTypes
			.filter(
				(t) => requiredTypes.has(t.id) || asset.inspectionSchedules.some((s) => s.typeId === t.id)
			)
			.map((type) => {
				const schedule = asset.inspectionSchedules.find((s) => s.typeId === type.id) ?? null;
				const latest = inspections.find((i) => i.typeId === type.id) ?? null;
				const state = stateOf(schedule?.nextDue ?? null);
				return { type, schedule, latest, required: requiredTypes.has(type.id), state };
			})
	);
	let overdueRow = $derived(typeRows.find((r) => r.state === 'overdue'));
	function typeName(typeId: string | undefined) {
		const type = inspectionTypes.find((t) => t.id === (typeId ?? DEFAULT_INSPECTION_TYPE_ID));
		return type ? inspectionTypeLabel(type) : '';
	}
	let inspectionTypeId = $state<string | undefined>(undefined);
	let intervalDialogOpen = $state(false);
	let intervalTarget = $state<{ typeId: string; months: number | null }>({
		typeId: DEFAULT_INSPECTION_TYPE_ID,
		months: null
	});
	function recordInspectionOf(typeId?: string) {
		inspectionTypeId = typeId;
		inspectionDialogOpen = true;
	}
	function editInterval(typeId: string, months: number | null) {
		intervalTarget = { typeId, months };
		intervalDialogOpen = true;
	}
	let canInspect = $derived(
		!!page.data.isAdmin ||
			(await getMyOrgs()).some((o) => o.id === asset.organizationId && canManageInventory(o))
	);
	let inspectionDialogOpen = $state(false);
	let deletingInspectionId = $state<string | null>(null);

	async function handleDeleteInspection(inspection: { id: string; performedAt: Date }) {
		const ok = await confirmAction({
			title: 'Delete this inspection?',
			description: `The inspection of ${formatInspectionDay(inspection.performedAt)} is removed and the next due date is worked out again from the ones that remain. Only for an entry made by mistake.`,
			confirmLabel: 'Delete',
			destructive: true
		});
		if (!ok) return;
		deletingInspectionId = inspection.id;
		try {
			await deleteInspection(inspection.id).updates(...EQUIPMENT_VIEWS);
			toast.success('Inspection deleted');
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			deletingInspectionId = null;
		}
	}

	// ── Accessories ───────────────────────────────────────────────────────────
	// What can be attached here: an active unit of this org that is not already
	// somebody's accessory, has none of its own, and isn't in another kit. The
	// same guards `attachAccessory` enforces — this list only saves the round
	// trip that would end in the error message.
	// Not awaited: the org's whole device list is the heaviest query there is,
	// and the page should not wait for it. The picker fills in when it is here.
	let orgAssetsQuery = $derived(getAssets(asset.organizationId));
	let orgAssets = $derived(orgAssetsQuery.current ?? []);
	let attachCandidates = $derived(
		orgAssets
			.filter(
				(a) =>
					a.id !== asset.id &&
					a.parent === null &&
					a.accessories.length === 0 &&
					(a.bundleId === null || a.bundleId === asset.bundleId)
			)
			.map((a) => ({
				id: a.id,
				name: `${productLabel(a.product)}${a.assetTag ? ` (${a.assetTag})` : ''}`
			}))
	);

	// The other units of the same product. What is attached here belongs to this
	// unit alone — a cable is a physical object and it is in one case — so the
	// card says so and offers the fan-out rather than letting someone work
	// through twenty units by hand.
	let siblingProfile = $derived(
		await getProductAccessoryProfile({
			productId: asset.productId,
			organizationId: asset.organizationId
		})
	);

	// Under the units, the catalogue. What someone wants to attach is very often
	// a thing the pool holds none of — every spare cable is already in a case —
	// and the useful answer there is not "type its name in" but "you know this
	// product, register one of it". Picking one drops straight into the create
	// dialog with both pickers filled.
	let catalogueQuery = $derived(getProducts());
	let catalogue = $derived(catalogueQuery.current ?? []);
	let productSuggestions = $derived(catalogue.map((p) => ({ id: p.id, name: productLabel(p) })));

	let attachSelection = $state<{ id: string | null; name: string } | null>(null);
	let attaching = $state(false);

	async function handleAttach() {
		if (!attachSelection?.id) return;
		attaching = true;
		try {
			await attachAccessory({ parentId: assetId, assetId: attachSelection.id }).updates(
				...EQUIPMENT_VIEWS
			);
			attachSelection = null;
			toast.success('Accessory attached');
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			attaching = false;
		}
	}

	async function handleDetach(id: string) {
		attaching = true;
		try {
			await detachAccessory(id).updates(...EQUIPMENT_VIEWS);
			toast.success('Accessory detached');
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			attaching = false;
		}
	}

	// ── New accessory ─────────────────────────────────────────────────────────
	// A cable or bracket that isn't in the pool yet is the ordinary case, not the
	// exception: nobody registers an accessory before they need it. So typing a
	// name the picker doesn't know offers to create it here, already attached,
	// rather than sending someone to /assets/new and back to attach it by hand.
	//
	// No location is offered — an accessory is wherever its parent is, and the
	// command overrides it anyway.
	let newOpen = $state(false);
	let newAssetModal = $state<NewAssetModalHandle | null>(null);

	function openNewAccessory(name: string) {
		newAssetModal?.reset(name);
		newOpen = true;
	}

	// ── Where each accessory stands across the product's units ────────────────
	// An accessory belongs to this unit alone: the cable in this case is not the
	// cable in the next one. But whether the rest of the fleet is set up the same
	// way is the thing nobody can see from here, and it is what turns "attach a
	// cable" into "twenty units, which ones have I done". So each accessory says
	// where it stands, and offers to bring the others into line.
	// Grouped per product, because two identical brackets are one fact about the
	// fleet, not two: the standing is said once, under the last line of its
	// product, so it reads as being about all of them. Untagged units of one
	// product and status are told apart by nothing, so they are one line
	// ("2× Omega bracket"); a tagged one keeps its own line, tag and all.
	type AccessoryLine = {
		key: string;
		accessory: (typeof asset.accessories)[number];
		ids: string[];
		nextInspectionDue: Date | null;
	};
	let accessoryGroups = $derived.by(() => {
		// Built afresh on every run and never mutated afterwards: nothing to make reactive.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const groups = new Map<
			string,
			{ productId: string; lines: AccessoryLine[]; members: typeof asset.accessories }
		>();
		for (const accessory of asset.accessories) {
			let group = groups.get(accessory.productId);
			if (!group) {
				group = { productId: accessory.productId, lines: [], members: [] };
				groups.set(accessory.productId, group);
			}
			group.members.push(accessory);
			const due = accessory.nextInspectionDue ? new Date(accessory.nextInspectionDue) : null;
			const loose =
				accessory.assetTag === null
					? group.lines.find(
							(l) => l.accessory.assetTag === null && l.accessory.status === accessory.status
						)
					: undefined;
			if (loose) {
				loose.ids.push(accessory.id);
				// The earliest date is the one somebody has to act on.
				if (due && (!loose.nextInspectionDue || due < loose.nextInspectionDue)) {
					loose.nextInspectionDue = due;
				}
			} else {
				group.lines.push({
					key: accessory.id,
					accessory,
					ids: [accessory.id],
					nextInspectionDue: due
				});
			}
		}

		return [...groups.values()].map(({ productId, lines, members }) => {
			const count = members.length;
			const line = siblingProfile.accessories.find((x) => x.productId === productId);
			// Units that have *at least as many* as this one — `unitsWith` alone
			// would call a fleet of ones agreed with a unit carrying two.
			const matching = (line?.distribution ?? [])
				.filter((d) => d.perUnit >= count)
				.reduce((sum, d) => sum + d.units, 0);

			return {
				productId,
				lines,
				standing: {
					count,
					matching,
					// The copies follow *this* unit, since it is this unit's setup being
					// handed to the others: a tagged cable begets tagged cables.
					tagged: members[0].assetTag !== null
				}
			};
		});
	});

	// Where the copies come from is a question about the warehouse rather than
	// about the data. A pool that already has twenty brackets on a shelf wants
	// those bolted onto the fixtures; a pool whose brackets arrived with the
	// fixtures wants twenty new rows. Nothing here can tell which, and getting it
	// wrong either doubles the inventory or leaves stock lying around, so the
	// dialog asks — but only when there is stock to argue about.
	let fanout = $state<{
		productId: string;
		name: string;
		count: number;
		tagged: boolean;
	} | null>(null);
	let fanoutOpen = $state(false);
	let fanoutReuse = $state(true);
	let copyingProductId = $state<string | null>(null);

	let fanoutPlan = $derived(
		fanoutOpen && fanout
			? await getAccessoryFanoutPlan({
					organizationId: asset.organizationId,
					parentProductId: asset.productId,
					productId: fanout.productId,
					perUnit: fanout.count
				})
			: null
	);
	// The server's count is the one that is spent; it knows about kits and about
	// units already booked on a job. If it comes back at zero there is no choice
	// left to make, so the offer is taken off the table rather than left as a
	// button that quietly does the other thing.
	let canReuse = $derived((fanoutPlan?.reusable ?? 0) > 0);
	let reuseChoice = $derived(canReuse && fanoutReuse);

	/**
	 * Free stock of this accessory product as far as the listing this page
	 * already has can tell: unattached, carrying nothing itself, still in the
	 * pool. An upper bound — it cannot see what is booked on a production — and
	 * used for nothing but deciding whether there is a question worth asking.
	 */
	function looseStockOf(productId: string) {
		return orgAssets.filter(
			(a) =>
				a.productId === productId &&
				a.parent === null &&
				a.accessories.length === 0 &&
				isBookableStatus(a.status)
		).length;
	}

	function startCopy(
		accessory: {
			productId: string;
			product: { name: string; manufacturer: { name: string } | null };
		},
		standing: { count: number; tagged: boolean }
	) {
		if (looseStockOf(accessory.productId) === 0) {
			// Nothing on the shelf, so there is only one way to do this.
			copyAccessoryToOtherUnits(accessory.productId, standing, false);
			return;
		}
		fanout = {
			productId: accessory.productId,
			name: productLabel(accessory.product),
			count: standing.count,
			tagged: standing.tagged
		};
		fanoutReuse = true;
		fanoutOpen = true;
	}

	function closeFanout() {
		fanoutOpen = false;
		fanout = null;
	}

	async function copyAccessoryToOtherUnits(
		productId: string,
		standing: { count: number; tagged: boolean },
		reuseExisting: boolean
	) {
		copyingProductId = productId;
		try {
			const { created, reused, unitsTouched, unitsSkipped } = await addProductAccessories({
				organizationId: asset.organizationId,
				parentProductId: asset.productId,
				productId,
				perUnit: standing.count,
				noAssetTag: standing.tagged ? undefined : true,
				reuseExisting
			}).updates(...EQUIPMENT_VIEWS);
			closeFanout();
			if (created === 0 && reused === 0) {
				toast.info('Every unit already has that — nothing to do');
				return;
			}
			// Both numbers are named because they mean different things to whoever
			// counts the shelf afterwards.
			const parts: string[] = [];
			if (reused > 0)
				parts.push(plural(reused, ['1 attached from stock', '# attached from stock']));
			if (created > 0) parts.push(plural(created, ['1 newly created', '# newly created']));
			const onUnits = plural(unitsTouched, ['1 unit', '# units']);
			toast.success(
				unitsSkipped > 0
					? `${parts.join(' · ')} on ${onUnits} · ${unitsSkipped} already had one`
					: `${parts.join(' · ')} on ${onUnits}`
			);
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			copyingProductId = null;
		}
	}

	function openNewAccessoryOfProduct(suggestion: { id: string }) {
		const p = catalogue.find((c) => c.id === suggestion.id);
		if (!p) return;
		newAssetModal?.reset({
			manufacturer: manufacturerSelection(p.manufacturer),
			product: { id: p.id, name: p.name }
		});
		newOpen = true;
	}

	// ── Asset editing ─────────────────────────────────────────────────────────
	let editingAsset = $state(false);
	let savingAsset = $state(false);

	let confirmingDelete = $state(false);
	let deleting = $state(false);

	// Asked from the accessories card, because that is where the two
	// arrangements get confused with one another.
	let differenceOpen = $state(false);

	async function handleDelete() {
		deleting = true;
		try {
			await deleteAsset(assetId).updates(...EQUIPMENT_VIEWS);
			confirmingDelete = false;
			toast.success('Asset deleted');
			await goto(resolve('assets'), { replace: true });
		} catch (err) {
			// The command refuses anything with history, and says which kind — that
			// reason is the useful part, so it goes in front of the user verbatim.
			toast.error(getErrorMessage(err));
			confirmingDelete = false;
		} finally {
			deleting = false;
		}
	}

	let assetDraft = $state({
		serialNumber: '',
		assetTag: '',
		status: 'AVAILABLE' as AssetStatus,
		locationId: '',
		purchaseDate: '',
		insurance: 'product' as UnitInsurance
	});

	$effect(() => {
		if (editingAsset) return;
		assetDraft = {
			serialNumber: asset.serialNumber ?? '',
			assetTag: asset.assetTag ?? '',
			status: asset.status as AssetStatus,
			locationId: asset.locationId,
			purchaseDate: asset.purchaseDate
				? new Date(asset.purchaseDate).toISOString().slice(0, 10)
				: '',
			insurance: unitInsuranceChoice(asset.insured)
		};
	});

	async function handleAssetSave(e: Event) {
		e.preventDefault();
		savingAsset = true;
		try {
			// Purchase date and interval only when they moved, so a unit that was
			// only moved writes no change to either into its history.
			const purchaseDate = assetDraft.purchaseDate || null;
			const storedPurchaseDate = asset.purchaseDate
				? new Date(asset.purchaseDate).toISOString().slice(0, 10)
				: null;
			await updateAsset(
				retired
					? { assetId, status: assetDraft.status }
					: {
							assetId,
							serialNumber: assetDraft.serialNumber,
							assetTag: assetDraft.assetTag,
							status: assetDraft.status,
							locationId: assetDraft.locationId,
							...(purchaseDate !== storedPurchaseDate ? { purchaseDate } : {}),
							insured: insuredFromChoice(assetDraft.insurance)
						}
			).updates(...EQUIPMENT_VIEWS);
			toast.success('Asset updated');
			editingAsset = false;
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			savingAsset = false;
		}
	}

	// ── Product editing ───────────────────────────────────────────────────────
	// The same three fields the product wizard walks through — see ProductFields.
	let productModalOpen = $state(false);
	let productDraft = $state<ProductDraft>({
		name: '',
		categoryId: '',
		imagePath: '',
		netPurchasePrice: undefined,
		cable: null,
		isLicense: false
	});
	let productManufacturer = $state<{ id: string | null; name: string } | null>(null);
	let manufacturers = $derived(await getManufacturers());

	// Only fetched for a cable: an asset page for a moving head has no use for
	// the connector catalogue, and every asset page would otherwise pay for it.
	let connectors = $derived(isCable(asset.product) ? await getConnectors() : []);
	let cableInputGender = $derived(asset.product.category.cableInputGender ?? null);

	/** The catalogue row behind a name on this product, for its picture and end. */
	function connectorInfo(name: string | null) {
		const row = connectors.find((c) => c.name.toLowerCase() === (name ?? '').trim().toLowerCase());
		const role = row ? connectorRole(row, connectors, cableInputGender) : null;
		return { imagePath: row?.imagePath ?? null, end: role ? CABLE_END_LABEL[role] : null };
	}
	let savingProduct = $state(false);

	function openProductModal() {
		productManufacturer = manufacturerSelection(asset.product.manufacturer);
		productDraft = {
			name: asset.product.name,
			categoryId: asset.product.categoryId,
			imagePath: asset.product.imagePath ?? '',
			// The owning org's price — prices are per-org now.
			netPurchasePrice: orgNetPurchasePrice,
			cable: cableDraftFrom(asset.product),
			isLicense: asset.product.isLicense
		};
		productModalOpen = true;
	}

	async function handleProductSave() {
		// A cleared field means no manufacturer, the same as picking that entry.
		const manufacturerId = productManufacturer ? manufacturerIdOf(productManufacturer) : null;
		if (manufacturerId === undefined) {
			toast.error('Pick a manufacturer from the list, or Generic / unknown manufacturer');
			return;
		}
		savingProduct = true;
		try {
			await updateProduct({
				productId: asset.product.id,
				manufacturerId,
				name: productDraft.name,
				categoryId: productDraft.categoryId,
				imagePath: productDraft.imagePath,
				cable: cableInputFrom(productDraft.cable),
				isLicense: productDraft.isLicense
			}).updates(...PRODUCT_VIEWS);
			if ((productDraft.netPurchasePrice ?? null) !== (orgNetPurchasePrice ?? null)) {
				await setOrgProductPrice({
					organizationId: asset.organizationId,
					productId: asset.product.id,
					netPurchasePrice: productDraft.netPurchasePrice ?? null
				}).updates(...EQUIPMENT_VIEWS);
			}
			toast.success('Product updated');
			productModalOpen = false;
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			savingProduct = false;
		}
	}
</script>

<svelte:head><title>{asset.product.name} | Technikpool</title></svelte:head>

<div class="space-y-6">
	<!-- The unit at a glance: what it is, what state it is in, and where. -->
	<div
		class="flex flex-col gap-6 rounded-xl bg-card p-6 shadow-xs ring-1 ring-foreground/10 sm:flex-row"
	>
		<!-- On a phone the image stacks above everything else, so the way back
		     would otherwise sit a whole picture further down. -->
		<div class="sm:hidden">
			<BackButton fallback={resolve('assets')} />
		</div>
		<div
			class="flex h-48 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/40 sm:size-48"
		>
			{#if displayImagePath}
				<img
					src={imageSrc(displayImagePath)}
					alt={asset.accessories.length > 0
						? `${asset.product.name} with accessories`
						: asset.product.name}
					class="h-full w-full object-contain p-3"
				/>
			{:else}
				<div class="flex flex-col items-center gap-2 px-4 text-center text-muted-foreground">
					<ImageOff class="size-8" />
					<p class="text-xs">No image yet — add one under Product › Edit.</p>
				</div>
			{/if}
		</div>

		<div class="flex min-w-0 flex-1 flex-col gap-4">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="min-w-0 space-y-1">
					{#if asset.product.manufacturer}
						<p class="text-sm font-medium text-muted-foreground">
							{asset.product.manufacturer.name}
						</p>
					{/if}
					<h1 class="text-3xl font-bold tracking-tight">
						{asset.product.name}{#if asset.product.caption}<span
								class="ml-2 font-normal text-muted-foreground">— {asset.product.caption}</span
							>{/if}
					</h1>
					{#if isCable(asset.product)}
						<p class="text-sm text-muted-foreground">
							{[
								isLoom(asset.product)
									? loomSummary(asset.product.ways, connectors)
									: connectorLabel(asset.product),
								asset.product.lengthCm ? formatLength(asset.product.lengthCm) : ''
							]
								.filter(Boolean)
								.join(' · ')}
							<CableColorDot
								organizationId={asset.organizationId}
								lengthCm={asset.product.lengthCm}
								withName
							/>
						</p>
					{/if}
				</div>
				<div class="flex flex-wrap gap-2">
					<BackButton class="hidden sm:inline-flex" fallback={resolve('assets')} />
					{#if canAddDevices}
						<Button
							icon="add"
							variant="outline"
							href={resolve(`assets/new?duplicateFrom=${asset.id}`)}>Add devices</Button
						>
					{/if}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<button
									{...props}
									type="button"
									class="flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
									aria-label="More actions"
								>
									<Ellipsis class="size-[18px]" />
								</button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Portal>
							<DropdownMenu.Content
								align="end"
								sideOffset={4}
								class="z-50 min-w-[190px] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
							>
								<DropdownMenu.Item
									onSelect={() => (confirmingDelete = true)}
									class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-destructive transition-colors outline-none hover:bg-destructive/10 data-[highlighted]:bg-destructive/10"
								>
									<Trash2 class="size-4" />
									Delete
								</DropdownMenu.Item>
							</DropdownMenu.Content>
						</DropdownMenu.Portal>
					</DropdownMenu.Root>
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<AssetStatusBadge status={asset.status} class="px-2.5 py-1" />
				<CategoryPill
					name={categoryLabel(asset.product.category)}
					color={asset.product.category.color}
				/>
				{#if asset.assetTag}
					<span
						class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs"
						title="Asset Tag"
					>
						<Tag class="size-3 text-muted-foreground" />{asset.assetTag}
					</span>
				{/if}
				<!-- The unit's number within its org, for its whole life (Asset.orgIndex). -->
				<span
					class="inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs text-muted-foreground"
					title="Device number in this organization"
				>
					#{asset.orgIndex}
				</span>
				{#if asset.parent}
					<a
						href={resolve(`assets/${asset.parent.id}`)}
						class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors hover:bg-muted"
					>
						<Link2 class="size-3 text-muted-foreground" />
						Accessory of {asset.parent.product.name}
					</a>
				{/if}
			</div>

			<dl class="mt-auto grid gap-4 border-t pt-4 sm:grid-cols-2 xl:grid-cols-4">
				<!-- A unit that has left the pool isn't anywhere any more; the stored
				     location is only where it stood when it went. -->
				<Fact icon={MapPin} label={retired ? 'Last known location' : 'Location'}>
					{asset.location?.name ?? '—'}
				</Fact>
				<Fact icon={Package} label="Bundle">
					{#if asset.bundle && asset.isBundleCase}
						<!-- Its tag stands for the whole kit: scanning it books the kit. -->
						<span
							>Case of <a
								href={resolve(`assets/bundles/${asset.bundle.id}`)}
								class="underline underline-offset-2">{asset.bundle.template.name}</a
							></span
						>
					{:else if asset.bundle}
						<a
							href={resolve(`assets/bundles/${asset.bundle.id}`)}
							class="underline underline-offset-2">{asset.bundle.template.name}</a
						>
					{:else}
						<span class="font-normal text-muted-foreground">Not in a bundle</span>
					{/if}
				</Fact>
				<Fact icon={ClipboardCheck} label="Next inspection">
					{#if asset.nextInspectionDue}
						<span class={inspectionTone}>
							{formatInspectionDay(asset.nextInspectionDue)}
						</span>
						{#if overdueRow}
							<span class="ml-1 text-xs font-normal text-destructive">
								{inspectionTypeLabel(overdueRow.type)} · {!overdueRow.latest
									? 'Never inspected'
									: overdueRow.latest.result === 'FAILED'
										? 'Last one failed'
										: 'Overdue'}
							</span>
						{/if}
					{:else}
						<span class="font-normal text-muted-foreground">Not scheduled</span>
					{/if}
				</Fact>
				<Fact icon={Building2} label="Organization">
					<OrgBadge
						name={orgLabel(asset.organization)}
						color={asset.organization.color}
						avatarLabel={asset.organization.avatarLabel}
					/>
				</Fact>
			</dl>
		</div>
	</div>

	<div class="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
		{#if asset.product.isLicense}
			<!-- First, because for a license this is what the page is for. -->
			<Card.Root class="lg:col-span-2">
				<Card.Header>
					<Card.Title>License</Card.Title>
					<Card.Description>
						Who has this license, and its key or login. The credentials are stored encrypted and
						only shown on request.
					</Card.Description>
				</Card.Header>
				<Card.Content>
					<LicenseCredentials {assetId} />
				</Card.Content>
			</Card.Root>
		{/if}

		<!-- Asset details (left) -->
		<Card.Root>
			<Card.Header>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div>
						<Card.Title>Asset</Card.Title>
						<Card.Description>
							{#if retired}
								This unit has left the pool. It can't be booked or edited — set the status back to
								bring it into service again.
							{:else}
								Serial number, tag, status, location and purchase date.
							{/if}
						</Card.Description>
					</div>
					<Button icon="edit" variant="outline" onclick={() => (editingAsset = true)}>Edit</Button>
				</div>
			</Card.Header>
			<Card.Content>
				<dl class="grid gap-x-6 gap-y-5 sm:grid-cols-2">
					<Fact icon={Hash} label="Serial Number">
						{#if asset.serialNumber}
							<span class="font-mono">{asset.serialNumber}</span>
						{:else}
							<span class="font-normal text-muted-foreground">—</span>
						{/if}
					</Fact>
					<Fact icon={Tag} label="Asset Tag">
						{#if asset.assetTag}
							<span class="font-mono">{asset.assetTag}</span>
						{:else}
							<span class="font-normal text-muted-foreground">—</span>
						{/if}
					</Fact>
					<Fact
						icon={Activity}
						label="Status"
						hint={assetStatusDescription(asset.status as AssetStatus)}
						class="sm:col-span-2"
					>
						<AssetStatusBadge status={asset.status} />
					</Fact>
					<Fact icon={CalendarDays} label="Purchase date">
						{#if asset.purchaseDate}
							{new Date(asset.purchaseDate).toLocaleDateString('de-DE')}
						{:else}
							<span class="font-normal text-muted-foreground">—</span>
						{/if}
					</Fact>
					<Fact icon={Repeat} label="Inspection intervals">
						{#each typeRows.filter((r) => r.schedule) as row (row.type.id)}
							<span class="block">
								{inspectionTypeLabel(row.type)}: {plural(row.schedule!.intervalMonths, [
									'every month',
									'every # months'
								])}
							</span>
						{:else}
							<span class="font-normal text-muted-foreground">No interval set</span>
						{/each}
					</Fact>
				</dl>
			</Card.Content>
		</Card.Root>

		<!-- Product details (right) -->
		<Card.Root>
			<Card.Header>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div>
						<Card.Title>Product</Card.Title>
						<Card.Description>Shared product details for this asset type.</Card.Description>
					</div>
					<div class="flex gap-2">
						<!-- The product's own page: every unit of it, and its connectors. -->
						<Button variant="outline" href={resolve(`products/${asset.product.id}`)}>View</Button>
						<Button icon="edit" variant="outline" onclick={openProductModal}>Edit</Button>
					</div>
				</div>
			</Card.Header>
			<Card.Content class="space-y-6">
				{#if asset.product.details}
					<p class="text-sm whitespace-pre-line">{asset.product.details}</p>
				{/if}
				<!-- Read-only here; they are added on the product's own page. -->
				<ProductDocuments productId={asset.product.id} editable={false} />
				<dl class="grid gap-x-6 gap-y-5 sm:grid-cols-2">
					<Fact icon={Factory} label="Manufacturer">{asset.product.manufacturer?.name ?? '—'}</Fact>
					<Fact icon={Shapes} label="Category">
						<CategoryPill
							name={categoryLabel(asset.product.category)}
							color={asset.product.category.color}
						/>
					</Fact>
					{#if orgPrices}
						<Fact icon={Euro} label="Net purchase price" class="sm:col-span-2">
							{#if orgNetPurchasePrice != null}
								{orgNetPurchasePrice.toLocaleString('de-DE', {
									style: 'currency',
									currency: 'EUR'
								})}
							{:else}
								<span class="font-normal text-muted-foreground">Not set</span>
							{/if}
							<p class="mt-1 text-xs font-normal text-muted-foreground">
								{orgLabel(asset.organization)}'s price for this product — what its rental rate is
								calculated from. Other organizations price it themselves.
							</p>
						</Fact>
					{/if}
				</dl>

				{#if isLoom(asset.product)}
					<!-- A loom is not one cable drawn end to end but several, so it is a
					     list: how many of each way, and what is on its ends. -->
					<div class="space-y-3 rounded-lg border bg-muted/20 p-4">
						<p class="text-xs text-muted-foreground">
							{['Ways', asset.product.lengthCm ? formatLength(asset.product.lengthCm) : '']
								.filter(Boolean)
								.join(' · ')}
						</p>
						<ul class="space-y-2">
							{#each asset.product.ways as way (way.id)}
								<li class="flex flex-wrap items-center gap-2 text-sm">
									<span class="w-8 shrink-0 font-mono">{way.count}×</span>
									<ProductThumb
										path={connectorInfo(way.connectorA).imagePath}
										alt=""
										size={28}
										class="bg-background"
									/>
									<span class="font-medium">{way.connectorA ?? '—'}</span>
									<span class="text-muted-foreground">→</span>
									<ProductThumb
										path={connectorInfo(way.connectorB).imagePath}
										alt=""
										size={28}
										class="bg-background"
									/>
									<span class="font-medium">{way.connectorB ?? '—'}</span>
									{#if way.cableType}
										<span class="text-xs text-muted-foreground">{way.cableType}</span>
									{/if}
								</li>
							{/each}
						</ul>
					</div>
				{:else if asset.product.cableType}
					<!-- The cable drawn end to end: what plugs in where, and how far apart. -->
					<div class="rounded-lg border bg-muted/20 p-4">
						<div class="flex items-center gap-3">
							{#each [{ name: asset.product.connectorA, ...connectorInfo(asset.product.connectorA) }, { name: asset.product.connectorB, ...connectorInfo(asset.product.connectorB) }] as end, i (i)}
								{#if i === 1}
									<div class="flex min-w-0 flex-1 flex-col items-center gap-1.5">
										<span class="text-xs font-medium">
											{asset.product.lengthCm ? formatLength(asset.product.lengthCm) : ''}
										</span>
										<div class="h-1.5 w-full rounded-full bg-foreground/70"></div>
										<span class="truncate text-xs text-muted-foreground">
											{asset.product.cableType}
										</span>
									</div>
								{/if}
								<div class="flex w-24 shrink-0 flex-col items-center gap-1 text-center">
									<ProductThumb path={end.imagePath} alt="" size={48} class="bg-background" />
									<span class="text-sm leading-tight font-medium">{end.name ?? '—'}</span>
									{#if end.end}
										<span class="font-mono text-xs text-muted-foreground">{end.end}</span>
									{/if}
								</div>
							{/each}
						</div>
					</div>
				{/if}

				{#if !isCable(asset.product) && !asset.product.isLicense}
					<!-- What the device's panel has. Edited on the product's own page,
					     where it belongs to every unit at once. -->
					<div class="space-y-2">
						<p class="text-xs text-muted-foreground">Connectors</p>
						{#if asset.product.ports.length === 0}
							<p class="text-sm text-muted-foreground">
								No connectors recorded yet — add them on the product page.
							</p>
						{:else}
							<ul class="grid gap-2 sm:grid-cols-2">
								{#each asset.product.ports as port (port.id)}
									<li class="flex items-center gap-3 rounded-lg border p-2">
										<ProductThumb
											path={port.connector.imagePath}
											alt={port.connector.name}
											size={36}
										/>
										<div class="min-w-0">
											<p class="truncate text-sm font-medium">
												<span class="font-mono tabular-nums">{port.count}×</span>
												{port.connector.name}
												{#if port.requirement === 'required'}
													<span
														class="ml-1 text-xs text-muted-foreground"
														title="Required for the connection check">●</span
													>
												{:else if port.requirement}
													<span
														class="ml-1 text-xs text-muted-foreground"
														title="One of the lines marked {port.requirement}"
														>{port.requirement}</span
													>
												{/if}
											</p>
											{#if port.label}
												<p class="truncate text-xs text-muted-foreground">{port.label}</p>
											{/if}
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}
			</Card.Content>
		</Card.Root>

		{#if !asset.product.isLicense || inspections.length > 0}
			<Card.Root class="lg:col-span-2">
				<Card.Header>
					<div class="flex flex-wrap items-start justify-between gap-4">
						<div>
							<Card.Title>Inspections</Card.Title>
							<Card.Description>
								Each type is due an interval after its latest inspection — at once if it failed or
								there has never been one. Which types a product's devices need is set on
								<a
									href={resolve(`products/${asset.product.id}`)}
									class="underline underline-offset-2">its page</a
								>.
							</Card.Description>
						</div>
						{#if canInspect && !retired}
							<Button icon="add" variant="outline" onclick={() => recordInspectionOf()}
								>Record inspection</Button
							>
						{/if}
					</div>
				</Card.Header>
				<Card.Content class="space-y-4">
					<MainsHint
						productId={asset.product.id}
						required={requiredTypes.has(DEFAULT_INSPECTION_TYPE_ID)}
					/>
					{#if typeRows.length === 0}
						<p class="text-sm text-muted-foreground">
							Not tracked: this device needs no inspection and has no interval.
						</p>
					{:else}
						<div class="overflow-x-auto rounded-md border">
							<table class="w-full text-sm">
								<thead>
									<tr class="border-b bg-muted/30">
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Type</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Interval</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Next due</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Latest</th>
										<th class="px-4 py-2"></th>
									</tr>
								</thead>
								<tbody>
									{#each typeRows as row (row.type.id)}
										<tr class="border-b last:border-0">
											<td class="px-4 py-2 font-medium">{inspectionTypeLabel(row.type)}</td>
											<td class="px-4 py-2">
												{#if row.schedule}
													{plural(row.schedule.intervalMonths, ['Every month', 'Every # months'])}
													{#if row.schedule.overrideMonths}
														<span class="text-xs text-muted-foreground">· own</span>
													{/if}
												{:else}
													<span class="text-muted-foreground">
														{row.required ? 'Needed, but no interval' : '—'}
													</span>
												{/if}
											</td>
											<td class="px-4 py-2 whitespace-nowrap {toneOf(row.state)}">
												{row.schedule ? formatInspectionDay(row.schedule.nextDue) : '—'}
												{#if row.state === 'overdue'}
													<span class="text-xs">
														· {!row.latest
															? 'Never inspected'
															: row.latest.result === 'FAILED'
																? 'Last one failed'
																: 'Overdue'}
													</span>
												{/if}
											</td>
											<td class="px-4 py-2 whitespace-nowrap">
												{#if row.latest}
													{formatInspectionDay(row.latest.performedAt)}
													{#if row.latest.result === 'FAILED'}
														<span class="text-xs font-medium text-destructive">Failed</span>
													{/if}
												{:else}
													<span class="text-muted-foreground">Never</span>
												{/if}
											</td>
											<td class="px-4 py-2 text-right whitespace-nowrap">
												{#if canInspect && !retired}
													<Button
														size="sm"
														variant="ghost"
														onclick={() =>
															editInterval(row.type.id, row.schedule?.overrideMonths ?? null)}
														>Interval</Button
													>
													<Button
														size="sm"
														variant="outline"
														onclick={() => recordInspectionOf(row.type.id)}
														>Record inspection</Button
													>
												{/if}
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
					{#if inspections.length === 0}
						<p class="text-sm text-muted-foreground">No inspections recorded yet.</p>
					{:else}
						<div class="overflow-x-auto rounded-md border">
							<table class="w-full text-sm">
								<thead>
									<tr class="border-b bg-muted/30">
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Date</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Type</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Result</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Inspector</th>
										<th class="px-4 py-2 text-left font-medium text-muted-foreground">Notes</th>
										<th class="w-12 px-4 py-2"></th>
									</tr>
								</thead>
								<tbody>
									{#each inspections as inspection (inspection.id)}
										<tr class="border-b last:border-0">
											<td class="px-4 py-2 whitespace-nowrap">
												{formatInspectionDay(inspection.performedAt)}
											</td>
											<td class="px-4 py-2">{inspectionTypeLabel(inspection.type)}</td>
											<td
												class="px-4 py-2 font-medium {inspection.result === 'FAILED'
													? 'text-destructive'
													: 'text-emerald-600 dark:text-emerald-500'}"
											>
												{inspectionResultLabel(inspection.result)}
											</td>
											<td class="px-4 py-2">
												{inspection.inspectorName ?? '—'}
												{#if inspection.qualification || inspection.external}
													<span class="block text-xs text-muted-foreground"
														>{[inspection.qualification, inspection.external ? 'External' : null]
															.filter(Boolean)
															.join(' · ')}</span
													>
												{/if}
											</td>
											<td class="px-4 py-2 text-muted-foreground">{inspection.notes ?? ''}</td>
											<td class="px-4 py-2 text-right">
												{#if canInspect}
													<button
														type="button"
														class="text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
														title="Delete inspection"
														disabled={deletingInspectionId === inspection.id}
														onclick={() => handleDeleteInspection(inspection)}
													>
														<Trash2 class="size-4" />
													</button>
												{/if}
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</Card.Content>
			</Card.Root>
		{/if}

		<!-- Accessories: what travels with this unit, or what it travels with -->
		<!-- The card clips to its rounded corners, cutting off any picker that
		     opens past its edge. Nothing in this one is full-bleed. -->
		<Card.Root class="overflow-visible lg:self-start">
			<Card.Header>
				<Card.Title>Accessories</Card.Title>
				<Card.Description>
					{#if asset.parent}
						What this unit is attached to. It is booked, moved and returned with it.
					{:else}
						Cases, power supplies and brackets that belong to this unit. They follow it into
						bundles, onto productions and through every scan.
						{#if siblingProfile.unitCount > 1}
							This is one of {siblingProfile.unitCount} units of this product — what you attach is its
							own, and each one can be copied to the rest.
						{/if}
					{/if}
					<button
						type="button"
						class="text-primary underline underline-offset-4"
						onclick={() => (differenceOpen = true)}>How is this different from a bundle?</button
					>
				</Card.Description>
			</Card.Header>
			<Card.Content class="space-y-4">
				{#if !asset.parent && asset.accessories.length > 0 && !retired}
					<Button variant="outline" size="sm" href={`${resolve('case-check')}?asset=${asset.id}`}
						>Check that everything is there</Button
					>
				{/if}
				{#if asset.parent}
					<div class="flex items-center justify-between gap-4 rounded-md border p-3">
						<div class="text-sm">
							<p class="text-xs text-muted-foreground">Accessory of</p>
							<a
								href={resolve(`assets/${asset.parent.id}`)}
								class="font-medium underline underline-offset-2"
							>
								{productLabel(asset.parent.product)}{asset.parent.assetTag
									? ` (${asset.parent.assetTag})`
									: ''}
							</a>
						</div>
						{#if !retired}
							<Button
								variant="outline"
								size="sm"
								disabled={attaching}
								onclick={() => handleDetach(asset.id)}>Detach</Button
							>
						{/if}
					</div>
				{:else}
					{#if asset.accessories.length === 0}
						<p class="text-sm text-muted-foreground">Nothing is attached to this unit yet.</p>
					{:else}
						<ul class="divide-y rounded-md border">
							{#each accessoryGroups as { productId, lines, standing } (productId)}
								{#each lines as { key, accessory, ids, nextInspectionDue }, i (key)}
									{@const meta = [accessory.product.manufacturer?.name, accessory.assetTag]
										.filter(Boolean)
										.join(' · ')}
									<li class="p-3">
										<div class="flex items-center gap-3">
											<ProductThumb
												path={accessory.product.imagePath}
												alt={accessory.product.name}
												size={28}
											/>
											<div class="min-w-0 flex-1">
												<a
													href={resolve(`assets/${accessory.id}`)}
													class="text-sm font-medium underline underline-offset-2"
												>
													{ids.length > 1 ? `${ids.length}× ` : ''}{accessory.product.name}
												</a>
												<p class="text-xs text-muted-foreground">
													{meta}
													{#if nextInspectionDue}
														{#if meta}·{/if}
														Next due: {nextInspectionDue.toLocaleDateString('de-DE')}
													{/if}
												</p>
											</div>
											<AssetStatusBadge status={accessory.status} />
											{#if !retired}
												<Button
													variant="outline"
													size="sm"
													disabled={attaching}
													onclick={() => handleDetach(ids[ids.length - 1])}>Detach</Button
												>
											{/if}
										</div>
										{#if i === lines.length - 1 && siblingProfile.unitCount > 1}
											<div class="mt-2 flex flex-wrap items-center justify-between gap-2 pl-10">
												{#if standing.matching >= siblingProfile.unitCount}
													<p class="text-xs text-muted-foreground">
														All {siblingProfile.unitCount} units of this product have this.
													</p>
												{:else}
													<p class="text-xs text-muted-foreground">
														{standing.matching} of {siblingProfile.unitCount} units of this product have
														this.
													</p>
													{#if !retired}
														<Button
															variant="outline"
															size="sm"
															disabled={copyingProductId !== null}
															onclick={() => startCopy(accessory, standing)}
														>
															{copyingProductId === accessory.productId
																? 'Copying…'
																: 'Copy to the others'}
														</Button>
													{/if}
												{/if}
											</div>
										{/if}
									</li>
								{/each}
							{/each}
						</ul>
					{/if}
					{#if !retired}
						<div class="flex items-end gap-2">
							<div class="flex-1 space-y-2">
								<Label>Add an accessory</Label>
								<CreatableSelect
									items={attachCandidates}
									bind:value={attachSelection}
									oncreate={openNewAccessory}
									suggestions={{
										label: 'Register a new unit of…',
										items: productSuggestions,
										onselect: openNewAccessoryOfProduct
									}}
									placeholder="Search this organisation's devices, or type a new one…"
									disabled={attaching}
								/>
							</div>
							<Button disabled={attaching || !attachSelection?.id} onclick={handleAttach}>
								{attaching ? 'Attaching…' : 'Attach'}
							</Button>
							<Button
								type="button"
								variant="outline"
								disabled={attaching}
								onclick={() => openNewAccessory('')}>New</Button
							>
						</div>
					{/if}
				{/if}
			</Card.Content>
		</Card.Root>

		<!-- Audit log (right) -->
		<Card.Root class="lg:self-start">
			<Card.Header>
				<Card.Title>Audit Log</Card.Title>
				<Card.Description
					>History of transactions and status changes for this asset.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				{#if history.length === 0}
					<p class="text-muted-foreground">No history available for this asset.</p>
				{:else}
					<!-- Scrolls past a screenful: a unit in use for years has hundreds of
					     entries, and the page would otherwise be mostly history. -->
					<div class="max-h-[36rem] overflow-y-auto pr-2">
						<div class="relative ml-3 space-y-8 border-l border-muted-foreground/20 py-4">
							{#each history as item (item.id)}
								{@const tx = item.data as TransactionData | null}
								<div class="relative pl-6">
									<div
										class="absolute top-1 -left-[5px] h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-background"
									></div>
									<div class="flex flex-col gap-1">
										<div class="text-sm font-medium">
											{#if tx?.type === 'CREATED'}
												Asset created
											{:else if tx?.type === 'UPDATED'}
												Asset updated
											{:else if tx?.type === 'LOCATION_ASSIGNED'}
												Checked in to <span class="text-foreground">{tx.locationName}</span>
											{:else if tx?.type === 'CHECKED_OUT'}
												Checked out for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												{#if tx.addedByLender}
													<span class="text-muted-foreground">(added by the lender)</span>
												{/if}
											{:else if tx?.type === 'CHECKOUT_UNDONE'}
												Checkout undone for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
											{:else if tx?.type === 'RETURNED'}
												Returned from
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.fromProductionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.fromProductionName}</a
												>
												<span class="font-normal text-muted-foreground">
													to <span class="font-medium text-foreground">{tx.toLocationName}</span>
												</span>
											{:else if tx?.type === 'REQUESTED'}
												Requested for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												<span class="font-normal text-muted-foreground">
													by <span class="font-medium text-foreground">{tx.requestingOrgName}</span>
												</span>
											{:else if tx?.type === 'ADDED_TO_PRODUCTION'}
												Added to
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												{#if tx.addedByLender}
													<span class="text-muted-foreground">(added by the lender)</span>
												{/if}
											{:else if tx?.type === 'APPROVED'}
												Approved for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												{#if tx.freeOfCharge}
													<span class="text-muted-foreground">(free of charge)</span>
												{/if}
											{:else if tx?.type === 'DECLINED'}
												Declined for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
											{:else if tx?.type === 'APPROVAL_WITHDRAWN'}
												Approval withdrawn for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												<span class="text-muted-foreground">— {tx.reason}</span>
											{:else if tx?.type === 'BOOKING_CANCELLED'}
												Released —
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												was cancelled
											{:else if tx?.type === 'BOOKING_REPLACED'}
												Released —
												<a
													href={resolve(`assets/${tx.replacedByAssetId}`)}
													class="text-foreground underline underline-offset-2"
													>{tx.replacedByLabel}</a
												>
												went out instead for
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
											{:else if tx?.type === 'SWAPPED'}
												Swapped with
												<a
													href={resolve(`assets/${tx.partnerAssetId}`)}
													class="text-foreground underline underline-offset-2">{tx.partnerLabel}</a
												>
												<span class="font-normal text-muted-foreground">
													{#if tx.to}
														— now in
														<a
															href={tx.to.kind === 'kit'
																? resolve(`assets/bundles/${tx.to.id}`)
																: resolve(`assets/${tx.to.id}`)}
															class="font-medium text-foreground underline underline-offset-2"
															>{tx.to.name}</a
														>
													{:else}
														— now loose
													{/if}
													{#if tx.productionId && tx.productionName}
														· handed out for
														<a
															href={item.productionRestricted
																? undefined
																: resolve(`productions/${tx.productionId}`)}
															class="font-medium text-foreground {item.productionRestricted
																? ''
																: 'underline underline-offset-2'}">{tx.productionName}</a
														>
													{:else if tx.via === 'case_check'}
														· found in a case check
													{/if}
												</span>
											{:else if tx?.type === 'KIT_REPLACED'}
												{#if tx.role === 'took_over'}
													Booking taken over from
													<a
														href={resolve(`assets/bundles/${tx.otherKit.id}`)}
														class="text-foreground underline underline-offset-2"
														>{tx.otherKit.name}</a
													>
												{:else}
													Released —
													<a
														href={resolve(`assets/bundles/${tx.otherKit.id}`)}
														class="text-foreground underline underline-offset-2"
														>{tx.otherKit.name}</a
													>
													went out instead
												{/if}
												<span class="font-normal text-muted-foreground">
													· for
													<a
														href={item.productionRestricted
															? undefined
															: resolve(`productions/${tx.productionId}`)}
														class="font-medium text-foreground {item.productionRestricted
															? ''
															: 'underline underline-offset-2'}">{tx.productionName}</a
													>
												</span>
											{:else if tx?.type === 'ACCESSORY_ATTACHED'}
												Attached as an accessory of
												<a
													href={resolve(`assets/${tx.parentAssetId}`)}
													class="text-foreground underline underline-offset-2">{tx.parentLabel}</a
												>
											{:else if tx?.type === 'CREDENTIALS_SET'}
												{tx.kind === 'key' ? 'License key stored' : 'Login stored'}
											{:else if tx?.type === 'CREDENTIALS_REMOVED'}
												Credentials removed
											{:else if tx?.type === 'CREDENTIALS_REVEALED'}
												Credentials viewed
												{#if tx.via === 'production' && tx.productionId && tx.productionName}
													<span class="font-normal text-muted-foreground">
														for
														<a
															href={item.productionRestricted
																? undefined
																: resolve(`productions/${tx.productionId}`)}
															class="font-medium text-foreground {item.productionRestricted
																? ''
																: 'underline underline-offset-2'}">{tx.productionName}</a
														>
													</span>
												{/if}
											{:else if tx?.type === 'STOCKTAKE_COUNTED'}
												{#if tx.result === 'found'}
													Found in stocktake
												{:else if tx.result === 'out'}
													Out on a production during stocktake
												{:else}
													Missing in stocktake
												{/if}
												<a
													href={resolve(`stocktakes/${tx.stocktakeId}`)}
													class="text-foreground underline underline-offset-2">{tx.stocktakeName}</a
												>
												{#if tx.locationName}
													<span class="font-normal text-muted-foreground">
														at <span class="font-medium text-foreground">{tx.locationName}</span>
													</span>
												{/if}
											{:else if tx?.type === 'CASE_CHECKED'}
												{#if tx.result === 'found'}
													Found in case check
												{:else if tx.result === 'away'}
													Out on a production during case check
												{:else}
													Missing in case check
												{/if}
												<a
													href={tx.caseKind === 'bundle'
														? resolve(`assets/bundles/${tx.caseId}`)
														: resolve(`assets/${tx.caseId}`)}
													class="text-foreground underline underline-offset-2">{tx.caseName}</a
												>
												<span class="font-normal text-muted-foreground">
													({tx.found} of {tx.expected} there)
												</span>
											{:else if tx?.type === 'PRODUCTION_CHECKED'}
												{tx.result === 'found' ? 'Found in check of' : 'Missing in check of'}
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
												<span class="font-normal text-muted-foreground">
													({tx.found} of {tx.expected} there)
												</span>
											{:else if tx?.type === 'HANDOVER_RECEIVED'}
												Receipt confirmed by
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
											{:else if tx?.type === 'RETURN_REPORTED'}
												Reported returned by
												<a
													href={item.productionRestricted
														? undefined
														: resolve(`productions/${tx.productionId}`)}
													class="text-foreground {item.productionRestricted
														? ''
														: 'underline underline-offset-2'}">{tx.productionName}</a
												>
											{:else if tx?.type === 'INSPECTED'}
												{tx.result === 'FAILED' ? 'Inspection failed' : 'Inspection passed'}
												<span class="font-normal">· {typeName(tx.inspectionTypeId)}</span>
												<span class="font-normal text-muted-foreground">
													on {formatInspectionDay(tx.performedAt)}{tx.inspectorName
														? ` · ${tx.inspectorName}`
														: ''}
												</span>
												{#if tx.markedBroken}
													<span class="font-normal text-destructive"
														>— set to {assetStatusLabel(tx.status ?? 'BROKEN')}</span
													>
												{/if}
											{:else if tx?.type === 'INSPECTION_DELETED'}
												{typeName(tx.inspectionTypeId)}: inspection of {formatInspectionDay(
													tx.performedAt
												)} deleted
											{:else if tx?.type === 'ACCESSORY_DETACHED'}
												Detached from
												<a
													href={resolve(`assets/${tx.parentAssetId}`)}
													class="text-foreground underline underline-offset-2">{tx.parentLabel}</a
												>
											{:else if tx?.type === 'BUNDLE_JOINED'}
												Put in bundle
												<a
													href={resolve(`assets/bundles/${tx.bundleId}`)}
													class="text-foreground underline underline-offset-2">{tx.bundleName}</a
												>
												{#if tx.withParent}
													<span class="font-normal text-muted-foreground"
														>· with the unit it is attached to</span
													>
												{/if}
											{:else if tx?.type === 'BUNDLE_LEFT'}
												Taken out of bundle
												{#if tx.bundleDeleted}
													<span class="text-foreground">{tx.bundleName}</span>
													<span class="font-normal text-muted-foreground">· bundle deleted</span>
												{:else}
													<a
														href={resolve(`assets/bundles/${tx.bundleId}`)}
														class="text-foreground underline underline-offset-2">{tx.bundleName}</a
													>
												{/if}
												{#if tx.withParent}
													<span class="font-normal text-muted-foreground"
														>· with the unit it was attached to</span
													>
												{/if}
											{:else}
												{item.action}
											{/if}
										</div>
										<div class="text-xs text-muted-foreground">
											By {userLabel(item.user)} on {new Date(item.createdAt).toLocaleString()}
										</div>
										{#if tx?.type === 'UPDATED' && tx.changes.length > 0}
											<div class="mt-2 space-y-1 rounded-md bg-muted/50 p-2">
												{#each tx.changes as change (`${change.field}:${change.inspectionTypeId ?? ''}`)}
													<div class="text-sm text-muted-foreground">
														<span class="font-medium text-foreground"
															>{change.field === 'inspectionIntervalMonths'
																? `Inspection interval · ${typeName(change.inspectionTypeId)}`
																: change.field}:</span
														>
														{change.from ?? '—'} →
														<span class="font-medium text-foreground">{change.to ?? '—'}</span>
													</div>
												{/each}
											</div>
										{/if}
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</Card.Content>
		</Card.Root>
	</div>
</div>

<Modal bind:open={editingAsset} title="Edit Asset" dismissible={!savingAsset}>
	{#snippet description()}
		{#if retired}
			This unit is sold or decommissioned — only its status can be changed.
		{:else}
			Serial number, tag, status, location and purchase date.
		{/if}
	{/snippet}
	{#snippet children()}
		<form id="edit-asset-form" class="space-y-4" onsubmit={handleAssetSave}>
			<div class="space-y-2">
				<Label for="serial">Serial Number</Label>
				<div class="flex gap-2">
					<Input id="serial" bind:value={assetDraft.serialNumber} disabled={retired} />
					<CameraScanButton
						disabled={retired}
						onscan={(code) => (assetDraft.serialNumber = code)}
					/>
				</div>
				<SerialNumberWarning
					serialNumber={assetDraft.serialNumber}
					excludeAssetId={asset.id}
					paused={savingAsset}
				/>
			</div>
			<div class="space-y-2">
				<Label for="tag">Asset Tag</Label>
				<div class="flex gap-2">
					<Input id="tag" bind:value={assetDraft.assetTag} disabled={retired} />
					<CameraScanButton disabled={retired} onscan={(code) => (assetDraft.assetTag = code)} />
				</div>
			</div>
			<div class="space-y-2">
				<Label for="status">Status</Label>
				<select
					id="status"
					bind:value={assetDraft.status}
					class="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
				>
					{#each ASSET_STATUSES as s (s)}
						<option value={s}>{assetStatusLabel(s)}</option>
					{/each}
				</select>
				<p class="text-xs text-muted-foreground">
					{assetStatusDescription(assetDraft.status)}
				</p>
			</div>
			{#if !retired}
				<div class="space-y-2">
					<Label for="location">Location</Label>
					<LocationSelect
						id="location"
						{locations}
						ownerOrgId={asset.organizationId}
						current={asset.location}
						bind:value={assetDraft.locationId}
					/>
				</div>
				<div class="space-y-2">
					<Label for="purchaseDate">Purchase date</Label>
					<Input id="purchaseDate" type="date" bind:value={assetDraft.purchaseDate} />
				</div>
				<div class="space-y-2">
					<Label for="insurance">Insurance</Label>
					<select
						id="insurance"
						bind:value={assetDraft.insurance}
						class="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
					>
						<option value="product">As its product (Equipment value page)</option>
						<option value="insured">Insured</option>
						<option value="excluded">Not insured</option>
					</select>
				</div>
			{/if}
		</form>
	{/snippet}
	{#snippet footer()}
		<Button icon="save" type="submit" form="edit-asset-form" disabled={savingAsset}>
			{savingAsset ? 'Saving…' : 'Save'}
		</Button>
		<Button
			icon="close"
			type="button"
			variant="outline"
			onclick={() => (editingAsset = false)}
			disabled={savingAsset}
		>
			Cancel
		</Button>
	{/snippet}
</Modal>

<Modal bind:open={confirmingDelete} title="Delete this asset?" dismissible={!deleting}>
	{#snippet description()}
		{productLabel(asset.product)}{asset.assetTag ? ` · ${asset.assetTag}` : ''}{asset.serialNumber
			? ` · ${asset.serialNumber}`
			: ''}
	{/snippet}
	{#snippet children()}
		<div class="space-y-2 text-sm text-muted-foreground">
			<p>This cannot be undone. Only the unit is removed — the product it belongs to stays.</p>
			<p>
				Only possible while it has never been booked, scanned, inspected or billed. A unit that has
				been in use is decommissioned instead, so its history survives.
			</p>
		</div>
	{/snippet}

	{#snippet footer()}
		<Button
			type="button"
			class="bg-destructive text-white hover:bg-destructive/90"
			onclick={handleDelete}
			disabled={deleting}
		>
			{deleting ? 'Deleting…' : 'Delete asset'}
		</Button>
		<Button
			icon="close"
			type="button"
			variant="outline"
			onclick={() => (confirmingDelete = false)}
			disabled={deleting}
		>
			Cancel
		</Button>
	{/snippet}
</Modal>

<Modal
	bind:open={fanoutOpen}
	title="Copy to the other units"
	size="md"
	dismissible={copyingProductId === null}
	onclose={closeFanout}
>
	{#snippet children()}
		{#if fanout && fanoutPlan}
			<div class="space-y-5">
				<p class="text-sm text-muted-foreground">
					{fanoutPlan.unitsTouched} of {fanoutPlan.unitCount} units are still without {fanout.name}
					— {fanoutPlan.missing} in all.
				</p>
				<div class="space-y-3">
					<label
						class="flex gap-3 rounded-md border p-3 text-sm {canReuse
							? 'cursor-pointer'
							: 'opacity-60'}"
					>
						<input
							type="radio"
							name="fanout-source"
							class="mt-1"
							checked={reuseChoice}
							disabled={!canReuse}
							onchange={() => (fanoutReuse = true)}
						/>
						<span>
							<span class="block font-medium">Take them out of stock</span>
							<span class="mt-1 block text-xs text-muted-foreground">
								{#if !canReuse}
									Nothing free to take right now — what the pool holds is already attached, booked,
									or in another kit.
								{:else if fanoutPlan.reusable >= fanoutPlan.missing}
									All {fanoutPlan.missing} come off the shelf. Nothing new is registered.
								{:else}
									{fanoutPlan.reusable} come off the shelf; the remaining {fanoutPlan.missing -
										fanoutPlan.reusable} are registered as new units.
								{/if}
							</span>
						</span>
					</label>
					<label class="flex cursor-pointer gap-3 rounded-md border p-3 text-sm">
						<input
							type="radio"
							name="fanout-source"
							class="mt-1"
							checked={!reuseChoice}
							onchange={() => (fanoutReuse = false)}
						/>
						<span>
							<span class="block font-medium">Register new units</span>
							<span class="mt-1 block text-xs text-muted-foreground">
								{fanoutPlan.missing} new units are created and attached. Whatever is on the shelf stays
								there.
							</span>
						</span>
					</label>
				</div>
				<p class="text-xs text-muted-foreground">
					A unit taken out of stock moves to the shelf and the kit of whatever it is attached to.
				</p>
			</div>
		{/if}
	{/snippet}

	{#snippet footer()}
		<Button
			type="button"
			disabled={copyingProductId !== null || fanoutPlan === null}
			onclick={() =>
				fanout &&
				copyAccessoryToOtherUnits(
					fanout.productId,
					{ count: fanout.count, tagged: fanout.tagged },
					reuseChoice
				)}
		>
			{copyingProductId !== null ? 'Copying…' : 'Copy to the others'}
		</Button>
		<Button
			icon="close"
			type="button"
			variant="outline"
			onclick={closeFanout}
			disabled={copyingProductId !== null}
		>
			Cancel
		</Button>
	{/snippet}
</Modal>

<NewAssetModal
	bind:this={newAssetModal}
	bind:open={newOpen}
	organizationId={asset.organizationId}
	parentAssetId={assetId}
	heading="New accessory"
	defaultNoTag
	onCreated={(created) => {
		attachSelection = null;
		toast.success(
			created.length === 1
				? 'Accessory created and attached'
				: `${created.length} accessories created and attached`
		);
	}}
>
	{#snippet description()}
		<!-- Two whole sentences, not one with a tail glued on: the tail was never
		     extracted, and the German read "Standort and bundle". -->
		{#if asset.bundle}
			Registered and attached to {productLabel(asset.product)}{asset.assetTag
				? ` (${asset.assetTag})`
				: ''} in one step. It inherits that unit's location and bundle.
		{:else}
			Registered and attached to {productLabel(asset.product)}{asset.assetTag
				? ` (${asset.assetTag})`
				: ''} in one step. It inherits that unit's location.
		{/if}
	{/snippet}
</NewAssetModal>

<Modal bind:open={productModalOpen} title="Edit Product" size="xl" dismissible={!savingProduct}>
	{#snippet description()}
		Changes apply to all assets of this product type.
	{/snippet}
	{#snippet children()}
		<div class="space-y-2">
			<p class="text-sm font-medium">Manufacturer</p>
			<CreatableSelect
				items={withNoManufacturer(manufacturers)}
				bind:value={productManufacturer}
				allowCreate={false}
				disabled={savingProduct}
				placeholder="Search manufacturers…"
			/>
		</div>
		<ProductFields
			{categories}
			bind:value={productDraft}
			idPrefix="modal"
			productId={asset.productId}
		/>
	{/snippet}

	{#snippet footer()}
		<Button icon="save" type="button" onclick={handleProductSave} disabled={savingProduct}>
			{savingProduct ? 'Saving…' : 'Save'}
		</Button>
		<Button
			icon="close"
			type="button"
			variant="outline"
			onclick={() => (productModalOpen = false)}
			disabled={savingProduct}
		>
			Cancel
		</Button>
	{/snippet}
</Modal>

<BundleVsAccessoryInfo bind:open={differenceOpen} />

<InspectionIntervalDialog
	bind:open={intervalDialogOpen}
	assetIds={[asset.id]}
	typeId={intervalTarget.typeId}
	currentMonths={intervalTarget.months}
/>

<InspectionDialog
	bind:open={inspectionDialogOpen}
	typeId={inspectionTypeId}
	assetIds={[asset.id]}
	subject={`${productLabel(asset.product)}${asset.assetTag ? ` · ${asset.assetTag}` : ''}`}
/>
