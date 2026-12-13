import { appBaseUrl } from './app-url';

// The MCP endpoint as an OAuth protected resource (RFC 9728). Its URL is the
// `resource` an MCP client asks a token for, and the `aud` of every token the
// endpoint accepts. Kept apart from auth.ts so the route and the hook can import
// it without the whole auth module.

export const MCP_PATH = '/api/mcp';

/** `openid` for the user's id, `offline_access` so a client can refresh instead of signing in again. */
export const MCP_SCOPES = ['openid', 'profile', 'email', 'offline_access'] as const;

export function mcpResourceUrl() {
	return `${appBaseUrl.replace(/\/+$/, '')}${MCP_PATH}`;
}
