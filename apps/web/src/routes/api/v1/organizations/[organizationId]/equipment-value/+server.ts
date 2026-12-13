import type { RequestHandler } from './$types';
import { apiJson, handleApi, requireApiUser } from '#lib/server/api.js';
import { equipmentValue } from '#lib/server/services/equipment-value.js';
import { toEquipmentValueRow } from '#lib/server/services/api-mappers.js';

export const GET: RequestHandler = ({ locals, params }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		// The MCP reads this list afresh for each page. The database has no implicit order.
		const rows = await equipmentValue(user.id, params.organizationId);
		rows.sort((a, b) => a.id.localeCompare(b.id));
		return apiJson('EquipmentValue', { rows: rows.map(toEquipmentValueRow) });
	});
