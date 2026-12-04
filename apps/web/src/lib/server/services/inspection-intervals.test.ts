import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const prisma = {
	inspectionType: { findUnique: vi.fn() },
	asset: { findMany: vi.fn() },
	$transaction: vi.fn()
};
const requireOrgInventory = vi.fn();
vi.mock('../auth', () => ({ prisma }));
vi.mock('#lib/server/auth.js', () => ({ prisma }));
vi.mock('#lib/server/services/access.js', () => ({
	requireOrgInventory,
	isSystemAdmin: vi.fn(),
	writableOrgIds: vi.fn()
}));

const { setInspectionIntervals } = await import('./inspections');

async function refusal(promise: Promise<unknown>) {
	try {
		await promise;
	} catch (err) {
		if (isHttpError(err)) return [err.status, (err.body as { code?: string }).code];
		throw err;
	}
	return 'no refusal';
}

beforeEach(() => {
	vi.clearAllMocks();
	prisma.inspectionType.findUnique.mockImplementation(({ where }) =>
		where.id === 'inst_electrical' || where.id === 'inst_visual' ? { id: where.id } : null
	);
	prisma.asset.findMany.mockResolvedValue([
		{ id: 'a1', organizationId: 'org_a' },
		{ id: 'a2', organizationId: 'org_a' },
		{ id: 'a3', organizationId: 'org_b' }
	]);
	prisma.$transaction.mockResolvedValue(['a1']);
});

describe('setInspectionIntervals', () => {
	it.each([0, 121, 2.5, Number.NaN])(
		'refuses %s months before touching any unit',
		async (months) => {
			expect(
				await refusal(setInspectionIntervals('usr', { assetIds: ['a1'], intervalMonths: months }))
			).toEqual([400, 'inspection_interval_invalid']);
			expect(prisma.asset.findMany).not.toHaveBeenCalled();
		}
	);

	it('refuses a type that does not exist', async () => {
		expect(
			await refusal(
				setInspectionIntervals('usr', { assetIds: ['a1'], typeId: 'inst_x', intervalMonths: 6 })
			)
		).toEqual([404, 'inspection_type_not_found']);
	});

	it('answers 404 when no active unit is left', async () => {
		prisma.asset.findMany.mockResolvedValue([]);
		expect(
			await refusal(setInspectionIntervals('usr', { assetIds: ['gone'], intervalMonths: 6 }))
		).toEqual([404, 'assets_not_found']);
	});

	it('asks for ADMIN+ once per organization and changes nothing when one refuses', async () => {
		requireOrgInventory.mockImplementation(async (orgId: string) => {
			if (orgId === 'org_b') throw Object.assign(new Error('no'), { status: 403 });
		});
		await expect(
			setInspectionIntervals('usr', { assetIds: ['a1', 'a2', 'a3'], intervalMonths: 6 })
		).rejects.toThrow();
		expect(requireOrgInventory.mock.calls.map((c) => c[0])).toEqual(['org_a', 'org_b']);
		expect(prisma.$transaction).not.toHaveBeenCalled();
	});

	it('counts what changed and what already had the interval, electrical by default', async () => {
		requireOrgInventory.mockResolvedValue(undefined);
		expect(
			await setInspectionIntervals('usr', { assetIds: ['a1', 'a2', 'a3'], intervalMonths: null })
		).toEqual({
			ids: ['a1'],
			updated: 1,
			unchanged: 2
		});
		expect(prisma.inspectionType.findUnique).toHaveBeenCalledWith({
			where: { id: 'inst_electrical' }
		});
	});
});
