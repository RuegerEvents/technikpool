import { prisma } from '#lib/server/auth.js';
import { naturalCompare } from '#lib/sort.js';

export type ManufacturerControl =
	| { allowed: true }
	| { allowed: false; reason: 'not_creator' }
	| { allowed: false; reason: 'foreign_units'; orgNames: string }
	| { allowed: false; reason: 'foreign_products'; productNames: string };

/** What `manufacturerControl` looks at, gathered so the rule itself needs no database. */
export type ManufacturerUse = {
	/** Every org holding a unit of any of the manufacturer's products. */
	unitOrgIds: string[];
	/** The manufacturer's products no org holds a unit of, with who added each. */
	unownedProducts: { name: string; createdById: string | null }[];
};

/**
 * The rule behind `manufacturerControl`, kept apart so it can be tested
 * without a database. `orgNames` resolves the ids of foreign orgs for the
 * message and is only called when there are some.
 */
export async function decideManufacturerControl(
	user: { id: string; systemAdmin: boolean; managed: string[] },
	manufacturer: { createdById: string | null },
	use: ManufacturerUse,
	orgNames: (ids: string[]) => Promise<string[]>
): Promise<ManufacturerControl> {
	if (user.systemAdmin) return { allowed: true };
	if (!manufacturer.createdById || manufacturer.createdById !== user.id) {
		return { allowed: false, reason: 'not_creator' };
	}

	const foreign = [...new Set(use.unitOrgIds)].filter((id) => !user.managed.includes(id));
	if (foreign.length > 0) {
		return {
			allowed: false,
			reason: 'foreign_units',
			orgNames: (await orgNames(foreign)).join(', ')
		};
	}

	const others = use.unownedProducts.filter((p) => p.createdById !== user.id);
	if (others.length > 0) {
		return {
			allowed: false,
			reason: 'foreign_products',
			productNames: others.map((p) => p.name).join(', ')
		};
	}
	return { allowed: true };
}

/**
 * Whether a user may rename a manufacturer.
 *
 * Manufacturers are shared by every org, and a new name shows up on everyone's
 * gear and documents, which is why this used to be system admins only. That
 * also meant nobody could fix a typo in a manufacturer they had just added.
 *
 * So whoever added it may rename it for as long as it is still theirs alone:
 * every org holding units of its products is one they admin, and every product
 * filed under it that nobody holds units of is one they added — the same
 * ownership `productControl` asks of a product. Rows older than
 * `Manufacturer.createdById` have no creator and stay with system admins.
 *
 * Merging is not covered: it deletes a manufacturer and moves its products,
 * and stays system-admin territory.
 *
 * Answers for many manufacturers at once in a fixed number of queries, however
 * many of them the user created: `getManufacturers` asks for every row.
 */
export async function manufacturerControls(
	user: { id: string; systemAdmin: boolean; managed: string[] },
	manufacturers: { id: string; createdById: string | null }[]
): Promise<Map<string, ManufacturerControl>> {
	const result = new Map<string, ManufacturerControl>();
	const own = manufacturers.filter((m) => m.createdById === user.id);
	for (const m of manufacturers) {
		if (user.systemAdmin) result.set(m.id, { allowed: true });
		else if (m.createdById !== user.id) result.set(m.id, { allowed: false, reason: 'not_creator' });
	}
	if (user.systemAdmin || own.length === 0) return result;

	const ids = own.map((m) => m.id);
	const [units, unowned] = await Promise.all([
		prisma.asset.findMany({
			where: { product: { manufacturerId: { in: ids } } },
			select: { organizationId: true, product: { select: { manufacturerId: true } } },
			distinct: ['organizationId', 'productId']
		}),
		prisma.product.findMany({
			where: { manufacturerId: { in: ids }, assets: { none: {} } },
			select: { manufacturerId: true, name: true, createdById: true },
			orderBy: { name: 'asc' }
		})
	]);

	const foreign = [
		...new Set(units.map((u) => u.organizationId).filter((id) => !user.managed.includes(id)))
	];
	const orgName = new Map(
		foreign.length === 0
			? []
			: (
					await prisma.organization.findMany({
						where: { id: { in: foreign } },
						select: { id: true, name: true }
					})
				).map((o) => [o.id, o.name] as const)
	);
	const orgNames = async (orgIds: string[]) =>
		orgIds.map((id) => orgName.get(id) ?? id).sort(naturalCompare);

	for (const m of own) {
		const use: ManufacturerUse = {
			unitOrgIds: units
				.filter((u) => u.product.manufacturerId === m.id)
				.map((u) => u.organizationId),
			unownedProducts: unowned.filter((p) => p.manufacturerId === m.id)
		};
		result.set(m.id, await decideManufacturerControl(user, m, use, orgNames));
	}
	return result;
}

/** `manufacturerControls` for a single manufacturer. */
export async function manufacturerControl(
	user: { id: string; systemAdmin: boolean; managed: string[] },
	manufacturer: { id: string; createdById: string | null }
): Promise<ManufacturerControl> {
	return (await manufacturerControls(user, [manufacturer])).get(manufacturer.id)!;
}
