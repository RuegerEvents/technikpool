import { createAuthMiddleware } from 'better-auth/api';

// Desktop MCP clients (T3 Code, Cursor, Claude Code …) register themselves by
// RFC 7591 with a callback on the loopback interface, http://127.0.0.1:<port>/…,
// and send no `application_type`: that field is OpenID Connect's, not OAuth's.
// @better-auth/oauth-provider takes the missing field as "web", and a web client
// may not redirect to loopback, so every such client was refused with
// invalid_redirect_uri ("web clients require https redirect URIs on non-loopback
// hosts") and showed the user only that it could not register. A client whose
// every redirect is http on loopback can only be a native app, so it is
// registered as one; anything else is left for the library to judge as before.

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function isHttpLoopback(uri: unknown) {
	if (typeof uri !== 'string') return false;
	try {
		const url = new URL(uri);
		return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname);
	} catch {
		return false;
	}
}

/** The registration body with `application_type: 'native'` added, or null to leave it as sent. */
export function withNativeLoopbackDefault(body: unknown): Record<string, unknown> | null {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	const client = body as Record<string, unknown>;
	if (client.application_type !== undefined) return null;
	const uris = client.redirect_uris;
	if (!Array.isArray(uris) || uris.length === 0 || !uris.every(isHttpLoopback)) return null;
	return { ...client, application_type: 'native' };
}

/** better-auth `hooks.before`: applies the default above to dynamic client registration. */
export const oauthRegistrationHook = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== '/oauth2/register') return;
	const body = withNativeLoopbackDefault(ctx.body);
	if (body) return { context: { body } };
});
