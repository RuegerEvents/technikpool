import { createAuthClient } from 'better-auth/svelte';
import { PUBLIC_BETTER_AUTH_BASE_URL } from '$app/env/public';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';

export const authClient = createAuthClient({
	baseURL: PUBLIC_BETTER_AUTH_BASE_URL,
	// On the login and consent pages of an AI client's OAuth sign-in, passes the
	// signed request along so the server can continue it (it acts only when the
	// page URL carries a signature).
	plugins: [oauthProviderClient()]
});

export const {
	signIn,
	signUp,
	signOut,
	useSession,
	requestPasswordReset,
	resetPassword,
	updateUser,
	changeEmail,
	changePassword,
	deleteUser
} = authClient;
