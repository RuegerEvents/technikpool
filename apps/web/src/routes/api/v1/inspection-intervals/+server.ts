import type { RequestHandler } from './$types';
import { apiError, ApiResponse, handleApi, requireApiUser, type Schemas } from '#lib/server/api.js';
import { setInspectionIntervals } from '#lib/server/services/inspections.js';

// InspectionIntervalRequest in openapi.yaml: the web's "Change interval" for a selection of units.
export const POST: RequestHandler = ({ locals, request }) =>
	handleApi(async () => {
		const user = requireApiUser(locals);
		const body = (await request.json().catch(() => null)) as Partial<
			Schemas['InspectionIntervalRequest']
		> | null;
		const assetIds = Array.isArray(body?.assetIds)
			? body.assetIds.filter((id): id is string => typeof id === 'string' && id !== '')
			: [];
		const months = body?.intervalMonths;
		if (
			assetIds.length === 0 ||
			assetIds.length !== body?.assetIds?.length ||
			!(months === null || typeof months === 'number') ||
			(body?.typeId !== undefined && typeof body.typeId !== 'string')
		) {
			throw new ApiResponse(
				apiError(
					400,
					'invalid_request',
					'assetIds (asset ids) and intervalMonths (months, or null) are required.'
				)
			);
		}

		const { updated, unchanged } = await setInspectionIntervals(user.id, {
			assetIds,
			typeId: body?.typeId,
			intervalMonths: months
		});
		const response: Schemas['InspectionIntervalsSet'] = { updated, unchanged };
		return Response.json(response);
	});
