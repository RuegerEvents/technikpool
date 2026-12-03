import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/auth.js', () => ({ prisma: {} }));

const { decideManufacturerControl } = await import('./manufacturer-control.ts');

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
