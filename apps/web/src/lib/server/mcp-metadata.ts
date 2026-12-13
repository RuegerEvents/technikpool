import {
	oauthProviderAuthServerMetadata,
	oauthProviderOpenIdConfigMetadata
} from '@better-auth/oauth-provider';
import { auth } from './auth';
import { MCP_SCOPES, mcpResourceUrl } from './mcp-resource';

// The discovery documents an MCP client reads before it can sign in: the
// protected resource (RFC 9728) names the authorization server, whose own
// metadata (RFC 8414 / OpenID) lists its endpoints. Served at the root
// /.well-known paths — in each spec's path-suffixed form and the bare one,
// since clients try both — by the routes under src/routes/.well-known.

const CORS = { 'access-control-allow-origin': '*' };

export async function protectedResourceMetadata() {
	const context = await auth.$context;
	return Response.json(
		{
			resource: mcpResourceUrl(),
			resource_name: 'Technikpool',
			authorization_servers: [context.baseURL],
			scopes_supported: MCP_SCOPES.filter((s) => s !== 'openid'),
			bearer_methods_supported: ['header']
		},
		{ headers: CORS }
	);
}

export const authServerMetadata = (request: Request) =>
	oauthProviderAuthServerMetadata(auth, { headers: CORS })(request);

export const openIdConfiguration = (request: Request) =>
	oauthProviderOpenIdConfigMetadata(auth, { headers: CORS })(request);
