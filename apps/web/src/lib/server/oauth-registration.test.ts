import { describe, expect, it } from 'vitest';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { jwt } from 'better-auth/plugins';
import { oauthProvider } from '@better-auth/oauth-provider';
import { oauthRegistrationHook, withNativeLoopbackDefault } from './oauth-registration';

const BASE = 'https://technikpool.example.com';
const RESOURCE = `${BASE}/api/mcp`;
const SCOPES = ['openid', 'profile', 'email', 'offline_access'];

// What T3 Code sends (McpClientOAuth.register), verbatim but for the port.
const T3_CODE = {
	client_name: 'T3 Code',
	redirect_uris: ['http://127.0.0.1:43210/callback'],
	grant_types: ['authorization_code', 'refresh_token'],
	response_types: ['code'],
	token_endpoint_auth_method: 'none'
};

describe('withNativeLoopbackDefault', () => {
	it('registers a client with only http loopback callbacks as native', () => {
		expect(withNativeLoopbackDefault(T3_CODE)).toEqual({ ...T3_CODE, application_type: 'native' });
		for (const uri of ['http://localhost:3000/cb', 'http://[::1]:8080/callback']) {
			expect(withNativeLoopbackDefault({ redirect_uris: [uri] })?.application_type).toBe('native');
		}
	});

	it('leaves an application_type the client chose alone', () => {
		expect(withNativeLoopbackDefault({ ...T3_CODE, application_type: 'web' })).toBeNull();
	});

	it('leaves web callbacks to the library', () => {
		expect(withNativeLoopbackDefault({ redirect_uris: ['https://claude.ai/cb'] })).toBeNull();
		expect(
			withNativeLoopbackDefault({
				redirect_uris: ['http://127.0.0.1:1/cb', 'https://claude.ai/cb']
			})
		).toBeNull();
		// https on loopback is not what a native app uses either
		expect(withNativeLoopbackDefault({ redirect_uris: ['https://localhost/cb'] })).toBeNull();
		expect(withNativeLoopbackDefault({ redirect_uris: ['http://192.168.1.2/cb'] })).toBeNull();
	});

	it('leaves malformed bodies to the library', () => {
		expect(withNativeLoopbackDefault(undefined)).toBeNull();
		expect(withNativeLoopbackDefault([])).toBeNull();
		expect(withNativeLoopbackDefault({})).toBeNull();
		expect(withNativeLoopbackDefault({ redirect_uris: [] })).toBeNull();
		expect(withNativeLoopbackDefault({ redirect_uris: ['not a url'] })).toBeNull();
	});
});

// The OAuth server configured as in auth.ts, on an in-memory database.
function testAuth(withHook: boolean) {
	const plugins = [
		jwt({ disableSettingJwtHeader: true }),
		oauthProvider({
			loginPage: '/auth/login',
			consentPage: '/auth/consent',
			scopes: SCOPES,
			resources: [{ identifier: RESOURCE, name: 'Technikpool MCP', allowedScopes: SCOPES }],
			clientRegistrationDefaultResources: [RESOURCE],
			clientRegistrationAllowedResources: [RESOURCE],
			clientRegistrationDefaultScopes: SCOPES,
			clientRegistrationAllowedScopes: SCOPES,
			allowDynamicClientRegistration: true,
			allowUnauthenticatedClientRegistration: true
		})
	];
	// The memory adapter knows only the tables it is handed, and the OAuth server
	// seeds its resources as it starts.
	const models = ['user', 'session', 'account', 'verification'];
	for (const plugin of plugins) models.push(...Object.keys(plugin.schema ?? {}));
	const db = Object.fromEntries(models.map((m) => [m, [] as Record<string, unknown>[]]));
	return betterAuth({
		baseURL: BASE,
		secret: 'test-secret-test-secret-test-secret',
		database: memoryAdapter(db),
		...(withHook ? { hooks: { before: oauthRegistrationHook } } : {}),
		plugins
	});
}

function register(auth: ReturnType<typeof testAuth>, body: unknown) {
	return auth.handler(
		new Request(`${BASE}/api/auth/oauth2/register`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: BASE },
			body: JSON.stringify(body)
		})
	);
}

describe('dynamic client registration', () => {
	it('refuses T3 Code without the hook (the bug)', async () => {
		const res = await register(testAuth(false), T3_CODE);
		expect(res.status).toBe(400);
		expect((await res.json()).error).toBe('invalid_redirect_uri');
	});

	it('registers T3 Code as a native public client', async () => {
		const res = await register(testAuth(true), T3_CODE);
		expect(res.status).toBe(201);
		const client = await res.json();
		expect(client.client_id).toEqual(expect.any(String));
		expect(client.application_type).toBe('native');
		expect(client.redirect_uris).toEqual(T3_CODE.redirect_uris);
	});

	it('still registers a web client with an https callback as web', async () => {
		const res = await register(testAuth(true), {
			client_name: 'Claude',
			redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
			token_endpoint_auth_method: 'none'
		});
		expect(res.status).toBe(201);
		expect((await res.json()).application_type).toBe('web');
	});
});
