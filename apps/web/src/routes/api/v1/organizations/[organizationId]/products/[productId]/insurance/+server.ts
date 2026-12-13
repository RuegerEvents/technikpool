import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { apiJson, handleApi, requireApiUser } from '#lib/server/api.js';
import { parseApiBody } from '#lib/server/api-body.js';
import { productValueRow, setOrgProductInsured } from '#lib/server/services/equipment-value.js';
import { toEquipmentValueRow } from '#lib/server/services/api-mappers.js';

// EquipmentInsuranceRequest in openapi.yaml.
const bodySchema = v.strictObject({ insured: v.boolean() });

export const PUT: RequestHandler = ({ locals, params, request }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		const { insured } = await parseApiBody(request, bodySchema);
		const { organizationId, productId } = params;
		await setOrgProductInsured(user.id, { organizationId, productId, insured });
		const row = await productValueRow(user.id, organizationId, productId);
		return apiJson('EquipmentValueRow', toEquipmentValueRow(row));
	});
