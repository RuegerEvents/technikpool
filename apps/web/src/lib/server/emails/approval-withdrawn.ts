import { escapeHtml, renderButton, renderEmailLayout } from './layout';

type ProductCount = { productName: string; count: number };

/**
 * To the borrowing org's OWNER/ADMIN members: a lender took back units it had
 * approved for their production. Unlike a cancellation the reason goes along,
 * since it is the lender's own, given to the borrower.
 */
export function approvalWithdrawnEmail(opts: {
	name?: string | null;
	ownerOrgName: string;
	productionName: string;
	withdrawn: ProductCount[];
	reason: string;
	url: string;
}) {
	const greeting = opts.name ? `Hallo ${opts.name},` : 'Hallo,';
	const count = opts.withdrawn.reduce((sum, line) => sum + line.count, 0);
	const units = count === 1 ? '1 Gerät' : `${count} Geräte`;
	const org = escapeHtml(opts.ownerOrgName);
	const production = escapeHtml(opts.productionName);
	const items = opts.withdrawn
		.map((line) => `<li>${line.count}× ${escapeHtml(line.productName)}</li>`)
		.join('');

	const html = renderEmailLayout({
		preheader: `${opts.ownerOrgName} hat die Zusage für ${units} zurückgezogen.`,
		bodyHtml: `
			<p style="margin:0 0 16px">${escapeHtml(greeting)}</p>
			<p style="margin:0 0 16px">
				<strong>${org}</strong> hat die Zusage für ${units} für die Produktion
				<strong>${production}</strong> zurückgezogen. Sie stehen euch nicht mehr zur Verfügung.
			</p>
			<ul style="margin:0 0 16px;padding-left:20px">${items}</ul>
			<p style="margin:0 0 16px;white-space:pre-line">Grund: ${escapeHtml(opts.reason)}</p>
			${renderButton('Produktion ansehen', opts.url)}
		`
	});

	const text = [
		greeting,
		'',
		`${opts.ownerOrgName} hat die Zusage für ${units} für die Produktion "${opts.productionName}" zurückgezogen. Sie stehen euch nicht mehr zur Verfügung.`,
		'',
		...opts.withdrawn.map((line) => `  • ${line.count}× ${line.productName}`),
		'',
		`Grund: ${opts.reason}`,
		'',
		opts.url
	].join('\n');

	return {
		subject: `Technikpool: Zusage für "${opts.productionName}" zurückgezogen`,
		html,
		text
	};
}
