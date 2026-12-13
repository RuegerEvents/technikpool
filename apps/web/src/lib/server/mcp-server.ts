import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Schemas } from './api';
import { failure, pageInputs, readResult, text } from './mcp-results';
import { openApiSpec, type OpenApiOperation } from './openapi-spec';

// Technikpool's MCP server: a few tools for what an assistant does often, plus
// two that open the whole REST API — `api_reference` reads the OpenAPI spec,
// `api_request` calls any /api/v1 endpoint. So an endpoint built for the
// scanner or the web is usable here the day it ships, with no tool of its own.
//
// Every call goes through /api/v1 as the signed-in user (see the route), so
// the tools can never do more than that user may on the web.

export type ApiCall = (
	method: string,
	path: string,
	body?: unknown
) => Promise<{ status: number; body: unknown }>;

const INSTRUCTIONS = `Technikpool is an equipment and asset management app for event technology: organizations own units (Geräte) of catalog products, kits (bundles), locations, productions (events) with booked equipment, offers and invoices.

You act as the signed-in user, with exactly their rights; a 403 is final. Start with whoami for the user's organizations and roles. For anything without its own tool, find the endpoint with api_reference and call it with api_request.

Large lists have mcpPage.total and mcpPage.nextCursor. Repeat the same tool with that cursor argument until mcpPage.nextCursor is null. Bare arrays become { items, mcpPage }. For api_request, finish these pages before using any REST nextCursor in the path.

Writes change real data that others see and that is logged. Before writing, tell the user what will change and get their confirmation; for many items, show the list first. Prices are net EUR per unit (today's new price, used as the insured new value).`;

async function answer(
	call: ReturnType<ApiCall>,
	read?: (body: unknown) => ReturnType<typeof text>
) {
	const { status, body } = await call;
	if (status >= 400) return { ...text({ status, ...(body as object) }), isError: true };
	return read ? read(body) : text(body, true);
}

// ── api_reference ────────────────────────────────────────────────────────────

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

function operations() {
	return Object.entries(openApiSpec.paths)
		.filter(([path]) => path.startsWith('/api/v1/'))
		.flatMap(([path, item]) =>
			METHODS.filter((m) => item[m]).map((m) => ({ method: m.toUpperCase(), path, op: item[m] }))
		);
}

/** Inlines `$ref`s so one answer carries the shapes it names, without looping on recursive schemas. */
function resolveRefs(value: unknown, seen: string[] = []): unknown {
	if (Array.isArray(value)) return value.map((v) => resolveRefs(v, seen));
	if (!value || typeof value !== 'object') return value;
	const ref = (value as { $ref?: unknown }).$ref;
	if (typeof ref === 'string') {
		const name = ref.split('/').at(-1)!;
		if (seen.includes(name) || seen.length > 6) return { $ref: name };
		const target = ref.startsWith('#/components/schemas/')
			? openApiSpec.components.schemas[name]
			: ref
					.slice(2)
					.split('/')
					.reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], openApiSpec);
		return resolveRefs(target, [...seen, name]);
	}
	return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRefs(v, seen)]));
}

function reference(query?: string, operationId?: string) {
	const all = operations();
	if (operationId) {
		const hit = all.find((o) => o.op.operationId === operationId);
		if (!hit) return `No operation "${operationId}". Search with a query first.`;
		const op: OpenApiOperation = hit.op;
		return {
			method: hit.method,
			path: hit.path,
			summary: op.summary,
			description: op.description,
			parameters: resolveRefs(op.parameters),
			requestBody: resolveRefs(op.requestBody),
			responses: resolveRefs(op.responses)
		};
	}
	const words = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) {
		return {
			hint: 'Search with a query (e.g. "stocktake", "production handout", "price"), then fetch one operationId for its parameters and schemas.',
			tags: (openApiSpec.tags ?? []).map((t) => ({
				tag: t.name,
				operations: all.filter((o) => o.op.tags?.includes(t.name)).length,
				about: t.description?.split('\n')[0]
			}))
		};
	}
	const matches = all.filter((o) => {
		const hay =
			`${o.method} ${o.path} ${o.op.operationId} ${o.op.summary} ${o.op.tags?.join(' ')} ${o.op.description ?? ''}`.toLowerCase();
		return words.every((w) => hay.includes(w));
	});
	if (matches.length === 0) return `Nothing matches "${query}". Try fewer or other words.`;
	return matches
		.map((o) => `${o.method} ${o.path} — ${o.op.summary ?? ''} (${o.op.operationId})`)
		.join('\n');
}

// ── server ───────────────────────────────────────────────────────────────────

export function buildMcpServer(call: ApiCall, version: string) {
	const server = new McpServer(
		{ name: 'technikpool', title: 'Technikpool', version },
		{ instructions: INSTRUCTIONS }
	);

	server.registerTool(
		'whoami',
		{
			title: 'Who am I',
			description:
				"The signed-in user, whether they are a system admin, and their organizations with each one's id and their role there (DEVICE_VIEWER < VIEWER < MEMBER < ADMIN < OWNER).",
			inputSchema: pageInputs,
			annotations: { readOnlyHint: true }
		},
		(page) => answer(call('GET', '/api/v1/me'), (body) => readResult(body, 'whoami', page))
	);

	server.registerTool(
		'search_inventory',
		{
			title: 'Search inventory',
			description:
				"Products the user's organizations hold, with unit counts, matched by name, caption, manufacturer or cable ends. For single units use api_request on GET /api/v1/assets.",
			inputSchema: {
				q: z.string().describe('Search text, e.g. "SM58" or "Schuko 10m"'),
				organizationId: z.string().optional(),
				...pageInputs
			},
			annotations: { readOnlyHint: true }
		},
		({ q, organizationId, ...page }) => {
			const params = new URLSearchParams({ q });
			if (organizationId) params.set('organizationId', organizationId);
			const path = `/api/v1/inventory/products?${params}`;
			return answer(call('GET', path), (body) => readResult(body, path, page));
		}
	);

	server.registerTool(
		'get_equipment_value',
		{
			title: 'Equipment value',
			description:
				'One row per product the organization holds: units, net purchase price, value, and whether it is insured. Use missingPriceOnly for products with no net price (price null, excluding zero). VIEWER or above.',
			inputSchema: {
				organizationId: z.string(),
				missingPriceOnly: z.boolean().optional(),
				...pageInputs
			},
			annotations: { readOnlyHint: true }
		},
		({ organizationId, missingPriceOnly = false, ...page }) => {
			const path = `/api/v1/organizations/${encodeURIComponent(organizationId)}/equipment-value`;
			return answer(call('GET', path), (body) => {
				const { rows } = body as Schemas['EquipmentValue'];
				const filtered = missingPriceOnly ? rows.filter((row) => row.price === null) : rows;
				return readResult({ rows: filtered }, `${path}:${missingPriceOnly}`, page);
			});
		}
	);

	server.registerTool(
		'set_product_price',
		{
			title: 'Set product price',
			description:
				"Sets (or with null clears) the organization's net purchase price in EUR for one unit of a product. ADMIN or above. Confirm with the user first.",
			inputSchema: {
				organizationId: z.string(),
				productId: z.string(),
				netPurchasePrice: z.number().min(0).nullable()
			},
			annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true }
		},
		({ organizationId, productId, netPurchasePrice }) =>
			answer(
				call(
					'PUT',
					`/api/v1/organizations/${encodeURIComponent(organizationId)}/products/${encodeURIComponent(productId)}/price`,
					{ netPurchasePrice }
				)
			)
	);

	server.registerTool(
		'api_reference',
		{
			title: 'API reference',
			description:
				"Looks up the Technikpool REST API (/api/v1). No arguments: the areas. query: matching operations, one per line. operationId: that operation's parameters, request body and responses.",
			inputSchema: {
				query: z.string().optional(),
				operationId: z.string().optional()
			},
			annotations: { readOnlyHint: true }
		},
		({ query, operationId }) => text(reference(query, operationId))
	);

	server.registerTool(
		'api_request',
		{
			title: 'API request',
			description:
				'Calls any /api/v1 endpoint as the user. Look it up with api_reference first. GET reads; POST, PUT, PATCH and DELETE change data — confirm with the user before those.',
			inputSchema: {
				method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
				path: z
					.string()
					.regex(/^\/api\/v1\//, 'Must start with /api/v1/')
					.describe('Path with query string, e.g. /api/v1/assets?q=SM58'),
				body: z.unknown().optional().describe('JSON body for POST, PUT and PATCH'),
				...pageInputs
			},
			annotations: { readOnlyHint: false, destructiveHint: true }
		},
		({ method, path, body, ...page }) => {
			if (method === 'GET') {
				return answer(call(method, path, body), (result) => readResult(result, path, page));
			}
			if (page.cursor !== undefined || page.limit !== undefined)
				return failure('MCP pagination is only available for GET.');
			return answer(call(method, path, body));
		}
	);

	return server;
}
