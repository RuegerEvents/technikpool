import { describe, expect, it, vi } from 'vitest';

const prisma = {
	asset: { findMany: vi.fn() },
	product: { findMany: vi.fn() },
	organization: { findMany: vi.fn() }
};
vi.mock('#lib/server/auth.js', () => ({ prisma }));

const { decideManufacturerControl, manufacturerControls } =
	await import('./manufacturer-control.ts');

const names: Record<string, string> = { org_a: 'Org A', org_b: 'Org B', org_c: 'Org C' };
const orgNames = async (ids: string[]) => ids.map((id) => names[id] ?? id);

const creator = { id: 'usr_1', systemAdmin: false, managed: ['org_a'] };
const unused = { unitOrgIds: [], unownedProducts: [] };

describe('decideManufacturerControl', () => {
	it('lets a system admin rename anything, creator or not', async () => {
		const admin = { id: 'usr_admin', systemAdmin: true, managed: [] };
		const use = { unitOrgIds: ['org_b'], unownedProducts: [{ name: 'X', createdById: 'usr_2' }] };
		expect(await decideManufacturerControl(admin, { createdById: null }, use, orgNames)).toEqual({
			allowed: true
		});
	});

	it('leaves manufacturers older than the column to system admins', async () => {
		expect(
			await decideManufacturerControl(creator, { createdById: null }, unused, orgNames)
		).toEqual({ allowed: false, reason: 'not_creator' });
	});

	it('refuses someone who did not add it', async () => {
		expect(
			await decideManufacturerControl(creator, { createdById: 'usr_2' }, unused, orgNames)
		).toEqual({ allowed: false, reason: 'not_creator' });
	});

	it('lets the creator rename one nobody uses yet', async () => {
		expect(
			await decideManufacturerControl(creator, { createdById: 'usr_1' }, unused, orgNames)
		).toEqual({ allowed: true });
	});

	it('lets the creator rename one only their own orgs hold units of', async () => {
		const use = {
			unitOrgIds: ['org_a', 'org_a'],
			unownedProducts: [{ name: 'Spare', createdById: 'usr_1' }]
		};
		expect(
			await decideManufacturerControl(creator, { createdById: 'usr_1' }, use, orgNames)
		).toEqual({ allowed: true });
	});

	it('refuses once another org holds units, and names it once', async () => {
		const use = { unitOrgIds: ['org_a', 'org_b', 'org_c', 'org_b'], unownedProducts: [] };
		expect(
			await decideManufacturerControl(creator, { createdById: 'usr_1' }, use, orgNames)
		).toEqual({ allowed: false, reason: 'foreign_units', orgNames: 'Org B, Org C' });
	});

	it('counts an org the creator is only a member of as foreign', async () => {
		const member = { ...creator, managed: [] };
		const use = { unitOrgIds: ['org_a'], unownedProducts: [] };
		expect(
			await decideManufacturerControl(member, { createdById: 'usr_1' }, use, orgNames)
		).toEqual({ allowed: false, reason: 'foreign_units', orgNames: 'Org A' });
	});

	it('refuses while someone else has an unowned product filed under it', async () => {
		const use = {
			unitOrgIds: [],
			unownedProducts: [
				{ name: 'Mine', createdById: 'usr_1' },
				{ name: 'Theirs', createdById: 'usr_2' },
				{ name: 'Old', createdById: null }
			]
		};
		expect(
			await decideManufacturerControl(creator, { createdById: 'usr_1' }, use, orgNames)
		).toEqual({ allowed: false, reason: 'foreign_products', productNames: 'Theirs, Old' });
	});
});

describe('manufacturerControls', () => {
	it('answers for many manufacturers in a fixed number of queries', async () => {
		prisma.asset.findMany.mockReset().mockResolvedValue([
			{ organizationId: 'org_a', product: { manufacturerId: 'mf_mine' } },
			{ organizationId: 'org_b', product: { manufacturerId: 'mf_shared' } }
		]);
		prisma.product.findMany
			.mockReset()
			.mockResolvedValue([{ manufacturerId: 'mf_taken', name: 'Theirs', createdById: 'usr_2' }]);
		prisma.organization.findMany.mockReset().mockResolvedValue([{ id: 'org_b', name: 'Org B' }]);

		const own = Array.from({ length: 50 }, (_, i) => ({ id: `mf_${i}`, createdById: 'usr_1' }));
		const controls = await manufacturerControls(creator, [
			...own,
			{ id: 'mf_mine', createdById: 'usr_1' },
			{ id: 'mf_shared', createdById: 'usr_1' },
			{ id: 'mf_taken', createdById: 'usr_1' },
			{ id: 'mf_other', createdById: 'usr_2' },
			{ id: 'mf_old', createdById: null }
		]);

		expect(prisma.asset.findMany).toHaveBeenCalledTimes(1);
		expect(prisma.product.findMany).toHaveBeenCalledTimes(1);
		expect(prisma.organization.findMany).toHaveBeenCalledTimes(1);
		expect(controls.get('mf_0')).toEqual({ allowed: true });
		expect(controls.get('mf_mine')).toEqual({ allowed: true });
		expect(controls.get('mf_shared')).toEqual({
			allowed: false,
			reason: 'foreign_units',
			orgNames: 'Org B'
		});
		expect(controls.get('mf_taken')).toEqual({
			allowed: false,
			reason: 'foreign_products',
			productNames: 'Theirs'
		});
		expect(controls.get('mf_other')).toEqual({ allowed: false, reason: 'not_creator' });
		expect(controls.get('mf_old')).toEqual({ allowed: false, reason: 'not_creator' });
	});

	it('asks the database nothing when the user created none of them', async () => {
		prisma.asset.findMany.mockReset();
		prisma.product.findMany.mockReset();
		const controls = await manufacturerControls(creator, [{ id: 'mf_x', createdById: 'usr_2' }]);
		expect(controls.get('mf_x')).toEqual({ allowed: false, reason: 'not_creator' });
		expect(prisma.asset.findMany).not.toHaveBeenCalled();
		expect(prisma.product.findMany).not.toHaveBeenCalled();
	});
});
