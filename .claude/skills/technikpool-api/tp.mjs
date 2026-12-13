#!/usr/bin/env node
// A tiny client for a Technikpool server's /api/v1, for agents with a shell.
//
//   node tp.mjs login https://pool.example.com   device flow: prints a code, the user approves it at /devices
//   node tp.mjs GET /api/v1/me
//   node tp.mjs PUT /api/v1/organizations/<org>/products/<product>/price '{"netPurchasePrice": 199}'
//   node tp.mjs logout
//
// The token is a session of the user who approved it, with exactly their rights.
// It is kept in ~/.config/technikpool/credentials.json (mode 600), never printed.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DIR = join(homedir(), '.config', 'technikpool');
const FILE = join(DIR, 'credentials.json');
const CLIENT_ID = 'technikpool-agent';

function load() {
	try {
		return JSON.parse(readFileSync(FILE, 'utf8'));
	} catch {
		return null;
	}
}

function fail(message) {
	console.error(message);
	process.exit(1);
}

async function post(url, body) {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function login(baseUrl) {
	if (!baseUrl) fail('Usage: node tp.mjs login <server URL>');
	const base = baseUrl.replace(/\/+$/, '');
	const code = await post(`${base}/api/auth/device/code`, { client_id: CLIENT_ID });
	if (code.status !== 200) fail(`Could not start the login: ${JSON.stringify(code.body)}`);
	const { device_code, user_code, verification_uri_complete, verification_uri, interval } =
		code.body;
	const link = verification_uri_complete ?? verification_uri;
	console.log(`Ask the user to open ${new URL(link, base)} and approve the code ${user_code}.`);
	console.log('Waiting for approval (up to 15 minutes)…');

	let wait = (interval ?? 5) * 1000;
	for (;;) {
		await new Promise((r) => setTimeout(r, wait));
		const token = await post(`${base}/api/auth/device/token`, {
			grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
			device_code,
			client_id: CLIENT_ID
		});
		if (token.status === 200) {
			mkdirSync(DIR, { recursive: true, mode: 0o700 });
			writeFileSync(FILE, JSON.stringify({ baseUrl: base, token: token.body.access_token }), {
				mode: 0o600
			});
			const me = await call('GET', '/api/v1/me');
			console.log(`Signed in as ${me.user?.email ?? 'unknown'} on ${base}.`);
			return;
		}
		const error = token.body.error;
		if (error === 'authorization_pending') continue;
		if (error === 'slow_down') {
			wait += 5000;
			continue;
		}
		fail(`Login failed: ${error ?? token.status}`);
	}
}

async function call(method, path, body) {
	const creds = load();
	if (!creds) fail('Not signed in. Run: node tp.mjs login <server URL>');
	const res = await fetch(`${creds.baseUrl}${path.startsWith('/') ? path : `/${path}`}`, {
		method,
		headers: {
			authorization: `Bearer ${creds.token}`,
			...(body ? { 'content-type': 'application/json' } : {})
		},
		body
	});
	const text = await res.text();
	if (res.status === 401) fail('The session has expired or was revoked. Run login again.');
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		parsed = text;
	}
	if (!res.ok) fail(`${res.status} ${typeof parsed === 'string' ? parsed : JSON.stringify(parsed)}`);
	return parsed;
}

const [command, ...args] = process.argv.slice(2);
switch (command?.toUpperCase()) {
	case 'LOGIN':
		await login(args[0]);
		break;
	case 'LOGOUT':
		rmSync(FILE, { force: true });
		console.log('Signed out.');
		break;
	case 'GET':
	case 'POST':
	case 'PUT':
	case 'PATCH':
	case 'DELETE': {
		const result = await call(command.toUpperCase(), args[0] ?? '/api/v1/me', args[1]);
		console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
		break;
	}
	default:
		fail('Usage: node tp.mjs login <url> | logout | GET|POST|PUT|PATCH|DELETE <path> [json]');
}
