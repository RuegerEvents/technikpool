import { createLocalJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { auth, prisma } from './auth';
import { mcpResourceUrl } from './mcp-resource';

// Turns an OAuth access token from the authorization server in auth.ts back
// into the user it was issued to. The token is a JWT signed with the JWT
// plugin's keys, issued for the MCP endpoint (`aud`), naming the user in `sub`.
// Verified in-process against the keys the server itself holds, so no request
// leaves the container — a hosted app often cannot reach its own public URL.
//
// Only while the user's consent for the client stands (see connected-apps.remote.ts).
//
// Accepted on /api/mcp and /api/v1 (hooks.server.ts), which is how the MCP
// tools call the REST API as the user without a second credential.

let keys: { get: JWTVerifyGetKey; at: number } | null = null;
const KEYS_TTL_MS = 5 * 60_000;

async function signingKeys() {
	if (!keys || Date.now() - keys.at > KEYS_TTL_MS) {
		const jwks = await auth.api.getJwks();
		keys = {
			get: createLocalJWKSet(jwks as Parameters<typeof createLocalJWKSet>[0]),
			at: Date.now()
		};
	}
	return keys.get;
}

/** A compact JWS has three parts; a better-auth session token has none. */
export function looksLikeJwt(token: string) {
	return token.split('.').length === 3;
}

export async function userFromAccessToken(token: string) {
	try {
		const context = await auth.$context;
		const { payload } = await jwtVerify(token, await signingKeys(), {
			audience: mcpResourceUrl(),
			issuer: context.baseURL
		});
		if (!payload.sub || typeof payload.azp !== 'string') return null;
		// Revoking an app on /profile deletes its consent; checking for it here
		// ends the access at once instead of when the token runs out.
		const consent = await prisma.oauthConsent.findFirst({
			where: { clientId: payload.azp, userId: payload.sub },
			select: { id: true }
		});
		if (!consent) return null;
		return await prisma.user.findUnique({ where: { id: payload.sub } });
	} catch {
		// A key rotated since the cache was filled: try once more with fresh keys.
		if (keys && Date.now() - keys.at > 1000) {
			keys = null;
			return userFromAccessToken(token);
		}
		return null;
	}
}
