import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { GLOBAL_INSTRUCTIONS_STORAGE_KEY } from '../contracts/global-instructions';
import { readGlobalInstructions, writeGlobalInstructions } from './preferences';

const stored = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	return yield* store.get(GLOBAL_INSTRUCTIONS_STORAGE_KEY);
});

describe('global instructions storage', () => {
	it.effect('reads what v1 saved under its key, and too long a value as none (REQ-050)', () =>
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			assert.strictEqual(yield* readGlobalInstructions, '');
			yield* store.set(GLOBAL_INSTRUCTIONS_STORAGE_KEY, 'Write in Swedish');
			assert.strictEqual(yield* readGlobalInstructions, 'Write in Swedish');
			yield* store.set(GLOBAL_INSTRUCTIONS_STORAGE_KEY, 'x'.repeat(1001));
			assert.strictEqual(yield* readGlobalInstructions, '');
		}).pipe(Effect.provide(KeyValueStore.layerMemory)),
	);

	it.effect('saves the text, and removes the key for an empty one', () =>
		Effect.gen(function* () {
			yield* writeGlobalInstructions('Keep it short');
			assert.strictEqual(yield* stored, 'Keep it short');
			yield* writeGlobalInstructions('');
			assert.isUndefined(yield* stored);
		}).pipe(Effect.provide(KeyValueStore.layerMemory)),
	);
});
