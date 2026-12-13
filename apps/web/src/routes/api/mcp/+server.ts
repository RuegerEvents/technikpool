import type { RequestHandler } from './$types';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { buildMcpServer } from '#lib/server/mcp-server.js';
import { appBaseUrl } from '#lib/server/app-url.js';
import { MCP_PATH } from '#lib/server/mcp-resource.js';
import { version } from '../../../../../../package.json';

// The MCP endpoint (Streamable HTTP, stateless: a fresh server per request,
// JSON answers, no session to keep). Claude and other MCP clients sign in
// through the OAuth server in auth.ts; hooks.server.ts turns their token into
// locals.user. Without one the answer is a 401 naming where to sign in, which
// is how a client finds the authorization server in the first place.

function unauthorized() {
	const metadata = `${appBaseUrl.replace(/\/+$/, '')}/.well-known/oauth-protected-resource${MCP_PATH}`;
	return new Response(JSON.stringify({ error: 'unauthorized' }), {
		status: 401,
		headers: {
			'content-type': 'application/json',
			'www-authenticate': `Bearer resource_metadata="${metadata}"`
		}
	});
}

export const POST: RequestHandler = async ({ request, locals, fetch }) => {
	if (!locals.user) return unauthorized();
	const authorization = request.headers.get('authorization') ?? '';

	// The tools call /api/v1 with the same token, so every rule there applies.
	const server = buildMcpServer(async (method, path, body) => {
		const res = await fetch(path, {
			method,
			headers: {
				authorization,
				...(body !== undefined ? { 'content-type': 'application/json' } : {})
			},
			body: body !== undefined ? JSON.stringify(body) : undefined
		});
		const raw = await res.text();
		let parsed: unknown = raw;
		try {
			parsed = JSON.parse(raw);
		} catch {
			// A non-JSON answer (a PDF, a CSV) goes back as text.
		}
		return { status: res.status, body: parsed };
	}, version);

	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});
	await server.connect(transport);
	return transport.handleRequest(request);
};

// Stateless: no server-sent event stream to open, no session to end.
const notAllowed: RequestHandler = ({ locals }) =>
	locals.user
		? new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } })
		: unauthorized();
export const GET = notAllowed;
export const DELETE = notAllowed;
