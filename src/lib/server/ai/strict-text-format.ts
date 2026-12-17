// The text format of a structured-output request, in the form OpenAI's strict mode accepts:
// every object closed and every key required (REQ-349-1). The real gateway sends it and the
// mock builds it too, so a response schema strict mode would reject fails in E2E as well.
import { Schema } from 'effect';

type Json = { [key: string]: unknown };

const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Integer bounds Effect adds to every `Int`: they say nothing to the model. */
const SAFE_BOUNDS = new Set([Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]);

function strict(node: unknown, path: string): unknown {
	if (Array.isArray(node)) {
		return node.map((item, index) => strict(item, `${path}[${index}]`));
	}
	if (!isObject(node)) {
		return node;
	}
	const out: Json = {};
	for (const [key, value] of Object.entries(node)) {
		if ((key === 'minimum' || key === 'maximum') && SAFE_BOUNDS.has(value as number)) {
			continue;
		}
		out[key] =
			key === 'properties' && isObject(value)
				? strictProperties(value, path)
				: strict(value, `${path}.${key}`);
	}
	return out.type === 'object' ? closed(out, path) : out;
}

/** An object node strict mode accepts: every key required, no others allowed. */
function closed(node: Json, path: string): Json {
	const properties = isObject(node.properties) ? Object.keys(node.properties) : [];
	const required = new Set(Array.isArray(node.required) ? node.required : []);
	const optional = properties.filter((key) => !required.has(key));
	if (optional.length > 0) {
		throw new Error(`Strict mode needs every key: ${path} has optional ${optional.join(', ')}`);
	}
	return { ...node, additionalProperties: false };
}

function strictProperties(properties: Json, path: string): Json {
	return Object.fromEntries(
		Object.entries(properties).map(([key, value]) => [key, strict(value, `${path}.${key}`)]),
	);
}

/**
 * The response format for `schema`, wrapped as `{ data }`: strict mode needs an object at
 * the top, and the readers take the answer from `data`. Throws for a schema strict mode
 * rejects; that is a bug in the schema, not a failure of the request.
 */
export function strictTextFormat(name: string, schema: Schema.Top) {
	const document = Schema.toJsonSchemaDocument(Schema.Struct({ data: schema }));
	const definitions =
		Object.keys(document.definitions).length > 0 ? { $defs: document.definitions } : {};
	return {
		type: 'json_schema' as const,
		name,
		strict: true,
		schema: strict({ ...document.schema, ...definitions }, name) as Json,
	};
}
