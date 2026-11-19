import type { RequestHandler } from './$types';
import { error, isHttpError } from '@sveltejs/kit';
import { prisma } from '#lib/server/auth.js';
import { getObject } from '#lib/server/storage.js';
import { requireOrgInventory } from '#lib/server/services/access.js';
import { generateBillingPdf } from '#lib/server/billing-pdf.js';
import { organizationFromSnapshot } from '#lib/org-snapshot.js';
import {
	citedRentalTerms,
	documentRentalTermsVersionId
} from '#lib/server/services/rental-terms.js';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	if (!locals.user) error(401, 'Unauthorized');
	const document =
		params.kind === 'offers'
			? await prisma.offer.findUnique({
					where: { id: params.id },
					include: { items: { orderBy: { createdAt: 'asc' } } }
				})
			: params.kind === 'invoices'
				? await prisma.invoice.findUnique({
						where: { id: params.id },
						include: { items: { orderBy: { createdAt: 'asc' } } }
					})
				: null;
	if (!document) error(404, 'Document not found');
	// Same rung as the pages that link here — see `billingOrgIds` in offers.remote.ts.
	// A lender's issued document is also the borrowing org's to read: it is what
	// the equipment costs them (see `productionDocumentWhere`).
	const issued = 'sentAt' in document ? !!document.sentAt : !!document.finalizedAt;
	if (document.recipientOrganizationId && issued) {
		try {
			await requireOrgInventory(document.organizationId, 'billing_manage_forbidden');
		} catch {
			await requireOrgInventory(document.recipientOrganizationId, 'billing_manage_forbidden');
		}
	} else {
		await requireOrgInventory(document.organizationId, 'billing_manage_forbidden');
	}
	// `?signature=1` on an offer: the same offer with a line for the customer
	// to sign the order on. A finalized one is rendered again from what it
	// froze on finalizing (texts, org snapshot, rental terms) rather than
	// stamped onto the archive, which stays the offer as it was issued.
	const signature = params.kind === 'offers' && url.searchParams.get('signature') === '1';
	let bytes: Uint8Array;
	if (document.pdfPath && !signature) bytes = (await getObject(document.pdfPath)).bytes;
	else {
		try {
			// Draft previews render from the document's org snapshot too — the
			// preview must show exactly what finalizing would archive.
			const kind = params.kind === 'offers' ? 'offer' : 'invoice';
			const rentalTermsVersionId = await documentRentalTermsVersionId(kind, {
				...document,
				// Archived means finalized: its rental terms are the ones it froze.
				issued: !!document.pdfPath
			});
			bytes = await generateBillingPdf(
				kind,
				{
					...document,
					organization: organizationFromSnapshot(document),
					rentalTerms: await citedRentalTerms(rentalTermsVersionId)
				},
				{ draft: !document.pdfPath, acceptanceSignature: signature }
			);
		} catch (cause) {
			// The document pages list what is missing before linking here, so this
			// is the backstop: pass the renderer's own answer through (a 400 naming
			// the missing fields) rather than flattening it to an anonymous 422.
			if (isHttpError(cause)) throw cause;
			error(500, cause instanceof Error ? cause.message : 'PDF cannot be generated');
		}
	}
	// A draft saved from the viewer must not pass for the issued document.
	const draftSuffix = document.pdfPath ? '' : '_Entwurf';
	const filename =
		params.kind === 'invoices'
			? `Rechnung-${document.number}${draftSuffix}.pdf`
			: signature
				? `Angebot-${document.number}-zur-Unterschrift${draftSuffix}.pdf`
				: `Angebot-${document.number}${draftSuffix}.pdf`;
	return new Response(bytes as BodyInit, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `inline; filename="${filename}"`,
			'cache-control':
				document.pdfPath && !signature
					? 'private, immutable, max-age=31536000'
					: 'private, no-store'
		}
	});
};
