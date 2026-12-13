import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { apiJson, handleApi, requireApiUser } from '#lib/server/api.js';
import { parseApiBody } from '#lib/server/api-body.js';
import { productValueRow, setOrgProductPrice } from '#lib/server/services/equipment-value.js';
import { toEquipmentValueRow } from '#lib/server/services/api-mappers.js';

// EquipmentPriceRequest in openapi.yaml.
const bodySchema = v.strictObject({
	netPurchasePrice: v.nullable(v.pipe(v.number(), v.finite(), v.minValue(0)))
});

export const PUT: RequestHandler = ({ locals, params, request }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		const { netPurchasePrice } = await parseApiBody(request, bodySchema);
		const { organizationId, productId } = params;
		await setOrgProductPrice(user.id, { organizationId, productId, netPurchasePrice });
		const row = await productValueRow(user.id, organizationId, productId);
		return apiJson('EquipmentValueRow', toEquipmentValueRow(row));
	});
