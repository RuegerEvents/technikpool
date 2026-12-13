import type { PageServerLoad } from './$types';
import { auth } from '#lib/server/auth.js';

// The OAuth server sends the user here when an AI client (Claude) asks to act
// as them: name the client and where it will send them back, so they can tell
// a connector they set up themselves from a link someone else sent.
export const load: PageServerLoad = async ({ url, request }) => {
	const clientId = url.searchParams.get('client_id');
	const redirectUri = url.searchParams.get('redirect_uri');
	let clientName: string | null = null;
	if (clientId) {
		try {
			const client = (await auth.api.getOAuthClientPublic({
				query: { client_id: clientId },
				headers: request.headers
			})) as { client_name?: string };
			clientName = client.client_name ?? null;
		} catch {
			// An unknown client ends in the error from /oauth2/consent instead.
		}
	}
	let redirectHost: string | null;
	try {
		redirectHost = redirectUri ? new URL(redirectUri).host : null;
	} catch {
		redirectHost = null;
	}
	return { clientName, redirectHost, signed: url.searchParams.has('sig') };
};
