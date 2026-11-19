import type { RequestHandler } from './$types';
import { prisma } from '#lib/server/auth.js';
import { apiError, apiJson, handleApi, requireApiUser, type Schemas } from '#lib/server/api.js';
import {
	API_ASSET_INCLUDE,
	ASSET_TAG_ERROR_STATUS,
	AssetTagError,
	registerTaggedUnit
} from '#lib/server/services/asset-tags.js';
import { isSystemAdmin, productionVisibility, userOrgIds } from '#lib/server/services/access.js';
import { toAsset } from '#lib/server/services/api-mappers.js';
import { ApiResponse } from '#lib/server/api.js';
import type { Prisma } from '#lib/prisma/client.js';
import { ACTIVE_ASSET_WHERE } from '#lib/asset-status.js';
import {
	CHECKED_OUT_TO_INCLUDE,
	checkedOutTo,
	outWhere
} from '#lib/server/services/checked-out-to.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

// Where each unit is besides its shelf: a list filtered by location would
// otherwise show a unit out on a production as if it stood there.
const ASSET_INCLUDE = { ...API_ASSET_INCLUDE, ...CHECKED_OUT_TO_INCLUDE };

export const GET: RequestHandler = ({ locals, url }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		const admin = await isSystemAdmin(user.id);
		const orgIds = await userOrgIds(user.id);

		const rawLimit = url.searchParams.get('limit');
		const limit = rawLimit === null ? DEFAULT_LIMIT : Number(rawLimit);
		if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
			throw new ApiResponse(
				apiError(400, 'invalid_limit', `limit must be an integer between 1 and ${MAX_LIMIT}.`)
			);
		}

		const locationId = url.searchParams.get('locationId');
		const productionId = url.searchParams.get('productionId');
		const categoryId = url.searchParams.get('categoryId');
		const productId = url.searchParams.get('productId');
		const q = url.searchParams.get('q')?.trim();
		const cursor = url.searchParams.get('cursor');
		const out = booleanParam(url, 'out');

		// Filtering by production is a read *of* that production — the same read
		// the web gates with `requireProductionRead` before it will list a
		// production's kit. Without this the org scope below still holds, so only
		// the caller's own units come back, but a DEVICE_VIEWER could take the
		// production id out of an asset's `currentProduction` (masked by name,
		// not by id) and get the kit list for a production they may not open.
		//
		// Refused rather than quietly emptied, the way `scopedOrgIds` refuses a
		// filter for an org the caller doesn't belong to: a filter narrows a
		// result, it never silently answers a different question.
		if (productionId) {
			const production = await prisma.production.findUnique({
				where: { id: productionId },
				select: { id: true, organizationId: true }
			});
			if (!production) {
				throw new ApiResponse(
					apiError(404, 'production_not_found', `Production "${productionId}" not found`)
				);
			}
			const canSee = await productionVisibility(user.id);
			if (!canSee(production)) {
				throw new ApiResponse(apiError(403, 'forbidden', 'No access to this production'));
			}
		}

		const where: Prisma.AssetWhereInput = {
			...(admin ? {} : { organizationId: { in: orgIds } }),
			// Sold and decommissioned units are out of the pool — see openapi.yaml.
			...ACTIVE_ASSET_WHERE,
			...(locationId ? { locationId } : {}),
			...outWhere(out),
			// "Booked to this production" means an item row that hasn't come back yet.
			...(productionId
				? {
						productionItems: {
							some: { productionId, status: { in: ['PENDING', 'APPROVED', 'CHECKED_OUT'] } }
						}
					}
				: {}),
			...(categoryId ? { product: { categoryId } } : {}),
			...(productId ? { productId } : {}),
			...(q
				? {
						OR: [
							{ assetTag: { contains: q, mode: 'insensitive' } },
							{ serialNumber: { contains: q, mode: 'insensitive' } },
							{ product: { name: { contains: q, mode: 'insensitive' } } },
							{ product: { caption: { contains: q, mode: 'insensitive' } } },
							{ product: { manufacturer: { name: { contains: q, mode: 'insensitive' } } } }
						]
					}
				: {})
		};

		// Fetch one extra row to learn whether another page exists without a
		// second count query.
		const rows = await prisma.asset.findMany({
			where,
			include: ASSET_INCLUDE,
			orderBy: { id: 'asc' },
			take: limit + 1,
			...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
		});

		const items = rows.slice(0, limit).map(checkedOutTo(await productionVisibility(user.id)));
		const body: Schemas['AssetPage'] = {
			items: items.map((asset) => ({
				...toAsset(asset),
				checkedOutTo: asset.checkedOutTo?.name ?? null
			})),
			nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null
		};
		return apiJson('AssetPage', body);
	});

/** `true`, `false`, or null when the parameter is absent; anything else is a 400. */
function booleanParam(url: URL, name: string): boolean | null {
	const value = url.searchParams.get(name);
	if (value === null) return null;
	if (value === 'true' || value === 'false') return value === 'true';
	throw new ApiResponse(apiError(400, `invalid_${name}`, `${name} must be true or false.`));
}

export const POST: RequestHandler = ({ locals, request }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		const body = (await request.json().catch(() => null)) as Partial<
			Schemas['AssetCreateRequest']
		> | null;
		const field = (key: keyof Schemas['AssetCreateRequest']) =>
			typeof body?.[key] === 'string' ? body[key].trim() : '';
		const input = {
			productId: field('productId'),
			organizationId: field('organizationId'),
			locationId: field('locationId'),
			assetTag: field('assetTag')
		};
		if (Object.values(input).some((v) => !v)) {
			throw new ApiResponse(
				apiError(
					400,
					'invalid_request',
					'productId, organizationId, locationId and assetTag are required.'
				)
			);
		}
		const bundleId = field('bundleId') || null;
		try {
			const asset = await registerTaggedUnit(user.id, { ...input, bundleId });
			return Response.json(toAsset(asset) satisfies Schemas['Asset'], { status: 201 });
		} catch (err) {
			if (err instanceof AssetTagError) {
				return apiError(ASSET_TAG_ERROR_STATUS[err.code], err.code, err.message);
			}
			throw err;
		}
	});
