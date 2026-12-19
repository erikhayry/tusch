// The response schema of a Gemini request. It is the strict format OpenAI gets
// (`strict-text-format.ts`) with its `$ref`s inlined: Gemini's `responseJsonSchema` takes a
// schema without `$defs` or `$schema`, and a reference it can't resolve fails the request.
import type { Schema } from 'effect';
import { strictTextFormat } from './strict-text-format';

type Json = { [key: string]: unknown };

const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const REF = /^#\/\$defs\/(.+)$/;

function inline(node: unknown, definitions: Json): unknown {
	if (Array.isArray(node)) {
		return node.map((item) => inline(item, definitions));
	}
	if (!isObject(node)) {
		return node;
	}
	const ref = typeof node.$ref === 'string' ? REF.exec(node.$ref)?.[1] : undefined;
	if (ref !== undefined) {
		const target = definitions[ref];
		if (!isObject(target)) {
			// A reference to a definition that isn't there is a bug in a schema, not a failure.
			throw new Error(`Gemini response schema has no definition for ${ref}`);
		}
		return inline(target, definitions);
	}
	return Object.fromEntries(
		Object.entries(node)
			.filter(([key]) => key !== '$schema' && key !== '$defs')
			.map(([key, value]) => [key, inline(value, definitions)]),
	);
}

/** The JSON schema Gemini gets as `responseJsonSchema` for `schema`, wrapped as `{ data }`. */
export function geminiJsonSchema(name: string, schema: Schema.Top): Json {
	const { schema: document } = strictTextFormat(name, schema);
	const definitions = isObject(document.$defs) ? document.$defs : {};
	return inline(document, definitions) as Json;
}
