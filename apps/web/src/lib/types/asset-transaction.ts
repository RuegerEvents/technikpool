export type FieldChange = {
	field: string;
	from: string | null;
	to: string | null;
	fromRef?: { type: 'location' | 'production'; id: string } | null;
	toRef?: { type: 'location' | 'production'; id: string } | null;
	/** On `inspectionIntervalMonths`: which type's interval. Absent on entries
	 * from before inspection types, which were all electrical. */
	inspectionTypeId?: string;
};

export type CreatedData = { type: 'CREATED' };

export type UpdatedData = {
	type: 'UPDATED';
	changes: FieldChange[];
};

export type LocationAssignedData = {
	type: 'LOCATION_ASSIGNED';
	locationId: string;
	locationName: string;
};

export type CheckedOutData = {
	type: 'CHECKED_OUT';
	productionId: string;
	productionName: string;
	/** Put on another org's production by its lender while packing, not booked by the borrower. */
	addedByLender?: true;
};

/**
 * A unit ticked as handed out was unticked again before it left: back to
 * booked, as if the checkout had not happened.
 */
export type CheckoutUndoneData = {
	type: 'CHECKOUT_UNDONE';
	productionId: string;
	productionName: string;
};

export type ReturnedData = {
	type: 'RETURNED';
	fromProductionId: string;
	fromProductionName: string;
	toLocationId: string;
	toLocationName: string;
};

export type RequestedData = {
	type: 'REQUESTED';
	productionId: string;
	productionName: string;
	requestingOrgId: string;
	requestingOrgName: string;
};

export type AddedToProductionData = {
	type: 'ADDED_TO_PRODUCTION';
	productionId: string;
	productionName: string;
	/** Planned onto another org's production by its lender, from the crew — approved at once. */
	addedByLender?: true;
};

export type ApprovedData = {
	type: 'APPROVED';
	productionId: string;
	productionName: string;
	/** Lent free of charge. */
	freeOfCharge?: boolean;
};

export type DeclinedData = {
	type: 'DECLINED';
	productionId: string;
	productionName: string;
};

/** Its lender took back the approval it had given this production, before it went out. */
export type ApprovalWithdrawnData = {
	type: 'APPROVAL_WITHDRAWN';
	productionId: string;
	productionName: string;
	reason: string;
};

/** The production this unit was requested for or booked to was cancelled, which freed it. */
export type BookingCancelledData = {
	type: 'BOOKING_CANCELLED';
	productionId: string;
	productionName: string;
};

/**
 * Another unit of the same product went out in this one's place, so the
 * booking moved to it and this one is free again — see `findStandIns`.
 */
export type BookingReplacedData = {
	type: 'BOOKING_REPLACED';
	productionId: string;
	productionName: string;
	replacedByAssetId: string;
	replacedByLabel: string;
};

/** A place a unit can sit in: a kit, or a unit it is an accessory of. Null is loose. */
export type SwapPlace = {
	kind: 'kit' | 'unit';
	id: string;
	/** The kit's name and tag, or the unit's product and tag — as it read at the time. */
	name: string;
};

/**
 * This unit and another of the same product changed places — one was handed
 * out or found in the other's case (see services/unit-swap.ts). Written on both
 * units. `from`/`to` are this unit's own places; null is loose.
 */
export type SwappedData = {
	type: 'SWAPPED';
	partnerAssetId: string;
	/** The partner's tag, else its number: same product, so this is what tells them apart. */
	partnerLabel: string;
	from: SwapPlace | null;
	to: SwapPlace | null;
	via: 'handout' | 'case_check';
	/** Handing out: the production whose booking moved to the unit that went out. */
	productionId?: string;
	productionName?: string;
};

/** A kit, as a kit swap names it: its name and number, as it read at the time. */
export type KitRef = { id: string; name: string };

/**
 * A whole kit went out in the place of the booked one of its type, and the
 * booking moved to it — see services/kit-swap.ts. Written on the units of both
 * kits: `took_over` on the one that went (`otherKit` is the kit it replaced),
 * `released` on the one that stays home (`otherKit` went instead).
 */
export type KitReplacedData = {
	type: 'KIT_REPLACED';
	role: 'took_over' | 'released';
	productionId: string;
	productionName: string;
	kit: KitRef;
	otherKit: KitRef;
};

export type AccessoryAttachedData = {
	type: 'ACCESSORY_ATTACHED';
	parentAssetId: string;
	parentLabel: string;
};

export type AccessoryDetachedData = {
	type: 'ACCESSORY_DETACHED';
	parentAssetId: string;
	parentLabel: string;
};

/**
 * This unit went into a kit, or left one — see services/bundle-history.ts.
 * `withParent`: it is an accessory and moved because the unit it hangs off
 * did. `bundleName` is the kit's name and number as it read at the time.
 */
export type BundleJoinedData = {
	type: 'BUNDLE_JOINED';
	bundleId: string;
	bundleName: string;
	withParent?: true;
};

export type BundleLeftData = {
	type: 'BUNDLE_LEFT';
	bundleId: string;
	bundleName: string;
	withParent?: true;
	/** The kit itself was deleted, so there is no page left to link to. */
	bundleDeleted?: true;
};

/** A licence's credentials were stored or replaced. The values never go in here. */
export type CredentialsSetData = {
	type: 'CREDENTIALS_SET';
	kind: 'key' | 'login';
};

export type CredentialsRemovedData = { type: 'CREDENTIALS_REMOVED' };

/**
 * Someone looked at a licence's credentials, and on what grounds — the entry
 * that makes "who has seen the key" answerable after the fact.
 */
export type CredentialsRevealedData = {
	type: 'CREDENTIALS_REVEALED';
	via: 'location' | 'production' | 'admin';
	productionId?: string;
	productionName?: string;
};

/** Counted in a stocktake: written once per unit when the stocktake closes. */
export type StocktakeCountedData = {
	type: 'STOCKTAKE_COUNTED';
	stocktakeId: string;
	stocktakeName: string;
	result: 'found' | 'missing' | 'out';
	locationId: string | null;
	locationName: string | null;
};

/** Checked as part of a case — a kit, or a unit with its accessories. One entry per unit. */
export type CaseCheckedData = {
	type: 'CASE_CHECKED';
	caseKind: 'bundle' | 'asset';
	caseId: string;
	caseName: string;
	result: 'found' | 'missing' | 'away';
	/** Of the whole case, so one entry tells how the check went. */
	found: number;
	expected: number;
};

/** Checked against a production's list (Prüfen), written once per unit when the check closes. */
export type ProductionCheckedData = {
	type: 'PRODUCTION_CHECKED';
	productionId: string;
	productionName: string;
	checkId: string;
	result: 'found' | 'missing';
	/** Of the whole list, so one entry tells how the check went. */
	found: number;
	expected: number;
};

/** The borrowing production confirmed it has this lent unit. */
export type HandoverReceivedData = {
	type: 'HANDOVER_RECEIVED';
	productionId: string;
	productionName: string;
};

/** The borrowing production reported this lent unit as sent back. */
export type ReturnReportedData = {
	type: 'RETURN_REPORTED';
	productionId: string;
	productionName: string;
};

/**
 * An inspection was recorded. A failed one sets the unit to its type's fail
 * status (`status`; broken before types existed), unless it already was —
 * `markedBroken` says whether this entry is what did it.
 */
export type InspectedData = {
	type: 'INSPECTED';
	inspectionId: string;
	/** Absent on entries from before inspection types: electrical. */
	inspectionTypeId?: string;
	/** The status a failed inspection set, when `markedBroken`. Absent: BROKEN. */
	status?: string;
	/** The day it took place, YYYY-MM-DD. The entry's own date is when it was entered. */
	performedAt: string;
	result: 'PASSED' | 'FAILED';
	inspectorName: string | null;
	markedBroken: boolean;
};

/** An inspection recorded by mistake was removed. The status it may have set stays. */
export type InspectionDeletedData = {
	type: 'INSPECTION_DELETED';
	inspectionTypeId?: string;
	performedAt: string;
	result: 'PASSED' | 'FAILED';
};

export type TransactionData =
	| CreatedData
	| UpdatedData
	| LocationAssignedData
	| CheckedOutData
	| CheckoutUndoneData
	| ReturnedData
	| RequestedData
	| AddedToProductionData
	| ApprovedData
	| DeclinedData
	| ApprovalWithdrawnData
	| BookingCancelledData
	| BookingReplacedData
	| SwappedData
	| KitReplacedData
	| AccessoryAttachedData
	| AccessoryDetachedData
	| BundleJoinedData
	| BundleLeftData
	| CredentialsSetData
	| CredentialsRemovedData
	| CredentialsRevealedData
	| StocktakeCountedData
	| CaseCheckedData
	| ProductionCheckedData
	| HandoverReceivedData
	| ReturnReportedData
	| InspectedData
	| InspectionDeletedData;
