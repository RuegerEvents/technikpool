import type { RequestHandler } from './$types';
import { apiJson, handleApi, requireApiUser } from '#lib/server/api.js';
import { insuranceList } from '#lib/server/services/equipment-value.js';
import { toInsuredUnit } from '#lib/server/services/api-mappers.js';

export const GET: RequestHandler = ({ locals, params }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		const units = await insuranceList(user.id, params.organizationId);
		return apiJson('InsuranceList', { units: units.map(toInsuredUnit) });
	});
