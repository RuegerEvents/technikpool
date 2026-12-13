import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { prisma } from '#lib/server/auth.js';
import { equipmentValue, insuranceList } from '#lib/server/services/equipment-value.js';
import {
	EXPORT_FORMATS,
	EXPORT_LISTS,
	insuranceTable,
	tableCsv,
	tablePdf,
	tableXlsx,
	valueTable,
	type ExportFormat,
	type ExportList
} from '#lib/server/equipment-value-export.js';
import { pdfResponse } from '#lib/server/pdf-response.js';

// The equipment value page's downloads: ?list=insurance|value&format=csv|xlsx|pdf.
// A plain GET with the session cookie, so the menu can simply link to it. Who
// may read the value page may download it (services/equipment-value.ts).
export const GET: RequestHandler = async ({ locals, params, url }) => {
	if (!locals.user) error(401, 'Sign in first');
	const list = url.searchParams.get('list') ?? 'insurance';
	const format = url.searchParams.get('format') ?? 'xlsx';
	if (!(EXPORT_LISTS as readonly string[]).includes(list)) error(400, 'Unknown list');
	if (!(EXPORT_FORMATS as readonly string[]).includes(format)) error(400, 'Unknown format');

	const org = await prisma.organization.findUnique({
		where: { id: params.id },
		select: { name: true, logoPath: true }
	});
	if (!org) error(404, 'Organization not found');

	const table =
		(list as ExportList) === 'insurance'
			? insuranceTable(org, await insuranceList(locals.user.id, params.id))
			: valueTable(org, await equipmentValue(locals.user.id, params.id));

	switch (format as ExportFormat) {
		case 'pdf':
			return pdfResponse(await tablePdf(table), `${table.filename}.pdf`);
		case 'csv':
			return download(tableCsv(table), 'text/csv; charset=utf-8', `${table.filename}.csv`);
		case 'xlsx':
			return download(
				await tableXlsx(table),
				'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
				`${table.filename}.xlsx`
			);
	}
};

function download(body: string | Uint8Array, type: string, filename: string) {
	const ascii = filename.normalize('NFKD').replace(/[^\w.-]+/g, '-');
	return new Response(body as BodyInit, {
		headers: {
			'content-type': type,
			'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
			'cache-control': 'private, no-store'
		}
	});
}
