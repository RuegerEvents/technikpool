import type { prisma } from '#lib/server/auth.js';
import { bundleLabel } from '#lib/product-label.js';
import type { BundleJoinedData, BundleLeftData } from '#lib/types/asset-transaction.js';

// Which kit a unit is in decides what goes out when the kit is booked, so a
// change to it belongs in the unit's history like a change of shelf. Every
// path that puts a unit into a kit or takes it out writes through here — the
// state it leaves behind is otherwise impossible to reconstruct (a clamp that
// lost its kit while its fixture kept it, found only when a booking missed it).
//
// Paths with their own entry leave it alone: a swap writes SWAPPED, a kit
// stand-in KIT_REPLACED, and retiring a unit records `bundle` among its
// UPDATED changes.

type HistoryTx = {
	asset: { findMany: typeof prisma.asset.findMany };
	assetBundle: { findUniqueOrThrow: typeof prisma.assetBundle.findUniqueOrThrow };
	assetTransaction: { createMany: typeof prisma.assetTransaction.createMany };
};

export type KitMoves = {
	/** The units that moved by themselves. */
	assetIds: string[];
	/** Accessories that moved because their parent did. */
	accessoryIds?: string[];
};

/** The kit as a history entry names it. Read before the write when the kit is about to go. */
export async function kitName(tx: HistoryTx, bundleId: string) {
	const kit = await tx.assetBundle.findUniqueOrThrow({
		where: { id: bundleId },
		select: { tag: true, template: { select: { name: true, caption: true } } }
	});
	return bundleLabel(kit);
}

/** The accessories hanging off these units — the ones `syncAccessories` carries along. */
export async function accessoryIdsFor(tx: HistoryTx, parentIds: string[]) {
	if (parentIds.length === 0) return [];
	const rows = await tx.asset.findMany({
		where: { parentAssetId: { in: parentIds } },
		select: { id: true }
	});
	return rows.map((row) => row.id);
}

export async function logKitMoves(
	tx: HistoryTx,
	userId: string | null,
	direction: 'joined' | 'left',
	kit: { id: string; name?: string; deleted?: boolean },
	moves: KitMoves
) {
	const accessoryIds = moves.accessoryIds ?? [];
	if (moves.assetIds.length === 0 && accessoryIds.length === 0) return;
	const bundleName = kit.name ?? (await kitName(tx, kit.id));
	const entry = (withParent: boolean): BundleJoinedData | BundleLeftData =>
		direction === 'joined'
			? {
					type: 'BUNDLE_JOINED',
					bundleId: kit.id,
					bundleName,
					...(withParent ? { withParent: true as const } : {})
				}
			: {
					type: 'BUNDLE_LEFT',
					bundleId: kit.id,
					bundleName,
					...(withParent ? { withParent: true as const } : {}),
					...(kit.deleted ? { bundleDeleted: true as const } : {})
				};
	const own = entry(false);
	const along = entry(true);
	await tx.assetTransaction.createMany({
		data: [
			...moves.assetIds.map((assetId) => ({ assetId, userId, action: own.type, data: own })),
			...accessoryIds.map((assetId) => ({ assetId, userId, action: along.type, data: along }))
		]
	});
}
