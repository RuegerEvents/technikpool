import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it, vi } from 'vitest';
import { buildMcpServer, type ApiCall } from './mcp-server';

// Each HTTP call really does get a fresh server. Pass the cursor through the
// SDK and tool schema, with no shared transport or in-memory page cache.
async function invoke(call: ApiCall, name: string, args: Record<string, unknown> = {}) {
	const server = buildMcpServer(call, 'test');
	const client = new Client({ name: 'test', version: '1' });
	const [local, remote] = InMemoryTransport.createLinkedPair();
	try {
		await server.connect(remote);
		await client.connect(local);
		const result = await client.callTool({ name, arguments: args });
		const [part] = result.content as { type: string; text: string }[];
		expect(part.type).toBe('text');
		expect(part.text.length).toBeLessThanOrEqual(60_000);
		return { failed: !!result.isError, text: part.text };
	} finally {
		await client.close();
		await server.close();
	}
}

const ok =
	(body: unknown): ApiCall =>
	async () => ({ status: 200, body });
const equipment = 'get_equipment_value';
const org = { organizationId: 'org1' };

describe('Technikpool MCP pagination', () => {
	it('returns all 245 products in order, even when the response is larger than 60,000 characters', async () => {
		const rows = Array.from({ length: 245 }, (_, i) => ({
			productId: String(i),
			name: '🎤"'.repeat(100),
			price: i % 3 === 0 ? null : i
		}));
		const call = vi.fn(ok({ rows }));
		const collected = [];
		let cursor: string | null = null;
		do {
			const result = await invoke(call, equipment, { ...org, ...(cursor && { cursor }) });
			expect(result.failed).toBe(false);
			const page = JSON.parse(result.text);
			expect(page.mcpPage.total).toBe(245);
			expect(page.rows.length).toBeGreaterThan(0);
			collected.push(...page.rows);
			cursor = page.mcpPage.nextCursor;
			expect(collected.length).toBeLessThanOrEqual(rows.length);
		} while (cursor);
		expect(collected).toEqual(rows);
		expect(call).toHaveBeenCalledTimes(3);
		expect(call).toHaveBeenCalledWith('GET', '/api/v1/organizations/org1/equipment-value');
	});

	it('filters before paging and keeps zero distinct from a missing price', async () => {
		const rows = [0, null, 25, null].map((price, i) => ({ productId: String(i), price }));
		const args = { ...org, missingPriceOnly: true, limit: 1 };
		const first = JSON.parse((await invoke(ok({ rows }), equipment, args)).text);
		expect(first.rows).toEqual([rows[1]]);
		expect(first.mcpPage.total).toBe(2);
		const cursor = first.mcpPage.nextCursor;
		const last = await invoke(ok({ rows }), equipment, { ...args, cursor });
		expect(JSON.parse(last.text)).toEqual({
			rows: [rows[3]],
			mcpPage: { total: 2, nextCursor: null }
		});
		expect((await invoke(ok({ rows }), equipment, { ...org, cursor })).failed).toBe(true);
		expect(JSON.parse((await invoke(ok({ rows: [rows[0]] }), equipment, args)).text).rows).toEqual(
			[]
		);
	});

	it('keeps short lists compatible and shrinks pages around long inventory records', async () => {
		const items = [{ name: 'x'.repeat(31000) }, { name: 'y'.repeat(31000) }];
		const search = (data: unknown[], cursor?: string) =>
			invoke(ok(data), 'search_inventory', { q: 'a', cursor });
		expect(JSON.parse((await search([items[0]])).text)).toEqual([items[0]]);
		const first = JSON.parse((await search(items)).text);
		expect(first.items).toEqual([items[0]]);
		const cursor = first.mcpPage.nextCursor;
		expect(JSON.parse((await search(items, cursor)).text).items).toEqual([items[1]]);
		expect((await search(items.toReversed(), cursor)).failed).toBe(true);
		expect((await search(items, 'nonsense')).failed).toBe(true);
	});

	it('keeps the REST cursor separate and preserves other fields', async () => {
		const body = { items: [1, 2], nextCursor: 'rest' };
		const args = { method: 'GET', path: '/api/v1/assets?limit=2', limit: 1 };
		const first = JSON.parse((await invoke(ok(body), 'api_request', args)).text);
		expect(first.nextCursor).toBe('rest');
		const last = await invoke(ok(body), 'api_request', {
			...args,
			cursor: first.mcpPage.nextCursor
		});
		expect(JSON.parse(last.text)).toEqual({
			items: [2],
			nextCursor: 'rest',
			mcpPage: { total: 2, nextCursor: null }
		});
	});

	it('returns the original permission error and rejects pagination on writes before calling the API', async () => {
		const denied = await invoke(
			async () => ({ status: 403, body: { error: 'forbidden' } }),
			equipment,
			{ ...org, cursor: 'old' }
		);
		expect(denied.failed).toBe(true);
		expect(JSON.parse(denied.text).status).toBe(403);
		const call = vi.fn(ok({}));
		const result = await invoke(call, 'api_request', {
			method: 'POST',
			path: '/api/v1/assets',
			cursor: 'old'
		});
		expect(result.failed).toBe(true);
		expect(call).not.toHaveBeenCalled();
	});

	it('reports a single oversized item instead of returning broken JSON', async () => {
		const result = await invoke(ok({ units: [{ name: 'x'.repeat(60000) }] }), 'api_request', {
			method: 'GET',
			path: '/api/v1/organizations/org1/insurance-list'
		});
		expect(result.failed).toBe(true);
		expect(JSON.parse(result.text).error).toMatch(/single record/);
	});
});
