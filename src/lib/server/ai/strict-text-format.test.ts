import { assert, describe, expect, it } from '@effect/vitest';
import { Schema } from 'effect';
import { AiPanelSchema, CreateImageSchema, InitialComicSchema } from '../generation/ai-output';
import { strictTextFormat } from './strict-text-format';

type Node = { [key: string]: unknown };

/** Every object node in a JSON Schema, and every `$ref` it holds. */
function walk(
	node: unknown,
	found: { objects: Node[]; refs: string[] } = { objects: [], refs: [] },
) {
	if (Array.isArray(node)) {
		node.forEach((item) => walk(item, found));
	} else if (typeof node === 'object' && node !== null) {
		const record = node as Node;
		if (record.type === 'object') {
			found.objects.push(record);
		}
		if (typeof record.$ref === 'string') {
			found.refs.push(record.$ref);
		}
		Object.values(record).forEach((value) => walk(value, found));
	}
	return found;
}

describe('strictTextFormat (REQ-349-1)', () => {
	it.each([
		['initComic', InitialComicSchema],
		['createPanel', AiPanelSchema],
		['createImage', CreateImageSchema],
	] as const)('%s: every object is closed and needs every key', (name, schema) => {
		const format = strictTextFormat(name, schema);
		assert.strictEqual(format.type, 'json_schema');
		assert.isTrue(format.strict);
		const { objects, refs } = walk(format.schema);
		assert.isAbove(objects.length, 1);
		for (const object of objects) {
			assert.isFalse(object.additionalProperties);
			const keys = Object.keys((object.properties as Node | undefined) ?? {});
			assert.sameMembers((object.required as string[] | undefined) ?? [], keys);
		}
		// A reference that doesn't resolve would make OpenAI reject the request.
		const defs = (format.schema.$defs as Node | undefined) ?? {};
		for (const ref of refs) {
			assert.property(defs, ref.replace('#/$defs/', ''), ref);
		}
	});

	it('wraps the answer as { data }, the field the readers take it from', () => {
		const { schema } = strictTextFormat('initComic', InitialComicSchema);
		expect(schema.required).toEqual(['data']);
	});

	it('drops the safe-integer bounds every Int carries', () => {
		const json = JSON.stringify(strictTextFormat('createPanel', AiPanelSchema).schema);
		expect(json).not.toContain(String(Number.MAX_SAFE_INTEGER));
	});

	it('throws for a schema with an optional key, which strict mode rejects', () => {
		const optional = Schema.Struct({ title: Schema.optionalKey(Schema.String) });
		expect(() => strictTextFormat('broken', optional)).toThrow(/optional title/);
	});
});
