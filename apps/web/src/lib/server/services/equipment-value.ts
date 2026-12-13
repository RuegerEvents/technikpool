import { prisma } from '#lib/server/auth.js';
import { appError } from '#lib/errors.js';
import { ACTIVE_ASSET_WHERE } from '#lib/asset-status.js';
import { unitInsured } from '#lib/insurance.js';
import { naturalCompare } from '#lib/sort.js';
import { makerAndName } from '#lib/product-label.js';
import { readsOrgRecords, requireOrgInventory } from '#lib/server/services/access.js';
import { logCatalogChange } from '#lib/server/services/catalog-log.js';

// What an org's pool is worth and what of it is insured. Shared by the
// equipment value page (orgs.remote.ts), its downloads and /api/v1, so an
// assistant filling in prices reads and writes the same numbers a person does.
//
// Every unit still in the pool counts, at the org's own net purchase price for
// its product (OrgProductPrice). Broken units and units in maintenance count,
// since they are still owned, but are reported apart. A bundle's own price is
// left out — its members are units and counted already.

const CATEGORY_SELECT = {
	id: true,
	name: true,
	nameDe: true,
	color: true,
	sortOrder: true
} as const;

export type ValueCategory = {
	id: string;
	name: string;
	nameDe: string | null;
	color: string;
	sortOrder: number;
};

export type EquipmentValueRow = {
	id: string;
	name: string;
	imagePath: string | null;
	manufacturerName: string | null;
	category: ValueCategory;
	units: number;
	damaged: number;
	price: number | null;
	value: number | null;
	/** The org does not insure this product; units may still opt in. */
	excluded: boolean;
	insuredUnits: number;
	insuredValue: number | null;
};

async function requireValueRead(userId: string, organizationId: string) {
	if (!(await readsOrgRecords(userId, organizationId))) appError(403, 'unauthorized');
}

async function exclusionsOf(organizationId: string, productIds?: string[]) {
	const rows = await prisma.orgInsuranceExclusion.findMany({
		where: { organizationId, ...(productIds ? { productId: { in: productIds } } : {}) },
		select: { productId: true }
	});
	return new Set(rows.map((r) => r.productId));
}

export async function equipmentValue(
	userId: string,
	organizationId: string
): Promise<EquipmentValueRow[]> {
	await requireValueRead(userId, organizationId);

	const groups = await prisma.asset.groupBy({
		by: ['productId', 'status', 'insured'],
		where: { organizationId, ...ACTIVE_ASSET_WHERE },
		_count: { _all: true }
	});
	const productIds = [...new Set(groups.map((g) => g.productId))];
	const [products, prices, excluded] = await Promise.all([
		prisma.product.findMany({
			where: { id: { in: productIds } },
			select: {
				id: true,
				name: true,
				imagePath: true,
				manufacturer: { select: { name: true } },
				category: { select: CATEGORY_SELECT }
			}
		}),
		prisma.orgProductPrice.findMany({
			where: { organizationId, productId: { in: productIds } },
			select: { productId: true, netPurchasePrice: true }
		}),
		exclusionsOf(organizationId, productIds)
	]);
	const priceOf = new Map(prices.map((p) => [p.productId, Number(p.netPurchasePrice)]));

	return products.map((p) => {
		const mine = groups.filter((g) => g.productId === p.id);
		const count = (keep: (g: (typeof mine)[number]) => boolean) =>
			mine.filter(keep).reduce((sum, g) => sum + g._count._all, 0);
		const productExcluded = excluded.has(p.id);
		const units = count(() => true);
		const insuredUnits = count((g) => unitInsured(g.insured, productExcluded));
		const price = priceOf.get(p.id) ?? null;
		return {
			id: p.id,
			name: p.name,
			imagePath: p.imagePath,
			manufacturerName: p.manufacturer?.name ?? null,
			category: p.category,
			units,
			damaged: count((g) => g.status === 'BROKEN' || g.status === 'MAINTENANCE'),
			price,
			value: price === null ? null : price * units,
			excluded: productExcluded,
			insuredUnits,
			insuredValue: price === null ? null : price * insuredUnits
		};
	});
}

/**
 * One product's row, for an answer to a change. A product the org holds no
 * units of still has a price and a setting, so it gets a row with none.
 */
export async function productValueRow(
	userId: string,
	organizationId: string,
	productId: string
): Promise<EquipmentValueRow> {
	const row = (await equipmentValue(userId, organizationId)).find((r) => r.id === productId);
	if (row) return row;
	const [product, price, excluded] = await Promise.all([
		prisma.product.findUniqueOrThrow({
			where: { id: productId },
			select: {
				id: true,
				name: true,
				imagePath: true,
				manufacturer: { select: { name: true } },
				category: { select: CATEGORY_SELECT }
			}
		}),
		prisma.orgProductPrice.findUnique({
			where: { organizationId_productId: { organizationId, productId } },
			select: { netPurchasePrice: true }
		}),
		exclusionsOf(organizationId, [productId])
	]);
	return {
		id: product.id,
		name: product.name,
		imagePath: product.imagePath,
		manufacturerName: product.manufacturer?.name ?? null,
		category: product.category,
		units: 0,
		damaged: 0,
		price: price ? Number(price.netPurchasePrice) : null,
		value: price ? 0 : null,
		excluded: excluded.has(productId),
		insuredUnits: 0,
		insuredValue: price ? 0 : null
	};
}

export type InsuredUnit = {
	assetId: string;
	orgIndex: number;
	assetTag: string | null;
	serialNumber: string | null;
	purchaseDate: Date | null;
	status: string;
	productId: string;
	productName: string;
	manufacturerName: string | null;
	category: ValueCategory;
	locationName: string | null;
	/** The org's net purchase price for the product, the unit's new value. */
	price: number | null;
};

/**
 * The insurance list: one row per insured unit still in the pool, in category
 * order, then by name and number. Units without a price are listed with none,
 * so the list says what is missing instead of quietly leaving it out.
 */
export async function insuranceList(
	userId: string,
	organizationId: string
): Promise<InsuredUnit[]> {
	await requireValueRead(userId, organizationId);

	const [assets, prices, excluded] = await Promise.all([
		prisma.asset.findMany({
			where: { organizationId, ...ACTIVE_ASSET_WHERE },
			select: {
				id: true,
				orgIndex: true,
				assetTag: true,
				serialNumber: true,
				purchaseDate: true,
				status: true,
				insured: true,
				location: { select: { name: true } },
				product: {
					select: {
						id: true,
						name: true,
						manufacturer: { select: { name: true } },
						category: { select: CATEGORY_SELECT }
					}
				}
			}
		}),
		prisma.orgProductPrice.findMany({
			where: { organizationId },
			select: { productId: true, netPurchasePrice: true }
		}),
		exclusionsOf(organizationId)
	]);
	const priceOf = new Map(prices.map((p) => [p.productId, Number(p.netPurchasePrice)]));

	return assets
		.filter((a) => unitInsured(a.insured, excluded.has(a.product.id)))
		.map((a) => ({
			assetId: a.id,
			orgIndex: a.orgIndex,
			assetTag: a.assetTag,
			serialNumber: a.serialNumber,
			purchaseDate: a.purchaseDate,
			status: a.status,
			productId: a.product.id,
			productName: a.product.name,
			manufacturerName: a.product.manufacturer?.name ?? null,
			category: a.product.category,
			locationName: a.location?.name ?? null,
			price: priceOf.get(a.product.id) ?? null
		}))
		.sort(
			(a, b) =>
				a.category.sortOrder - b.category.sortOrder ||
				naturalCompare(
					a.category.nameDe || a.category.name,
					b.category.nameDe || b.category.name
				) ||
				naturalCompare(
					makerAndName(a.manufacturerName, a.productName),
					makerAndName(b.manufacturerName, b.productName)
				) ||
				a.orgIndex - b.orgIndex
		);
}

/** Sets or (with null) clears the org's net purchase price for a product. ADMIN+. */
export async function setOrgProductPrice(
	userId: string,
	input: { organizationId: string; productId: string; netPurchasePrice: number | null }
) {
	const { organizationId, productId, netPurchasePrice } = input;
	await requireOrgInventory(organizationId, 'rates_forbidden');
	await requireProduct(productId);

	const previous = await prisma.orgProductPrice.findUnique({
		where: { organizationId_productId: { organizationId, productId } },
		select: { netPurchasePrice: true }
	});
	if (netPurchasePrice === null) {
		await prisma.orgProductPrice.deleteMany({ where: { organizationId, productId } });
	} else {
		await prisma.orgProductPrice.upsert({
			where: { organizationId_productId: { organizationId, productId } },
			create: { organizationId, productId, netPurchasePrice },
			update: { netPurchasePrice }
		});
	}

	const from = previous ? Number(previous.netPurchasePrice) : null;
	if (from !== netPurchasePrice) {
		await logCatalogChange({
			userId,
			action: 'PRODUCT_PRICE_SET',
			productId,
			organizationId,
			data: { changes: [{ field: 'netPurchasePrice', from, to: netPurchasePrice }] }
		});
	}
}

/** Whether the org insures a product (its units may still say otherwise). ADMIN+. */
export async function setOrgProductInsured(
	userId: string,
	input: { organizationId: string; productId: string; insured: boolean }
) {
	const { organizationId, productId, insured } = input;
	await requireOrgInventory(organizationId, 'rates_forbidden');
	await requireProduct(productId);

	const wasExcluded = (await exclusionsOf(organizationId, [productId])).has(productId);
	if (wasExcluded !== insured) return;
	if (insured) {
		await prisma.orgInsuranceExclusion.deleteMany({ where: { organizationId, productId } });
	} else {
		await prisma.orgInsuranceExclusion.create({ data: { organizationId, productId } });
	}
	await logCatalogChange({
		userId,
		action: 'PRODUCT_INSURANCE_SET',
		productId,
		organizationId,
		data: { changes: [{ field: 'insured', from: !insured, to: insured }] }
	});
}

async function requireProduct(productId: string) {
	const product = await prisma.product.findUnique({
		where: { id: productId },
		select: { id: true }
	});
	if (!product) appError(404, 'record_not_found');
}
