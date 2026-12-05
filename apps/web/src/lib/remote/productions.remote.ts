import { naturalCompare } from '#lib/sort.js';
import { query, command } from '$app/server';
import { prisma } from '#lib/server/auth.js';
import { kitAssetsWhere } from '#lib/bundle-nesting.js';
import type { Prisma } from '#lib/prisma/client.js';
import { sendMail } from '#lib/server/mail.js';
import { appBaseUrl } from '#lib/server/app-url.js';
import { bookingReviewedEmail } from '#lib/server/emails/booking-reviewed.js';
import { addedAsCrewEmail } from '#lib/server/emails/added-as-crew.js';
import { productionCancelledEmail } from '#lib/server/emails/production-cancelled.js';
import { approvalWithdrawnEmail } from '#lib/server/emails/approval-withdrawn.js';
import * as v from 'valibot';
import { ORG_SUMMARY_SELECT } from '#lib/server/services/org-summary.js';
import {
	isSystemAdmin,
	LENDING_ITEM_STATUS,
	productionReadWhere,
	productionVisibility,
	readableOrgIds,
	readsOrgRecords,
	requireAuth,
	requireOrgInventory,
	requireOrgWrite,
	requireProductionRead,
	requireEquipmentWrite,
	lenderCrewOrgIds,
	managedOrgIds,
	userOrgIds,
	visibleProductionIds
} from '#lib/server/services/access.js';
import { ROLE_FOR, rolesAtLeast } from '#lib/roles.js';
import { ACTIVE_ASSET_WHERE, isBookableStatus, isRetiredStatus } from '#lib/asset-status.js';
import { accessoryIdsOf } from '#lib/server/services/accessories.js';
import { productionConnectionCheck } from '#lib/server/services/connection-check.js';
import {
	getOrgIdsNeedingApprovalNotification,
	notifyPendingApproval
} from '#lib/server/services/approval-notifications.js';
import { appError } from '#lib/errors.js';
import { requireOpenProduction } from '#lib/server/services/production-state.js';
import { shareExpiry, shareUrl } from '#lib/server/services/production-share.js';
import { orgLabel } from '#lib/utils.js';
import { getKnownAddresses } from './addresses.remote';
import { getLoanRentalTerms } from './rental-terms.remote';
import { acceptLenderTerms } from '#lib/server/services/rental-terms.js';
import type {
	AddedToProductionData,
	ApprovalWithdrawnData,
	BookingCancelledData,
	RequestedData
} from '#lib/types/asset-transaction.js';

// Tells the requesting org's OWNER/ADMIN members that the owner org has
// answered every request it had for this production, and what it answered.
// The caller decides that the queue was cleared — see `reviewProductionItems`,
// which is the only place that can tell without a race.
async function notifyRequesterQueueCleared(
	productionId: string,
	requestingOrgId: string,
	ownerOrgId: string
) {
	try {
		const [production, ownerOrg, recipients, answered] = await Promise.all([
			prisma.production.findUniqueOrThrow({ where: { id: productionId }, select: { name: true } }),
			prisma.organization.findUniqueOrThrow({ where: { id: ownerOrgId }, select: { name: true } }),
			prisma.orgMembership.findMany({
				where: { organizationId: requestingOrgId, role: { in: ['OWNER', 'ADMIN'] } },
				include: { user: { select: { email: true, name: true } } }
			}),
			// Everything this lender has answered for the production, not only the
			// last batch: the borrower wants to know where they stand. Accessories
			// are left out — they follow their unit and would only repeat it.
			prisma.productionItem.findMany({
				where: {
					productionId,
					status: { in: ['APPROVED', 'DECLINED'] },
					sourceParentAssetId: null,
					asset: { organizationId: ownerOrgId }
				},
				select: { status: true, asset: { select: { product: { select: { name: true } } } } }
			})
		]);

		const summarize = (status: 'APPROVED' | 'DECLINED') => {
			const counts = new Map<string, number>();
			for (const item of answered) {
				if (item.status !== status) continue;
				const name = item.asset.product.name;
				counts.set(name, (counts.get(name) ?? 0) + 1);
			}
			return [...counts]
				.map(([productName, count]) => ({ productName, count }))
				.sort((a, b) => naturalCompare(a.productName, b.productName));
		};
		const approved = summarize('APPROVED');
		const declined = summarize('DECLINED');

		await Promise.all(
			recipients.map((membership) => {
				const { subject, html, text } = bookingReviewedEmail({
					name: membership.user.name,
					ownerOrgName: ownerOrg.name,
					productionName: production.name,
					approved,
					declined,
					url: `${appBaseUrl}/productions/${productionId}`
				});
				return sendMail({ to: membership.user.email, subject, html, text });
			})
		);
	} catch (err) {
		console.error(`Failed to send booking-reviewed email for production ${productionId}:`, err);
	}
}

export const getProductions = query(v.optional(v.string()), async (organizationId?: string) => {
	const user = await requireAuth();
	const [productions, lenderOrgIds] = await Promise.all([
		prisma.production.findMany({
			where: await productionReadWhere(user.id, organizationId, { lent: true }),
			include: {
				organization: { select: { name: true, shortName: true } },
				items: {
					include: {
						asset: {
							include: { product: true }
						}
					}
				}
			},
			orderBy: { startDate: 'asc' }
		}),
		(await isSystemAdmin(user.id)) ? userOrgIds(user.id) : readableOrgIds(user.id)
	]);
	// Which of the user's orgs lend to each one: the list files a lent production
	// under the lender's org filter as well as its owner's, and says why it is there.
	const lenders = new Set(lenderOrgIds);
	return productions.map((production) => ({
		...production,
		lentBy: [
			...new Set(
				production.items
					.filter(
						(item) =>
							item.status !== 'DECLINED' &&
							item.status !== 'WITHDRAWN' &&
							item.status !== 'DRAFT' &&
							item.asset.organizationId !== production.organizationId &&
							lenders.has(item.asset.organizationId)
					)
					.map((item) => item.asset.organizationId)
			)
		]
	}));
});

export const getProduction = query(v.string(), async (id: string) => {
	const user = await requireAuth();
	const production = await prisma.production.findUniqueOrThrow({
		where: { id },
		include: {
			items: {
				include: {
					asset: {
						include: {
							product: { include: { manufacturer: true } },
							organization: { select: PRODUCTION_ORG_SELECT },
							// The shelf it is kept on — where it is packed from and goes back to.
							location: { select: { id: true, name: true } },
							accessories: { select: { id: true } }
						}
					},
					sourceBundle: {
						select: {
							id: true,
							imagePath: true,
							template: { select: { name: true, caption: true } }
						}
					}
				},
				// The page groups these into sections in the order it meets them, and
				// the print routes walk them as they come — so an unordered list is a
				// packing list whose sections move between two prints of it. Same
				// order as every other list of units: product, then tag.
				orderBy: [
					{ asset: { product: { name: 'asc' } } },
					{ asset: { assetTag: { sort: 'asc', nulls: 'last' } } },
					{ assetId: 'asc' }
				]
			},
			address: true,
			customer: { include: { address: true } },
			crew: {
				orderBy: { createdAt: 'asc' },
				include: { user: { select: { id: true, name: true, email: true } } }
			},
			cancelledBy: { select: { name: true, email: true } },
			organization: { select: PRODUCTION_ORG_SELECT }
		}
	});
	// A VIEWER of the org reads it, so does its crew whatever their rung, and so
	// does a VIEWER of an org lending to it; every command that changes it asks
	// for MEMBER of the org on its own — save that a lender on its crew plans
	// its own units (`lenderCrewOrgIds`), which the page needs to know.
	await requireProductionRead(production);
	return { ...production, lenderCrewOrgIds: await lenderCrewOrgIds(user.id, production) };
});

/**
 * A production and the list of who may open it, which moves with its crew and
 * its lenders — so every change to a production refreshes both.
 */
function refreshProduction(productionId: string) {
	return Promise.all([
		getProduction(productionId).refresh(),
		getProductionAudience(productionId).refresh(),
		getConnectionCheck(productionId).refresh()
	]);
}

/**
 * Whether the cables on a production fit its devices — see
 * `services/connection-check.ts`. Read by whoever may open the production:
 * it names products and connectors, nothing more.
 */
export const getConnectionCheck = query(v.string(), async (productionId: string) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: productionId },
		select: { id: true, organizationId: true }
	});
	await requireProductionRead(production);
	return productionConnectionCheck(productionId);
});

/**
 * An org as a production page names it. Not the whole row: that carries the
 * org's bank account and billing templates, and a production is read by people
 * outside the org — its lenders — who have no business with either.
 */
const PRODUCTION_ORG_SELECT = {
	id: true,
	name: true,
	shortName: true,
	color: true,
	avatarLabel: true
} as const;

/**
 * Who besides the org itself may open a production, and why — for the org that
 * runs it, so sharing a production with a lender is never something that
 * happens without anyone noticing. `null` for anyone else rather than a
 * refusal: every command that changes a production refreshes this, lenders'
 * approvals included, and a refresh that throws would fail a write that has
 * already gone through.
 *
 * Mirrors `productionVisibility`: crew counts while they still belong to the
 * org, a lender's people from VIEWER up for as long as `LENDING_ITEM_STATUS`
 * keeps them in. System admins see everything and are not listed.
 */
export const getProductionAudience = query(v.string(), async (productionId: string) => {
	const user = await requireAuth();
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: productionId },
		select: { id: true, organizationId: true }
	});
	if (!(await readsOrgRecords(user.id, production.organizationId))) return null;

	const readerRoles = rolesAtLeast(ROLE_FOR.read);
	const [crew, lenders, orgReaderCount] = await Promise.all([
		prisma.productionCrew.findMany({
			where: {
				productionId,
				user: { memberships: { some: { organizationId: production.organizationId } } }
			},
			orderBy: { createdAt: 'asc' },
			select: { role: true, user: { select: { id: true, name: true, email: true } } }
		}),
		prisma.organization.findMany({
			where: {
				id: { not: production.organizationId },
				assets: {
					some: { productionItems: { some: { productionId, status: LENDING_ITEM_STATUS } } }
				}
			},
			orderBy: { name: 'asc' },
			select: {
				id: true,
				name: true,
				shortName: true,
				members: {
					where: { role: { in: readerRoles } },
					select: { role: true, user: { select: { id: true, name: true, email: true } } }
				}
			}
		}),
		prisma.orgMembership.count({
			where: { organizationId: production.organizationId, role: { in: readerRoles } }
		})
	]);

	type Reason =
		| { kind: 'crew'; role: string | null }
		| { kind: 'lender'; orgId: string; orgName: string; role: string };
	const people = new Map<
		string,
		{ user: { id: string; name: string | null; email: string }; reasons: Reason[] }
	>();
	const add = (u: { id: string; name: string | null; email: string }, reason: Reason) => {
		const entry = people.get(u.id) ?? { user: u, reasons: [] };
		entry.reasons.push(reason);
		people.set(u.id, entry);
	};
	for (const member of crew) add(member.user, { kind: 'crew', role: member.role });
	for (const org of lenders) {
		for (const member of org.members) {
			add(member.user, {
				kind: 'lender',
				orgId: org.id,
				orgName: orgLabel(org),
				role: member.role
			});
		}
	}

	return {
		people: [...people.values()],
		lenderOrgCount: lenders.length,
		orgReaderCount
	};
});

const addressInputSchema = v.object({
	// The venue's name — stored on the production, not the address row.
	name: v.optional(v.string()),
	line1: v.string(),
	line2: v.optional(v.string()),
	postalCode: v.string(),
	city: v.string()
});

const createProductionSchema = v.object({
	name: v.string(),
	organizationId: v.string(),
	startDate: v.optional(v.any()),
	endDate: v.optional(v.any()),
	showStartDate: v.optional(v.any()),
	showEndDate: v.optional(v.any()),
	address: v.optional(addressInputSchema),
	customerId: v.optional(v.string())
});

// A venue name on its own is not an address: the production keeps the name
// and gets no Address row.
function hasAddressLines(address: v.InferOutput<typeof addressInputSchema>) {
	return [address.line1, address.line2, address.postalCode, address.city].some(
		(line) => (line?.trim().length ?? 0) > 0
	);
}

// Total duration governs asset blocking/calendar; show duration (if set) must
// fall inside it and is used for offer/invoice day-count.
function validateDuration(input: {
	startDate?: Date | null;
	endDate?: Date | null;
	showStartDate?: Date | null;
	showEndDate?: Date | null;
}) {
	const { startDate, endDate, showStartDate, showEndDate } = input;
	if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
		appError(400, 'dates_end_before_start');
	}
	if (showStartDate && showEndDate && showEndDate.getTime() < showStartDate.getTime()) {
		appError(400, 'show_end_before_show_start');
	}
	if (showStartDate && startDate && showStartDate.getTime() < startDate.getTime()) {
		appError(400, 'show_start_before_start');
	}
	if (showEndDate && endDate && showEndDate.getTime() > endDate.getTime()) {
		appError(400, 'show_end_after_end');
	}
}

export const createProduction = command(createProductionSchema, async (data) => {
	await requireOrgWrite(data.organizationId);

	const startDate = data.startDate ? new Date(data.startDate) : null;
	const endDate = data.endDate ? new Date(data.endDate) : null;
	const showStartDate = data.showStartDate ? new Date(data.showStartDate) : null;
	const showEndDate = data.showEndDate ? new Date(data.showEndDate) : null;
	validateDuration({ startDate, endDate, showStartDate, showEndDate });

	const hasAnyAddress = !!data.address && hasAddressLines(data.address);

	const production = await prisma.$transaction(async (tx) => {
		const address = hasAnyAddress
			? await tx.address.create({
					data: {
						line1: data.address!.line1.trim(),
						line2: data.address?.line2?.trim() || null,
						postalCode: data.address!.postalCode.trim(),
						city: data.address!.city.trim()
					}
				})
			: null;

		return await tx.production.create({
			data: {
				name: data.name,
				organizationId: data.organizationId,
				startDate,
				endDate,
				showStartDate,
				showEndDate,
				venueName: data.address?.name?.trim() || null,
				addressId: address?.id,
				customerId: data.customerId || null
			},
			include: { address: true, customer: { include: { address: true } } }
		});
	});

	await getProductions(data.organizationId).refresh();
	await getProductions().refresh();
	await getKnownAddresses().refresh();
	return production;
});

export const deleteProduction = command(v.string(), async (productionId: string) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: productionId },
		select: { id: true, name: true, organizationId: true, addressId: true }
	});
	await requireOrgInventory(production.organizationId, 'production_delete_forbidden');

	await prisma.$transaction(async (tx) => {
		await tx.production.delete({ where: { id: productionId } });
		// Production addresses are created as private records. Remove the orphan
		// only when nothing else has since been linked to it.
		if (production.addressId) {
			const references = await Promise.all([
				tx.organization.count({ where: { addressId: production.addressId } }),
				tx.location.count({ where: { addressId: production.addressId } }),
				tx.customer.count({ where: { addressId: production.addressId } }),
				tx.production.count({ where: { addressId: production.addressId } })
			]);
			if (references.every((count) => count === 0)) {
				await tx.address.delete({ where: { id: production.addressId } });
			}
		}
	});

	await Promise.all([
		getProductions(production.organizationId).refresh(),
		getProductions().refresh(),
		getKnownAddresses().refresh()
	]);
	return { id: production.id, name: production.name };
});

// ── Cancelling ────────────────────────────────────────────────────────────────

// What a production still holds back. A checked-out unit is physically out and
// stays CHECKED_OUT until it comes back; returned and declined ones hold nothing.
const RELEASABLE_STATUSES = ['PENDING', 'APPROVED'];

const cancelProductionSchema = v.object({ productionId: v.string(), reason: v.string() });

/**
 * Cancelling keeps the production, its offers and invoices on record, and frees
 * everything it had booked: PENDING and APPROVED items become CANCELLED, which
 * every availability check already ignores. The org that ran it and the orgs
 * that lent to it are told; see `productionCancelledEmail`.
 */
export const cancelProduction = command(cancelProductionSchema, async (input) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: input.productionId },
		include: {
			organization: { select: { name: true, shortName: true } },
			crew: { include: { user: { select: { id: true, email: true, name: true } } } }
		}
	});
	const user = await requireOrgInventory(production.organizationId, 'production_cancel_forbidden');
	if (production.cancelledAt) appError(409, 'production_already_cancelled');
	const reason = input.reason.trim();
	if (!reason) appError(400, 'cancellation_reason_required');

	const released = await prisma.$transaction(async (tx) => {
		const items = await tx.productionItem.findMany({
			where: { productionId: production.id, status: { in: RELEASABLE_STATUSES } },
			select: { id: true, assetId: true, asset: { select: { organizationId: true } } }
		});
		await tx.production.update({
			where: { id: production.id },
			data: { cancelledAt: new Date(), cancellationReason: reason, cancelledById: user.id }
		});
		// Unsent loans were never anyone's business but this production's.
		await tx.productionItem.deleteMany({ where: { productionId: production.id, status: 'DRAFT' } });
		await tx.productionItem.updateMany({
			where: { id: { in: items.map((i) => i.id) } },
			data: { status: 'CANCELLED' }
		});
		await tx.assetTransaction.createMany({
			data: items.map((item) => ({
				assetId: item.assetId,
				userId: user.id,
				productionId: production.id,
				action: 'BOOKING_CANCELLED',
				data: {
					type: 'BOOKING_CANCELLED',
					productionId: production.id,
					productionName: production.name
				} satisfies BookingCancelledData
			}))
		});
		return items;
	});

	await notifyCancellation(production, reason, released, user.id);

	const lenderOrgIds = new Set(released.map((i) => i.asset.organizationId));
	const managed = (await managedOrgIds(user.id)).filter((id) => lenderOrgIds.has(id));
	await Promise.all([
		refreshProduction(production.id),
		getProductions(production.organizationId).refresh(),
		getProductions().refresh(),
		getProductionsCalendar().refresh(),
		getDashboardStats().refresh(),
		...managed.map((id) => getPendingApprovals(id).refresh())
	]);
	return { released: released.length };
});

// Mail is a courtesy: a production that is cancelled stays cancelled whether or
// not the SMTP server answered.
async function notifyCancellation(
	production: {
		id: string;
		name: string;
		organizationId: string;
		organization: { name: string; shortName: string | null };
		crew: { user: { id: string; email: string; name: string | null } }[];
	},
	reason: string,
	released: { asset: { organizationId: string } }[],
	cancelledById: string
) {
	const orgName = orgLabel(production.organization);
	const releasedPerLender = new Map<string, number>();
	for (const item of released) {
		const orgId = item.asset.organizationId;
		if (orgId === production.organizationId) continue;
		releasedPerLender.set(orgId, (releasedPerLender.get(orgId) ?? 0) + 1);
	}

	try {
		const lenderAdmins = await prisma.orgMembership.findMany({
			where: {
				organizationId: { in: [...releasedPerLender.keys()] },
				role: { in: ['OWNER', 'ADMIN'] }
			},
			include: { user: { select: { email: true, name: true } } }
		});
		const mails = [
			...production.crew
				// Whoever cancelled it knows.
				.filter((member) => member.user.id !== cancelledById)
				.map((member) => ({
					to: member.user.email,
					...productionCancelledEmail({
						audience: 'crew',
						name: member.user.name,
						productionName: production.name,
						orgName,
						reason,
						url: `${appBaseUrl}/productions/${production.id}`
					})
				})),
			...lenderAdmins.map((membership) => ({
				to: membership.user.email,
				...productionCancelledEmail({
					audience: 'lender',
					name: membership.user.name,
					productionName: production.name,
					orgName,
					releasedCount: releasedPerLender.get(membership.organizationId) ?? 0
				})
			}))
		];
		await Promise.all(mails.map((mail) => sendMail(mail)));
	} catch (err) {
		console.error(`Failed to send cancellation email for production ${production.id}:`, err);
	}
}

/**
 * Takes the cancellation back and books again what it released, as far as that
 * still goes: a unit booked elsewhere for the same days in the meantime, or no
 * longer bookable, is dropped and named in the result. Units of another org go
 * back to PENDING — the lender was told they were free, so it answers again.
 */
export const reopenProduction = command(v.string(), async (productionId: string) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: productionId },
		include: { organization: { select: { id: true, name: true } } }
	});
	const user = await requireOrgInventory(production.organizationId, 'production_cancel_forbidden');
	if (!production.cancelledAt) appError(409, 'production_not_cancelled');

	const items = await prisma.productionItem.findMany({
		where: { productionId, status: 'CANCELLED' },
		select: {
			id: true,
			assetId: true,
			sourceParentAssetId: true,
			asset: {
				select: {
					status: true,
					organizationId: true,
					assetTag: true,
					product: { select: { name: true } }
				}
			}
		}
	});

	const taken = new Set<string>();
	if (production.startDate && production.endDate) {
		const clashes = await prisma.productionItem.findMany({
			where: {
				assetId: { in: items.map((i) => i.assetId) },
				productionId: { not: productionId },
				status: { in: ['PENDING', 'APPROVED', 'CHECKED_OUT'] },
				production: {
					AND: [
						{ startDate: { not: null } },
						{ endDate: { not: null } },
						{ startDate: { lte: production.endDate } },
						{ endDate: { gte: production.startDate } }
					]
				}
			},
			select: { assetId: true }
		});
		for (const clash of clashes) taken.add(clash.assetId);
	}
	const lost = new Set(
		items
			.filter((i) => taken.has(i.assetId) || !isBookableStatus(i.asset.status))
			.map((i) => i.assetId)
	);
	// An accessory goes where its parent goes.
	const dropped = items.filter(
		(i) => lost.has(i.assetId) || (!!i.sourceParentAssetId && lost.has(i.sourceParentAssetId))
	);
	const droppedIds = new Set(dropped.map((i) => i.id));
	const restored = items.filter((i) => !droppedIds.has(i.id));
	const isCrossOrg = (item: (typeof items)[number]) =>
		item.asset.organizationId !== production.organizationId;

	const orgsToNotify = await getOrgIdsNeedingApprovalNotification(productionId, [
		...new Set(restored.filter(isCrossOrg).map((i) => i.asset.organizationId))
	]);

	await prisma.$transaction(async (tx) => {
		await tx.production.update({
			where: { id: productionId },
			data: { cancelledAt: null, cancellationReason: null, cancelledById: null }
		});
		await tx.productionItem.deleteMany({ where: { id: { in: [...droppedIds] } } });
		await tx.productionItem.updateMany({
			where: { id: { in: restored.filter((i) => !isCrossOrg(i)).map((i) => i.id) } },
			data: { status: 'APPROVED' }
		});
		await tx.productionItem.updateMany({
			where: { id: { in: restored.filter(isCrossOrg).map((i) => i.id) } },
			data: { status: 'PENDING' }
		});
		await tx.assetTransaction.createMany({
			data: restored.map((item) => ({
				assetId: item.assetId,
				userId: user.id,
				productionId,
				action: isCrossOrg(item) ? 'REQUESTED' : 'ADDED_TO_PRODUCTION',
				data: isCrossOrg(item)
					? ({
							type: 'REQUESTED',
							productionId,
							productionName: production.name,
							requestingOrgId: production.organization.id,
							requestingOrgName: production.organization.name
						} satisfies RequestedData)
					: ({
							type: 'ADDED_TO_PRODUCTION',
							productionId,
							productionName: production.name
						} satisfies AddedToProductionData)
			}))
		});
	});

	if (orgsToNotify.length > 0) {
		await notifyPendingApproval(
			productionId,
			production.name,
			production.organization.name,
			orgsToNotify
		);
	}

	await Promise.all([
		refreshProduction(productionId),
		getProductions(production.organizationId).refresh(),
		getProductions().refresh(),
		getProductionsCalendar().refresh(),
		getDashboardStats().refresh()
	]);
	return {
		restored: restored.length,
		// Accessories are left out: they were dropped because their parent was.
		dropped: dropped
			.filter((i) => !i.sourceParentAssetId || !lost.has(i.sourceParentAssetId))
			.map((i) =>
				i.asset.assetTag ? `${i.asset.product.name} · ${i.asset.assetTag}` : i.asset.product.name
			)
	};
});

const updateProductionAddressSchema = v.object({
	productionId: v.string(),
	address: addressInputSchema
});

export const updateProductionAddress = command(updateProductionAddressSchema, async (input) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: input.productionId },
		select: { id: true, organizationId: true, addressId: true }
	});

	await requireOrgWrite(production.organizationId);

	const hasAny = hasAddressLines(input.address);
	const venueName = input.address.name?.trim() || null;

	const updated = await prisma.$transaction(async (tx) => {
		if (!hasAny) {
			return await tx.production.update({
				where: { id: input.productionId },
				data: { venueName, addressId: null },
				include: { address: true, organization: { select: ORG_SUMMARY_SELECT } }
			});
		}

		const addressId = production.addressId
			? (
					await tx.address.update({
						where: { id: production.addressId },
						data: {
							line1: input.address.line1.trim(),
							line2: input.address.line2?.trim() || null,
							postalCode: input.address.postalCode.trim(),
							city: input.address.city.trim()
						}
					})
				).id
			: (
					await tx.address.create({
						data: {
							line1: input.address.line1.trim(),
							line2: input.address.line2?.trim() || null,
							postalCode: input.address.postalCode.trim(),
							city: input.address.city.trim()
						}
					})
				).id;

		return await tx.production.update({
			where: { id: input.productionId },
			data: { venueName, addressId },
			include: { address: true, organization: { select: ORG_SUMMARY_SELECT } }
		});
	});

	await refreshProduction(input.productionId);
	await getProductions(production.organizationId).refresh();
	await getProductions().refresh();
	await getKnownAddresses().refresh();
	return updated;
});

const updateProductionDurationSchema = v.object({
	productionId: v.string(),
	startDate: v.optional(v.any()),
	endDate: v.optional(v.any()),
	showStartDate: v.optional(v.any()),
	showEndDate: v.optional(v.any())
});

export const updateProductionDuration = command(updateProductionDurationSchema, async (input) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: input.productionId },
		select: { id: true, organizationId: true }
	});

	await requireOrgWrite(production.organizationId);

	const startDate = input.startDate ? new Date(input.startDate) : null;
	const endDate = input.endDate ? new Date(input.endDate) : null;
	const showStartDate = input.showStartDate ? new Date(input.showStartDate) : null;
	const showEndDate = input.showEndDate ? new Date(input.showEndDate) : null;
	validateDuration({ startDate, endDate, showStartDate, showEndDate });

	const updated = await prisma.production.update({
		where: { id: input.productionId },
		data: { startDate, endDate, showStartDate, showEndDate }
	});

	await refreshProduction(input.productionId);
	await getProductions(production.organizationId).refresh();
	await getProductions().refresh();
	return updated;
});

const updateProductionCustomerSchema = v.object({
	productionId: v.string(),
	customerId: v.optional(v.string())
});

export const updateProductionCustomer = command(updateProductionCustomerSchema, async (input) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: input.productionId },
		select: { id: true, organizationId: true }
	});

	await requireOrgWrite(production.organizationId);

	const updated = await prisma.production.update({
		where: { id: input.productionId },
		data: { customerId: input.customerId || null },
		include: { customer: { include: { address: true } } }
	});

	await refreshProduction(input.productionId);
	return updated;
});

// ── The customer's info link ─────────────────────────────────────────────────
// See production-share.ts. Whoever may plan the production may hand it out.

/** The active link and when it runs out, or null when there is none. */
export const getShareLink = query(v.string(), async (productionId: string) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: productionId },
		select: {
			id: true,
			organizationId: true,
			endDate: true,
			shareLinkActive: true,
			shareLinkVersion: true
		}
	});
	await requireOrgWrite(production.organizationId);
	if (!production.shareLinkActive) return null;
	const expiresAt = shareExpiry(production);
	return {
		url: shareUrl(production.id, production.shareLinkVersion),
		expiresAt,
		expired: !!expiresAt && expiresAt < new Date()
	};
});

/**
 * `create` makes a new link — and so ends the one before, if any; `revoke`
 * ends it without a replacement. Both bump the version, so a link once
 * revoked never works again even when sharing is switched back on.
 */
export const setShareLink = command(
	v.object({ productionId: v.string(), action: v.picklist(['create', 'revoke']) }),
	async ({ productionId, action }) => {
		const production = await prisma.production.findUniqueOrThrow({
			where: { id: productionId },
			select: { organizationId: true }
		});
		await requireOrgWrite(production.organizationId);
		await prisma.production.update({
			where: { id: productionId },
			data: { shareLinkActive: action === 'create', shareLinkVersion: { increment: 1 } }
		});
		await getShareLink(productionId).refresh();
	}
);

const addAssetSchema = v.object({
	productionId: v.string(),
	assetId: v.string()
});

export const addAssetToProduction = command(addAssetSchema, async (data) => {
	const user = await requireAuth();

	const production = await prisma.production.findUniqueOrThrow({
		where: { id: data.productionId },
		include: { organization: { select: { id: true, name: true, shortName: true } } }
	});
	requireOpenProduction(production);

	const asset = await prisma.asset.findUniqueOrThrow({ where: { id: data.assetId } });
	const { asLender } = await requireEquipmentWrite(production, [asset.organizationId]);
	if (isRetiredStatus(asset.status)) {
		appError(409, 'asset_retired_no_booking');
	}
	if (!isBookableStatus(asset.status)) {
		appError(409, 'asset_unavailable_no_booking');
	}

	if (production.startDate && production.endDate) {
		const conflict = await prisma.productionItem.findFirst({
			where: {
				assetId: data.assetId,
				productionId: { not: data.productionId },
				status: { in: ['PENDING', 'APPROVED', 'CHECKED_OUT'] },
				production: {
					AND: [
						{ startDate: { not: null } },
						{ endDate: { not: null } },
						{ startDate: { lte: production.endDate } },
						{ endDate: { gte: production.startDate } }
					]
				}
			},
			include: { production: { select: { name: true } } }
		});
		if (conflict) {
			appError(409, 'asset_booking_conflict', [conflict.production.name]);
		}
	}

	// Another org's unit is only noted (DRAFT) until the list is sent with
	// `sendLoanRequests` — the lender hears of it then, not unit by unit.
	// A lender planning its own unit from the crew is the approval itself.
	const isCrossOrg = production.organizationId !== asset.organizationId && !asLender;
	const initialStatus = isCrossOrg ? 'DRAFT' : 'APPROVED';

	// Whatever is attached to it is booked with it — see
	// src/lib/server/services/accessories.ts. No conflict check of its own: an
	// accessory is never booked independently, so the check above covers it.
	const accessoryIds = (await accessoryIdsOf([data.assetId])).get(data.assetId) ?? [];

	const item = await prisma.productionItem.create({
		data: {
			productionId: data.productionId,
			assetId: data.assetId,
			status: initialStatus
		}
	});
	if (accessoryIds.length > 0) {
		await prisma.productionItem.createMany({
			data: accessoryIds.map((assetId) => ({
				productionId: data.productionId,
				assetId,
				sourceParentAssetId: data.assetId,
				status: initialStatus
			})),
			skipDuplicates: true
		});
	}

	// A draft goes into the unit's history when it is sent, as REQUESTED.
	if (!isCrossOrg) {
		await prisma.assetTransaction.create({
			data: {
				assetId: data.assetId,
				userId: user.id,
				productionId: data.productionId,
				action: 'ADDED_TO_PRODUCTION',
				data: {
					type: 'ADDED_TO_PRODUCTION',
					productionId: data.productionId,
					productionName: production.name,
					...(asLender ? { addedByLender: true as const } : {})
				} satisfies AddedToProductionData
			}
		});
	}

	await refreshProduction(data.productionId);
	return item;
});

const sendLoanRequestsSchema = v.object({
	productionId: v.string(),
	unpaid: v.boolean(),
	note: v.optional(v.string()),
	// The lenders' rental-terms versions ticked in the dialog. Each lender with
	// terms needs one, unless the production's org agreed to it before.
	acceptedRentalTerms: v.optional(v.array(v.string()))
});

/**
 * Sends the production's noted loans (DRAFT) to their lenders: one
 * LoanRequest per lending org, carrying the "unpaid, please lend for free"
 * flag and the note, and the units turn PENDING. A unit booked elsewhere for
 * the same days since it was noted, or no longer bookable, stays a draft and
 * is counted in `held`, so the user sees it on the list rather than losing it.
 */
export const sendLoanRequests = command(sendLoanRequestsSchema, async (data) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: data.productionId },
		include: { organization: { select: { id: true, name: true } } }
	});
	const user = await requireOrgWrite(production.organizationId);
	requireOpenProduction(production);
	const note = data.note?.trim() || null;

	const { sent, held } = await prisma.$transaction(async (tx) => {
		await tx.$queryRaw`SELECT 1 FROM "Production" WHERE id = ${production.id} FOR UPDATE`;
		const drafts = await tx.productionItem.findMany({
			where: { productionId: production.id, status: 'DRAFT' },
			select: {
				id: true,
				assetId: true,
				sourceParentAssetId: true,
				asset: { select: { organizationId: true, status: true } }
			}
		});
		if (drafts.length === 0) appError(409, 'no_draft_loans');

		const taken = new Set<string>();
		if (production.startDate && production.endDate) {
			const clashes = await tx.productionItem.findMany({
				where: {
					assetId: { in: drafts.map((i) => i.assetId) },
					productionId: { not: production.id },
					status: { in: ['PENDING', 'APPROVED', 'CHECKED_OUT'] },
					production: {
						AND: [
							{ startDate: { not: null } },
							{ endDate: { not: null } },
							{ startDate: { lte: production.endDate } },
							{ endDate: { gte: production.startDate } }
						]
					}
				},
				select: { assetId: true }
			});
			for (const clash of clashes) taken.add(clash.assetId);
		}
		const lost = new Set(
			drafts
				.filter((i) => taken.has(i.assetId) || !isBookableStatus(i.asset.status))
				.map((i) => i.assetId)
		);
		// An accessory goes where its parent goes.
		const isHeld = (i: (typeof drafts)[number]) =>
			lost.has(i.assetId) || (!!i.sourceParentAssetId && lost.has(i.sourceParentAssetId));
		const sent = drafts.filter((i) => !isHeld(i));
		const held = drafts.filter(isHeld);

		const byOrg = new Map<string, typeof sent>();
		for (const item of sent) {
			const list = byOrg.get(item.asset.organizationId);
			if (list) list.push(item);
			else byOrg.set(item.asset.organizationId, [item]);
		}
		const acceptances = await acceptLenderTerms(
			tx,
			production.organization,
			[...byOrg.keys()],
			data.acceptedRentalTerms ?? [],
			user
		);
		for (const [organizationId, items] of byOrg) {
			const request = await tx.loanRequest.create({
				data: {
					productionId: production.id,
					organizationId,
					unpaid: data.unpaid,
					note,
					requestedById: user.id,
					rentalTermsAcceptanceId: acceptances.get(organizationId) ?? null
				}
			});
			await tx.productionItem.updateMany({
				where: { id: { in: items.map((i) => i.id) } },
				data: { status: 'PENDING', loanRequestId: request.id }
			});
		}
		await tx.assetTransaction.createMany({
			data: sent.map((item) => ({
				assetId: item.assetId,
				userId: user.id,
				productionId: production.id,
				action: 'REQUESTED',
				data: {
					type: 'REQUESTED',
					productionId: production.id,
					productionName: production.name,
					requestingOrgId: production.organization.id,
					requestingOrgName: production.organization.name
				} satisfies RequestedData
			}))
		});
		return { sent, held };
	});

	if (sent.length > 0) {
		await notifyPendingApproval(
			production.id,
			production.name,
			production.organization.name,
			[...new Set(sent.map((i) => i.asset.organizationId))],
			{ unpaid: data.unpaid, note }
		);
	}

	await Promise.all([
		refreshProduction(production.id),
		getAwaitingApprovals().refresh(),
		getLoanRentalTerms(production.id).refresh()
	]);
	// Units as the list counts them: an accessory travels inside its parent.
	const units = (items: typeof sent) =>
		items.filter(
			(i) => !i.sourceParentAssetId || !items.some((p) => p.assetId === i.sourceParentAssetId)
		).length;
	return { sent: units(sent), held: units(held) };
});

// Approving and declining answer a whole selection in one call. They used to
// go one unit per request, fired in parallel by "Approve all": every request
// found the queue empty once it had written its own unit, and the borrower got
// one "all reviewed" mail per unit. Now the productions involved are locked
// for the length of the transaction, so exactly one batch sees a queue go from
// open to empty — and only that batch reports it.
async function reviewProductionItems(
	itemIds: string[],
	decision: 'APPROVED' | 'DECLINED',
	freeOfCharge = false
) {
	const user = await requireAuth();

	const requested = await prisma.productionItem.findMany({
		where: { id: { in: itemIds } },
		select: { productionId: true, asset: { select: { organizationId: true } } }
	});
	for (const orgId of new Set(requested.map((item) => item.asset.organizationId))) {
		await requireOrgInventory(
			orgId,
			decision === 'APPROVED' ? 'approval_forbidden' : 'decline_forbidden'
		);
	}
	const productionIds = [...new Set(requested.map((item) => item.productionId))].sort();

	const { reviewed, cleared } = await prisma.$transaction(async (tx) => {
		for (const id of productionIds) {
			await tx.$queryRaw`SELECT 1 FROM "Production" WHERE id = ${id} FOR UPDATE`;
		}
		// Read again under the lock: a request withdrawn by the production's
		// cancellation, or answered by someone else meanwhile, is not ours to
		// answer, whatever the lender's page still showed.
		const reviewed = await tx.productionItem.findMany({
			where: { id: { in: itemIds }, status: 'PENDING' },
			include: {
				asset: { select: { organizationId: true } },
				production: { select: { name: true, organizationId: true } }
			}
		});
		if (reviewed.length === 0) return { reviewed, cleared: [] };

		await tx.productionItem.updateMany({
			where: { id: { in: reviewed.map((item) => item.id) } },
			data: { status: decision, freeOfCharge: decision === 'APPROVED' && freeOfCharge }
		});
		await tx.assetTransaction.createMany({
			data: reviewed.map((item) => ({
				assetId: item.assetId,
				userId: user.id,
				productionId: item.productionId,
				action: decision,
				data: {
					type: decision,
					productionId: item.productionId,
					productionName: item.production.name,
					...(decision === 'APPROVED' && freeOfCharge ? { freeOfCharge: true } : {})
				}
			}))
		});

		const queues = new Map(
			reviewed.map((item) => [
				`${item.productionId}:${item.asset.organizationId}`,
				{
					productionId: item.productionId,
					requestingOrgId: item.production.organizationId,
					ownerOrgId: item.asset.organizationId
				}
			])
		);
		const cleared = [];
		for (const queue of queues.values()) {
			const remaining = await tx.productionItem.count({
				where: {
					productionId: queue.productionId,
					status: 'PENDING',
					asset: { organizationId: queue.ownerOrgId }
				}
			});
			if (remaining === 0) cleared.push(queue);
		}
		return { reviewed, cleared };
	});

	if (reviewed.length === 0) appError(409, 'booking_not_pending');

	for (const queue of cleared) {
		await notifyRequesterQueueCleared(queue.productionId, queue.requestingOrgId, queue.ownerOrgId);
	}

	// The approver answers for the unit, not for the production that asked for
	// it, and may not be allowed to open that — see `visibleProductionIds`.
	const reviewedProductionIds = [...new Set(reviewed.map((item) => item.productionId))];
	for (const id of await visibleProductionIds(user.id, reviewedProductionIds)) {
		await refreshProduction(id);
	}
	for (const orgId of new Set(reviewed.map((item) => item.asset.organizationId))) {
		await getPendingApprovals(orgId).refresh();
	}
	await getAwaitingApprovals().refresh();
	return { reviewed: reviewed.length };
}

// `freeOfCharge`: the lender lends these for nothing — they stay off the
// lender's invoice and cost the borrower nothing (see ProductionItem).
export const approveProductionItems = command(
	v.object({ itemIds: v.array(v.string()), freeOfCharge: v.optional(v.boolean()) }),
	({ itemIds, freeOfCharge }) => reviewProductionItems(itemIds, 'APPROVED', freeOfCharge ?? false)
);

export const declineProductionItems = command(v.array(v.string()), (itemIds: string[]) =>
	reviewProductionItems(itemIds, 'DECLINED')
);

/**
 * A lender takes back units it approved for another org's production, before
 * they went out: they become WITHDRAWN, with who, when and why on the booking
 * and in each unit's history, and the borrower's OWNER/ADMIN members are told.
 * Takes the same ADMIN+ of the owning org as approving did. Accessories booked
 * with a unit go with it. What is out already has to come back first, and the
 * production's own units are removed, not withdrawn.
 */
export const withdrawProductionApprovals = command(
	v.object({ itemIds: v.array(v.string()), reason: v.string() }),
	async ({ itemIds, reason: given }) => {
		const user = await requireAuth();
		const reason = given.trim();
		if (!reason) appError(400, 'withdrawal_reason_required');

		const requested = await prisma.productionItem.findMany({
			where: { id: { in: itemIds } },
			select: {
				productionId: true,
				production: { select: { organizationId: true } },
				asset: { select: { organizationId: true } }
			}
		});
		if (requested.some((item) => item.asset.organizationId === item.production.organizationId)) {
			appError(409, 'withdraw_own_unit');
		}
		for (const orgId of new Set(requested.map((item) => item.asset.organizationId))) {
			await requireOrgInventory(orgId, 'withdraw_forbidden');
		}
		const productionIds = [...new Set(requested.map((item) => item.productionId))].sort();

		const withdrawn = await prisma.$transaction(async (tx) => {
			for (const id of productionIds) {
				await tx.$queryRaw`SELECT 1 FROM "Production" WHERE id = ${id} FOR UPDATE`;
			}
			// Read again under the lock: a unit handed out meanwhile is no longer
			// the lender's to take back here.
			const chosen = await tx.productionItem.findMany({
				where: { id: { in: itemIds }, status: 'APPROVED' },
				select: { id: true, productionId: true, assetId: true }
			});
			const accessories =
				chosen.length === 0
					? []
					: await tx.productionItem.findMany({
							where: {
								status: 'APPROVED',
								OR: chosen.map((item) => ({
									productionId: item.productionId,
									sourceParentAssetId: item.assetId
								}))
							},
							select: { id: true }
						});
			const ids = [...new Set([...chosen, ...accessories].map((item) => item.id))];
			if (ids.length === 0) return [];

			await tx.productionItem.updateMany({
				where: { id: { in: ids } },
				data: {
					status: 'WITHDRAWN',
					withdrawnAt: new Date(),
					withdrawnById: user.id,
					withdrawalReason: reason
				}
			});
			const items = await tx.productionItem.findMany({
				where: { id: { in: ids } },
				select: {
					assetId: true,
					productionId: true,
					sourceParentAssetId: true,
					production: { select: { name: true, organizationId: true } },
					asset: {
						select: { organizationId: true, product: { select: { name: true } } }
					}
				}
			});
			await tx.assetTransaction.createMany({
				data: items.map((item) => ({
					assetId: item.assetId,
					userId: user.id,
					productionId: item.productionId,
					action: 'APPROVAL_WITHDRAWN',
					data: {
						type: 'APPROVAL_WITHDRAWN',
						productionId: item.productionId,
						productionName: item.production.name,
						reason
					} satisfies ApprovalWithdrawnData
				}))
			});
			return items;
		});

		if (withdrawn.length === 0) appError(409, 'nothing_to_withdraw');

		const notices = new Map<string, typeof withdrawn>();
		for (const item of withdrawn) {
			const key = `${item.productionId}:${item.asset.organizationId}`;
			notices.set(key, [...(notices.get(key) ?? []), item]);
		}
		for (const items of notices.values()) {
			await notifyApprovalWithdrawn(items, reason);
		}

		// Withdrawing ends the lender's part, and with it their way in.
		const stillVisible = await visibleProductionIds(user.id, productionIds);
		for (const id of stillVisible) await refreshProduction(id);
		await getAwaitingApprovals().refresh();
		return {
			withdrawn: withdrawn.filter((item) => !item.sourceParentAssetId).length,
			stillVisible: productionIds.every((id) => stillVisible.includes(id))
		};
	}
);

async function notifyApprovalWithdrawn(
	items: {
		productionId: string;
		sourceParentAssetId: string | null;
		production: { name: string; organizationId: string };
		asset: { organizationId: string; product: { name: string } };
	}[],
	reason: string
) {
	const [first] = items;
	try {
		const [ownerOrg, recipients] = await Promise.all([
			prisma.organization.findUniqueOrThrow({
				where: { id: first.asset.organizationId },
				select: { name: true }
			}),
			prisma.orgMembership.findMany({
				where: {
					organizationId: first.production.organizationId,
					role: { in: ['OWNER', 'ADMIN'] }
				},
				include: { user: { select: { email: true, name: true } } }
			})
		]);
		// Accessories follow their unit and would only repeat it.
		const counts = new Map<string, number>();
		for (const item of items) {
			if (item.sourceParentAssetId) continue;
			counts.set(item.asset.product.name, (counts.get(item.asset.product.name) ?? 0) + 1);
		}
		const withdrawn = [...counts]
			.map(([productName, count]) => ({ productName, count }))
			.sort((a, b) => naturalCompare(a.productName, b.productName));
		await Promise.all(
			recipients.map((membership) => {
				const { subject, html, text } = approvalWithdrawnEmail({
					name: membership.user.name,
					ownerOrgName: ownerOrg.name,
					productionName: first.production.name,
					withdrawn,
					reason,
					url: `${appBaseUrl}/productions/${first.productionId}`
				});
				return sendMail({ to: membership.user.email, subject, html, text });
			})
		);
	} catch (err) {
		console.error(
			`Failed to send approval-withdrawn email for production ${first.productionId}:`,
			err
		);
	}
}

export const getPendingApprovals = query(v.string(), async (organizationId: string) => {
	const user = await requireOrgInventory(organizationId);
	const canSee = await productionVisibility(user.id);

	const items = await prisma.productionItem.findMany({
		where: {
			asset: { organizationId },
			status: 'PENDING'
		},
		include: {
			asset: { include: { product: true } },
			production: { include: { organization: { select: ORG_SUMMARY_SELECT } } },
			loanRequest: {
				select: {
					id: true,
					unpaid: true,
					note: true,
					rentalTermsAcceptance: {
						select: {
							userName: true,
							acceptedAt: true,
							version: {
								select: {
									id: true,
									number: true,
									createdAt: true,
									organization: { select: { slug: true } }
								}
							}
						}
					}
				}
			},
			sourceBundle: {
				select: {
					id: true,
					tag: true,
					imagePath: true,
					template: { select: { name: true, caption: true } }
				}
			}
		},
		orderBy: { production: { startDate: 'asc' } }
	});
	// A request names the production it is for — deciding to lend means knowing
	// what to — but the lender usually belongs to a different org and may not
	// open it, so the page is told whether to link it.
	return items.map((item) => ({
		...item,
		productionVisible: canSee(item.production)
	}));
});

// The other side of `getPendingApprovals`: requests our productions made that
// another org has not answered yet, one row per production and lender.
//
// A lender the user answers for is left out: that request is already on their
// list to approve, and someone in both orgs would otherwise see it twice.
export const getAwaitingApprovals = query(async () => {
	const user = await requireAuth();
	const items = await prisma.productionItem.findMany({
		where: {
			status: 'PENDING',
			production: { ...(await productionReadWhere(user.id)), cancelledAt: null },
			asset: { organizationId: { notIn: await managedOrgIds(user.id) } }
		},
		select: {
			productionId: true,
			assetId: true,
			sourceParentAssetId: true,
			production: { select: { name: true, startDate: true } },
			asset: {
				select: {
					parentAssetId: true,
					organization: { select: { id: true, name: true, shortName: true } }
				}
			}
		},
		orderBy: { production: { startDate: 'asc' } }
	});

	// Counted the way the production page counts its "Pending" column: an
	// accessory whose parent is booked on the same production travels with it
	// and is not a unit of its own (see nestAccessories).
	const parentOf = (item: (typeof items)[number]) =>
		item.sourceParentAssetId ?? item.asset.parentAssetId;
	const candidates = items.filter((item) => parentOf(item) !== null);
	const bookedParents = candidates.length
		? await prisma.productionItem.findMany({
				where: {
					OR: candidates.map((item) => ({
						productionId: item.productionId,
						assetId: parentOf(item)!
					}))
				},
				select: { productionId: true, assetId: true }
			})
		: [];
	const booked = new Set(bookedParents.map((p) => `${p.productionId}:${p.assetId}`));
	const units = items.filter(
		(item) => parentOf(item) === null || !booked.has(`${item.productionId}:${parentOf(item)}`)
	);

	const groups = new Map<
		string,
		{
			productionId: string;
			productionName: string;
			startDate: Date | null;
			lenderOrg: string;
			count: number;
		}
	>();
	for (const item of units) {
		const lender = item.asset.organization;
		const key = `${item.productionId}:${lender.id}`;
		const group = groups.get(key);
		if (group) group.count++;
		else
			groups.set(key, {
				productionId: item.productionId,
				productionName: item.production.name,
				startDate: item.production.startDate,
				lenderOrg: orgLabel(lender),
				count: 1
			});
	}
	return [...groups.values()];
});

// ── Bundles in productions ────────────────────────────────────────────────────

/**
 * A kit with every unit it carries, those of the kits inside it included:
 * booking the FOH case books the adapter set in it.
 */
async function kitWithInnerAssets(bundleId: string) {
	const bundle = await prisma.assetBundle.findUniqueOrThrow({
		where: { id: bundleId },
		include: { childBundles: { select: { id: true } } }
	});
	const assets = await prisma.asset.findMany({ where: kitAssetsWhere(bundleId) });
	return { ...bundle, assets, innerIds: new Set(bundle.childBundles.map((kit) => kit.id)) };
}

/**
 * Whether a booked member moves under the kit being booked: one booked on its
 * own, or one booked as an inner kit of it — the case now ships whole.
 */
function adoptableSource(bundle: { innerIds: Set<string> }, sourceBundleId: string | null) {
	return sourceBundleId === null || bundle.innerIds.has(sourceBundleId);
}

const addBundleSchema = v.object({
	productionId: v.string(),
	bundleId: v.string()
});

export const addBundleToProduction = command(addBundleSchema, async (data) => {
	const user = await requireAuth();

	const production = await prisma.production.findUniqueOrThrow({
		where: { id: data.productionId },
		include: { organization: { select: { name: true } } }
	});
	requireOpenProduction(production);

	const bundle = await kitWithInnerAssets(data.bundleId);
	const { asLender } = await requireEquipmentWrite(production, [
		...new Set(bundle.assets.map((a) => a.organizationId))
	]);

	const existingItems = await prisma.productionItem.findMany({
		where: { productionId: data.productionId },
		select: { id: true, assetId: true, sourceBundleId: true }
	});
	const existingAssetIds = new Set(existingItems.map((i) => i.assetId));

	if (bundle.assets.length === 0) appError(409, 'bundle_empty');

	// Units of this bundle that are already booked here on their own — putting
	// booked assets into a bundle and then adding that bundle is the ordinary
	// way to arrive at this. The bundle adopts them instead of leaving the same
	// unit listed both individually and under the bundle.
	const bundleAssetIds = new Set(bundle.assets.map((a) => a.id));
	const adoptable = existingItems.filter(
		(i) => bundleAssetIds.has(i.assetId) && adoptableSource(bundle, i.sourceBundleId)
	);

	// A unit the bundle carries but that cannot be planned with is simply left
	// behind: booking the rest of the bundle is what the user asked for, and
	// refusing the whole bundle over one unavailable unit helps nobody.
	let newAssets = bundle.assets.filter(
		(a) => !existingAssetIds.has(a.id) && isBookableStatus(a.status)
	);
	if (newAssets.length === 0 && adoptable.length === 0) {
		appError(409, 'bundle_all_in_production');
	}

	let skippedConflicts = 0;
	if (production.startDate && production.endDate) {
		const start = production.startDate;
		const end = production.endDate;
		const conflictingItems = await prisma.productionItem.findMany({
			where: {
				assetId: { in: newAssets.map((a) => a.id) },
				productionId: { not: data.productionId },
				status: { in: ['PENDING', 'APPROVED', 'CHECKED_OUT'] },
				production: {
					AND: [
						{ startDate: { not: null } },
						{ endDate: { not: null } },
						{ startDate: { lte: end } },
						{ endDate: { gte: start } }
					]
				}
			},
			select: { assetId: true }
		});
		const conflictIds = new Set(conflictingItems.map((i) => i.assetId));
		skippedConflicts = conflictIds.size;
		newAssets = newAssets.filter((a) => !conflictIds.has(a.id));
	}

	if (newAssets.length === 0 && adoptable.length === 0) appError(409, 'bundle_all_booked');

	await prisma.$transaction([
		...newAssets.map((asset) => {
			const isCrossOrg = production.organizationId !== asset.organizationId && !asLender;
			return prisma.productionItem.create({
				data: {
					productionId: data.productionId,
					assetId: asset.id,
					sourceBundleId: data.bundleId,
					sourceParentAssetId: asset.parentAssetId,
					status: isCrossOrg ? 'DRAFT' : 'APPROVED'
				}
			});
		}),
		// Adoption only moves which row a unit is listed under; its approval
		// status was already settled when it was booked.
		...(adoptable.length > 0
			? [
					prisma.productionItem.updateMany({
						where: { id: { in: adoptable.map((i) => i.id) } },
						data: { sourceBundleId: data.bundleId }
					})
				]
			: [])
	]);

	// Another org's units are drafts until sent; their history starts then.
	await prisma.assetTransaction.createMany({
		data: newAssets
			.filter((asset) => asLender || asset.organizationId === production.organizationId)
			.map((asset) => ({
				assetId: asset.id,
				userId: user.id,
				productionId: data.productionId,
				action: 'ADDED_TO_PRODUCTION',
				data: {
					type: 'ADDED_TO_PRODUCTION',
					productionId: data.productionId,
					productionName: production.name,
					...(asLender ? { addedByLender: true as const } : {})
				} satisfies AddedToProductionData
			}))
	});

	await refreshProduction(data.productionId);
	return { added: newAssets.length, adopted: adoptable.length, skippedConflicts };
});

export const removeProductionItem = command(v.string(), async (itemId: string) => {
	// Read before the delete: the row is the only thing that names the org this
	// has to be authorized against, and afterwards it is gone.
	const { production, asset } = await prisma.productionItem.findUniqueOrThrow({
		where: { id: itemId },
		select: {
			production: { select: { id: true, organizationId: true } },
			asset: { select: { organizationId: true } }
		}
	});
	await requireEquipmentWrite(production, [asset.organizationId]);

	const item = await prisma.productionItem.delete({ where: { id: itemId } });
	// The accessories were booked because the parent was; they go with it.
	await prisma.productionItem.deleteMany({
		where: { productionId: item.productionId, sourceParentAssetId: item.assetId }
	});
	await refreshProduction(item.productionId);
	return item;
});

const syncAssetAccessoriesSchema = v.object({
	productionId: v.string(),
	assetId: v.string()
});

export const syncAssetAccessoriesInProduction = command(
	syncAssetAccessoriesSchema,
	async ({ productionId, assetId }) => {
		const parentItem = await prisma.productionItem.findUniqueOrThrow({
			where: { productionId_assetId: { productionId, assetId } },
			include: {
				production: { select: { id: true, organizationId: true, cancelledAt: true } },
				asset: { select: { organizationId: true } }
			}
		});
		await requireEquipmentWrite(parentItem.production, [parentItem.asset.organizationId]);
		requireOpenProduction(parentItem.production);
		const currentAccessories = await prisma.asset.findMany({
			where: { parentAssetId: assetId },
			select: { id: true }
		});
		const bookedAccessories = await prisma.productionItem.findMany({
			where: { productionId, sourceParentAssetId: assetId }
		});
		const currentIds = new Set(currentAccessories.map((asset) => asset.id));
		const bookedIds = new Set(bookedAccessories.map((item) => item.assetId));
		const toRemove = bookedAccessories.filter((item) => !currentIds.has(item.assetId));
		const toAdd = currentAccessories.filter((asset) => !bookedIds.has(asset.id));

		await prisma.$transaction([
			prisma.productionItem.deleteMany({ where: { id: { in: toRemove.map((item) => item.id) } } }),
			...(toAdd.length > 0
				? [
						prisma.productionItem.createMany({
							data: toAdd.map((asset) => ({
								productionId,
								assetId: asset.id,
								sourceBundleId: parentItem.sourceBundleId,
								sourceParentAssetId: assetId,
								status: parentItem.status,
								loanRequestId: parentItem.loanRequestId,
								freeOfCharge: parentItem.freeOfCharge
							})),
							skipDuplicates: true
						})
					]
				: [])
		]);
		await refreshProduction(productionId);
		return { added: toAdd.length, removed: toRemove.length };
	}
);

const removeBundleFromProductionSchema = v.object({
	productionId: v.string(),
	bundleId: v.string()
});

export const removeBundleFromProduction = command(
	removeBundleFromProductionSchema,
	async (data) => {
		const production = await prisma.production.findUniqueOrThrow({
			where: { id: data.productionId },
			select: { id: true, organizationId: true }
		});
		const owners = await prisma.productionItem.findMany({
			where: { productionId: data.productionId, sourceBundleId: data.bundleId },
			select: { asset: { select: { organizationId: true } } }
		});
		await requireEquipmentWrite(production, [
			...new Set(owners.map((item) => item.asset.organizationId))
		]);

		await prisma.productionItem.deleteMany({
			where: { productionId: data.productionId, sourceBundleId: data.bundleId }
		});
		await refreshProduction(data.productionId);
	}
);

const syncBundleSchema = v.object({
	productionId: v.string(),
	bundleId: v.string()
});

export const syncBundleInProduction = command(syncBundleSchema, async (data) => {
	const user = await requireAuth();

	const production = await prisma.production.findUniqueOrThrow({
		where: { id: data.productionId },
		include: { organization: { select: { id: true, name: true } } }
	});
	requireOpenProduction(production);

	const bundle = await kitWithInnerAssets(data.bundleId);

	const currentItems = await prisma.productionItem.findMany({
		where: { productionId: data.productionId, sourceBundleId: data.bundleId },
		include: { asset: { select: { organizationId: true } } }
	});
	const { asLender } = await requireEquipmentWrite(production, [
		...new Set([
			...bundle.assets.map((a) => a.organizationId),
			...currentItems.map((i) => i.asset.organizationId)
		])
	]);

	const currentItemAssetIds = new Set(currentItems.map((i) => i.assetId));
	const bundleAssetIds = new Set(bundle.assets.map((a) => a.id));

	const toRemove = currentItems.filter((i) => !bundleAssetIds.has(i.assetId));

	const allProductionItems = await prisma.productionItem.findMany({
		where: { productionId: data.productionId },
		select: { id: true, assetId: true, sourceBundleId: true }
	});
	const allProductionAssetIds = new Set(allProductionItems.map((i) => i.assetId));

	// Members that are booked here on their own move under the bundle rather
	// than staying listed twice — same rule as adding the bundle.
	const adoptable = allProductionItems.filter(
		(i) => bundleAssetIds.has(i.assetId) && adoptableSource(bundle, i.sourceBundleId)
	);

	let toAdd = bundle.assets.filter(
		(a) => !currentItemAssetIds.has(a.id) && !allProductionAssetIds.has(a.id)
	);

	let skippedConflicts = 0;
	if (production.startDate && production.endDate) {
		const start = production.startDate;
		const end = production.endDate;
		const conflictingItems = await prisma.productionItem.findMany({
			where: {
				assetId: { in: toAdd.map((a) => a.id) },
				productionId: { not: data.productionId },
				status: { in: ['PENDING', 'APPROVED', 'CHECKED_OUT'] },
				production: {
					AND: [
						{ startDate: { not: null } },
						{ endDate: { not: null } },
						{ startDate: { lte: end } },
						{ endDate: { gte: start } }
					]
				}
			},
			select: { assetId: true }
		});
		const conflictIds = new Set(conflictingItems.map((i) => i.assetId));
		skippedConflicts = conflictIds.size;
		toAdd = toAdd.filter((a) => !conflictIds.has(a.id));
	}

	await prisma.$transaction([
		...toRemove.map((item) => prisma.productionItem.delete({ where: { id: item.id } })),
		...toAdd.map((asset) => {
			const isCrossOrg = production.organizationId !== asset.organizationId && !asLender;
			return prisma.productionItem.create({
				data: {
					productionId: data.productionId,
					assetId: asset.id,
					sourceBundleId: data.bundleId,
					sourceParentAssetId: asset.parentAssetId,
					status: isCrossOrg ? 'DRAFT' : 'APPROVED'
				}
			});
		}),
		...(adoptable.length > 0
			? [
					prisma.productionItem.updateMany({
						where: { id: { in: adoptable.map((i) => i.id) } },
						data: { sourceBundleId: data.bundleId }
					})
				]
			: [])
	]);

	const ownAdded = toAdd.filter(
		(asset) => asLender || asset.organizationId === production.organizationId
	);
	if (ownAdded.length > 0) {
		await prisma.assetTransaction.createMany({
			data: ownAdded.map((asset) => ({
				assetId: asset.id,
				userId: user.id,
				productionId: data.productionId,
				action: 'ADDED_TO_PRODUCTION',
				data: {
					type: 'ADDED_TO_PRODUCTION',
					productionId: data.productionId,
					productionName: production.name,
					...(asLender ? { addedByLender: true as const } : {})
				} satisfies AddedToProductionData
			}))
		});
	}

	await refreshProduction(data.productionId);
	return {
		removed: toRemove.length,
		added: toAdd.length,
		adopted: adoptable.length,
		skippedConflicts
	};
});

// ── Crew ─────────────────────────────────────────────────────────────────────

const addCrewSchema = v.object({
	productionId: v.string(),
	userId: v.string(),
	role: v.optional(v.string())
});

export const addCrewMember = command(addCrewSchema, async (data) => {
	const production = await prisma.production.findUniqueOrThrow({
		where: { id: data.productionId },
		select: { name: true, startDate: true, endDate: true, organizationId: true, cancelledAt: true }
	});
	await requireOrgWrite(production.organizationId);
	requireOpenProduction(production);

	const member = await prisma.productionCrew.create({
		data,
		include: { user: { select: { id: true, name: true, email: true } } }
	});

	try {
		const { subject, html, text } = addedAsCrewEmail({
			name: member.user.name,
			productionName: production.name,
			role: member.role,
			startDate: production.startDate,
			endDate: production.endDate,
			url: `${appBaseUrl}/productions/${data.productionId}`
		});
		await sendMail({ to: member.user.email, subject, html, text });
	} catch (err) {
		console.error(`Failed to send added-as-crew email for production ${data.productionId}:`, err);
	}

	await refreshProduction(data.productionId);
	return member;
});

export const removeCrewMember = command(v.string(), async (id: string) => {
	const { production } = await prisma.productionCrew.findUniqueOrThrow({
		where: { id },
		select: { production: { select: { organizationId: true } } }
	});
	await requireOrgWrite(production.organizationId);

	const member = await prisma.productionCrew.delete({ where: { id } });
	await refreshProduction(member.productionId);
	return member;
});

export const getCalendarData = query(async () => {
	const user = await requireAuth();

	// Fetch all assets the user has access to, along with their production items
	// that have a start and end date
	const memberships = await prisma.orgMembership.findMany({
		where: { userId: user.id }
	});
	const orgIds = memberships.map((m) => m.organizationId);
	const canSee = await productionVisibility(user.id);

	// An accessory's availability is its parent's — it is booked and returned
	// with it, so a row per power cable is noise on a calendar.
	const assets = await prisma.asset.findMany({
		where: { organizationId: { in: orgIds }, parentAssetId: null, ...ACTIVE_ASSET_WHERE },
		include: {
			product: { include: { manufacturer: true } },
			organization: { select: ORG_SUMMARY_SELECT },
			bundle: { select: { id: true, template: { select: { name: true } } } },
			productionItems: {
				where: {
					status: { in: ['APPROVED', 'CHECKED_OUT', 'PENDING'] },
					production: {
						startDate: { not: null },
						endDate: { not: null }
					}
				},
				include: {
					production: {
						select: {
							id: true,
							name: true,
							startDate: true,
							endDate: true,
							showStartDate: true,
							showEndDate: true,
							organizationId: true,
							organization: { select: { name: true, shortName: true, color: true } }
						}
					}
				}
			}
		}
	});

	// A unit lent to another org's production is booked all the same, so the
	// booking stays — but someone outside that org gets a block with the org's
	// name on it and nothing else: no title, no setup/show split, nothing to open.
	return assets.map((asset) => ({
		...asset,
		productionItems: asset.productionItems.map(({ production, ...item }) => {
			const { organization, organizationId, ...rest } = production;
			return {
				...item,
				production: canSee({ id: production.id, organizationId })
					? { ...rest, orgColor: organization.color, restricted: false }
					: {
							...rest,
							name: orgLabel(organization),
							showStartDate: null,
							showEndDate: null,
							// The calendar paints a restricted booking neutral grey rather
							// than its owner's colour, so it can't pass for one of ours.
							orgColor: null,
							restricted: true
						}
			};
		})
	}));
});

export const getProductionsCalendar = query(async () => {
	const user = await requireAuth();
	return await prisma.production.findMany({
		where: {
			...(await productionReadWhere(user.id, undefined, { lent: true })),
			cancelledAt: null,
			startDate: { not: null },
			endDate: { not: null }
		},
		// Customer, venue and counts feed the calendar's hover card.
		include: {
			organization: { select: { name: true, shortName: true, color: true } },
			customer: { select: { companyName: true, contactPerson: true, soleProprietor: true } },
			address: { select: { line1: true, line2: true, postalCode: true, city: true } },
			_count: { select: { items: true, crew: true } }
		},
		orderBy: { startDate: 'asc' }
	});
});

export const getDashboardStats = query(async () => {
	const user = await requireAuth();
	const memberships = await prisma.orgMembership.findMany({ where: { userId: user.id } });
	const orgIds = memberships.map((m) => m.organizationId);
	// Lent ones too: a production another org runs with our equipment is one
	// our people have to prepare for, even if they only pack the cases.
	const productionScope = await productionReadWhere(user.id, undefined, { lent: true });
	const now = new Date();
	// Both conditions are an OR, so they go under an AND: spread side by side,
	// the second would replace the scope and count every production there is.
	const currentOrUpcoming: Prisma.ProductionWhereInput = {
		AND: [productionScope, { OR: [{ startDate: { gte: now } }, { endDate: { gte: now } }] }],
		cancelledAt: null,
		startDate: { not: null }
	};

	const [
		totalAssets,
		availableAssets,
		maintenanceAssets,
		brokenAssets,
		upcomingProductions,
		upcomingCount,
		bundleCount,
		overdueInspections
	] = await Promise.all([
		prisma.asset.count({ where: { organizationId: { in: orgIds }, ...ACTIVE_ASSET_WHERE } }),
		prisma.asset.count({ where: { organizationId: { in: orgIds }, status: 'AVAILABLE' } }),
		prisma.asset.count({ where: { organizationId: { in: orgIds }, status: 'MAINTENANCE' } }),
		prisma.asset.count({ where: { organizationId: { in: orgIds }, status: 'BROKEN' } }),
		// Running ones too: a production that started yesterday is the one
		// people are working on right now, not one to drop off the list.
		prisma.production.findMany({
			where: currentOrUpcoming,
			orderBy: { startDate: 'asc' },
			take: 6,
			select: {
				id: true,
				name: true,
				startDate: true,
				endDate: true,
				organizationId: true,
				organization: { select: { name: true, shortName: true } },
				_count: { select: { items: true, crew: true } }
			}
		}),
		prisma.production.count({ where: currentOrUpcoming }),
		prisma.assetBundle.count({ where: { template: { organizationId: { in: orgIds } } } }),
		prisma.asset.count({
			where: {
				organizationId: { in: orgIds },
				...ACTIVE_ASSET_WHERE,
				nextInspectionDue: { not: null, lt: now }
			}
		})
	]);

	return {
		totalAssets,
		assetsByStatus: {
			available: availableAssets,
			maintenance: maintenanceAssets,
			broken: brokenAssets
		},
		// The where clause already rules out a missing start date; this tells
		// the type so.
		// A production of an org the user isn't in can only be here because one
		// of theirs lends to it.
		upcomingProductions: upcomingProductions.flatMap((p) =>
			p.startDate
				? [{ ...p, startDate: p.startDate, onLoan: !orgIds.includes(p.organizationId) }]
				: []
		),
		upcomingCount,
		bundleCount,
		overdueInspections
	};
});
