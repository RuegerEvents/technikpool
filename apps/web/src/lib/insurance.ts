// Whether a unit goes on its owner's insurance list.
//
// The decision is the org's, and is made per product (OrgInsuranceExclusion:
// cables, consumables), with a unit free to say otherwise (Asset.insured: the
// worn spare of an insured product, or the one expensive cable). Null on the
// unit means "as its product".

export function unitInsured(unitInsured: boolean | null, productExcluded: boolean): boolean {
	return unitInsured ?? !productExcluded;
}

/** What the unit's own setting means against its product's, for the edit form. */
export type UnitInsurance = 'product' | 'insured' | 'excluded';

export function unitInsuranceChoice(insured: boolean | null): UnitInsurance {
	return insured === null ? 'product' : insured ? 'insured' : 'excluded';
}

export function insuredFromChoice(choice: UnitInsurance): boolean | null {
	return choice === 'product' ? null : choice === 'insured';
}
