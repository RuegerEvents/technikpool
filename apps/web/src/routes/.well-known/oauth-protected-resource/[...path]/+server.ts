import type { RequestHandler } from './$types';
import { protectedResourceMetadata } from '#lib/server/mcp-metadata.js';

export const GET: RequestHandler = () => protectedResourceMetadata();
