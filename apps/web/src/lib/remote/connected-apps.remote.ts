import { command, query } from '$app/server';
import * as v from 'valibot';
import { prisma } from '#lib/server/auth.js';
import { requireAuth } from '#lib/server/services/access.js';

// The AI clients (Claude and the like) a user let act as them through the OAuth
// server in auth.ts — see mcp-auth.ts. Listed on /profile, where the user can
// take the access back: that deletes the consent, which the token check asks
// for on every request, and revokes the refresh tokens.

export const getConnectedApps = query(async () => {
	const user = await requireAuth();
	const consents = await prisma.oauthConsent.findMany({
		where: { userId: user.id },
		select: {
			clientId: true,
			createdAt: true,
			client: { select: { name: true, redirectUris: true } }
		},
		orderBy: { createdAt: 'desc' }
	});
	const lastUsed = await prisma.oauthRefreshToken.groupBy({
		by: ['clientId'],
		where: { userId: user.id, clientId: { in: consents.map((c) => c.clientId) } },
		_max: { createdAt: true }
	});
	const usedAt = new Map(lastUsed.map((r) => [r.clientId, r._max.createdAt]));
	return consents.map((c) => ({
		clientId: c.clientId,
		name: c.client.name,
		redirectHost: hostOf(c.client.redirectUris[0]),
		connectedAt: c.createdAt,
		lastUsedAt: usedAt.get(c.clientId) ?? null
	}));
});

export const revokeConnectedApp = command(v.string(), async (clientId) => {
	const user = await requireAuth();
	await prisma.$transaction([
		prisma.oauthConsent.deleteMany({ where: { userId: user.id, clientId } }),
		prisma.oauthRefreshToken.updateMany({
			where: { userId: user.id, clientId, revoked: null },
			data: { revoked: new Date() }
		}),
		prisma.oauthAccessToken.deleteMany({ where: { userId: user.id, clientId } })
	]);
	await getConnectedApps().refresh();
});

function hostOf(uri: string | undefined) {
	try {
		return uri ? new URL(uri).host : null;
	} catch {
		return null;
	}
}
