import type { RequestHandler } from './$types';
import { authServerMetadata } from '#lib/server/mcp-metadata.js';

export const GET: RequestHandler = ({ request }) => authServerMetadata(request);
