import type { RequestHandler } from './$types';
import { openIdConfiguration } from '#lib/server/mcp-metadata.js';

export const GET: RequestHandler = ({ request }) => openIdConfiguration(request);
