import { prisma } from '#lib/server/auth.js';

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
 */
export async function manufacturerControl(
	user: { id: string; systemAdmin: boolean; managed: string[] },
	manufacturer: { id: string; createdById: string | null }
): Promise<ManufacturerControl> {
	if (user.systemAdmin) return { allowed: true };
	if (manufacturer.createdById !== user.id) return { allowed: false, reason: 'not_creator' };

	const [units, unownedProducts] = await Promise.all([
		prisma.asset.findMany({
			where: { product: { manufacturerId: manufacturer.id } },
			select: { organizationId: true },
			distinct: ['organizationId']
		}),
		prisma.product.findMany({
			where: { manufacturerId: manufacturer.id, assets: { none: {} } },
			select: { name: true, createdById: true },
			orderBy: { name: 'asc' }
		})
	]);

	return decideManufacturerControl(
		user,
		manufacturer,
		{ unitOrgIds: units.map((u) => u.organizationId), unownedProducts },
		async (ids) =>
			(
				await prisma.organization.findMany({
					where: { id: { in: ids } },
					select: { name: true },
					orderBy: { name: 'asc' }
				})
			).map((o) => o.name)
	);
}
