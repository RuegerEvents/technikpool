import { parse } from 'yaml';
// The spec is the contract; serving it from the same file the types and the
// Dart client are generated from means the docs can't drift from either.
import raw from '../../../openapi.yaml?raw';

export type OpenApiSpec = {
	paths: Record<string, Record<string, OpenApiOperation>>;
	components: { schemas: Record<string, unknown> };
	tags?: { name: string; description?: string }[];
};

export type OpenApiOperation = {
	operationId?: string;
	summary?: string;
	description?: string;
	tags?: string[];
	parameters?: unknown[];
	requestBody?: unknown;
	responses?: Record<string, unknown>;
};

export const openApiSpec = parse(raw) as OpenApiSpec;
