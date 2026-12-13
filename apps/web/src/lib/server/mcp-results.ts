import { createHash } from 'node:crypto';
import { z } from 'zod';

const MAX_CHARS = 60_000;
const DEFAULT_LIMIT = 100;

export const pageInputs = {
	cursor: z
		.string()
		.min(1)
		.max(128)
		.optional()
		.describe(
			'Pass mcpPage.nextCursor from the previous result, keeping the other arguments unchanged.'
		),
	limit: z
		.number()
		.int()
		.min(1)
		.max(200)
		.optional()
		.describe(
			'Maximum records per MCP page (1–200). A page may be shorter to fit the response size limit.'
		)
};

type Page = { cursor?: string; limit?: number };

function content(text: string) {
	return { content: [{ type: 'text' as const, text }] };
}

export function failure(message: string) {
	return { ...content(JSON.stringify({ error: message })), isError: true };
}

export function text(value: unknown, write = false) {
	const out = typeof value === 'string' ? value : JSON.stringify(value);
	if (out.length <= MAX_CHARS) return content(out);
	if (write)
		return content(
			JSON.stringify({
				message: 'Write succeeded. The result is too large to display. Do not repeat the write.'
			})
		);
	return failure(
		'Result too large for one MCP response. Narrow the request or select a smaller record.'
	);
}

// Keep the REST shape for short answers. A bare array needs a name once it
// carries pagination metadata. Never guess which of several lists to split.
function listOf(body: unknown) {
	if (Array.isArray(body)) return { key: 'items', rows: body, fields: {} };
	if (!body || typeof body !== 'object') return;
	const entries = Object.entries(body);
	const lists = entries.filter(([, value]) => Array.isArray(value));
	if (lists.length !== 1) return;
	const [key, rows] = lists[0];
	return {
		key,
		rows: rows as unknown[],
		fields: Object.fromEntries(entries.filter(([k]) => k !== key))
	};
}

// tools/call has no protocol-level pagination. Each call rebuilds the list
// with the caller's current rights. Bind the offset to this query and result
// so concurrent edits cannot silently skip or duplicate records.
export function readResult(body: unknown, scope: string, { cursor, limit }: Page) {
	const list = listOf(body);
	if (!list) return cursor ? failure('This response has no list to continue.') : text(body);
	const { key, rows, fields } = list;
	const total = rows.length;
	if (!cursor && !limit && total <= DEFAULT_LIMIT && JSON.stringify(body).length <= MAX_CHARS) {
		return text(body);
	}

	const digest = createHash('sha256')
		.update(scope)
		.update('\n')
		.update(JSON.stringify(body))
		.digest('base64url');
	const token = (offset: number) => `${offset}.${digest}`;
	const start = cursor ? Number(cursor.split('.')[0]) : 0;
	if (
		cursor &&
		(!Number.isSafeInteger(start) || start <= 0 || start >= total || cursor !== token(start))
	) {
		return failure('Invalid cursor or the list changed. Restart without a cursor.');
	}

	// Account for the entire envelope, including metadata and JSON escapes.
	// Keep the REST endpoint's own nextCursor separate from our MCP cursor.
	function render(end: number) {
		return JSON.stringify({
			...fields,
			[key]: rows.slice(start, end),
			mcpPage: { total, nextCursor: end < total ? token(end) : null }
		});
	}
	let end = Math.min(start + (limit ?? DEFAULT_LIMIT), total);
	let out = render(end);
	while (out.length > MAX_CHARS && end - start > 1) {
		end = start + Math.floor((end - start) / 2);
		out = render(end);
	}
	if (out.length > MAX_CHARS)
		return failure('A single record exceeds the MCP response size limit. Narrow the request.');
	return content(out);
}
