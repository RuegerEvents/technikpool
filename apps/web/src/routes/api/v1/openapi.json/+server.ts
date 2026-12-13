import type { RequestHandler } from './$types';
import { openApiSpec } from '#lib/server/openapi-spec.js';

export const GET: RequestHandler = () => Response.json(openApiSpec);
