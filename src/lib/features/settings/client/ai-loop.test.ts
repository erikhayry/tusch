import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { AI_LOOP_STORAGE_KEYS } from '../contracts/ai-loop';
import { readAiLoop } from './ai-loop';

describe('AI loop settings (#880)', () => {
	it.effect('REQ-880-5: asks before drawing until it is switched off, and reads junk as on', () =>
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			assert.deepStrictEqual(yield* readAiLoop, {
				askBeforeDrawing: true,
				checkAfterDrawing: true,
			});
			yield* store.set(AI_LOOP_STORAGE_KEYS.askBeforeDrawing, 'off');
			assert.deepStrictEqual(yield* readAiLoop, {
				askBeforeDrawing: false,
				checkAfterDrawing: true,
			});
			yield* store.set(AI_LOOP_STORAGE_KEYS.askBeforeDrawing, 'maybe');
			assert.deepStrictEqual(yield* readAiLoop, {
				askBeforeDrawing: true,
				checkAfterDrawing: true,
			});
		}).pipe(Effect.provide(KeyValueStore.layerMemory)),
	);

	it.effect(
		'REQ-881-6: checks after drawing until that is switched off, each kept on its own',
		() =>
			Effect.gen(function* () {
				const store = yield* KeyValueStore.KeyValueStore;
				yield* store.set(AI_LOOP_STORAGE_KEYS.checkAfterDrawing, 'off');
				assert.deepStrictEqual(yield* readAiLoop, {
					askBeforeDrawing: true,
					checkAfterDrawing: false,
				});
			}).pipe(Effect.provide(KeyValueStore.layerMemory)),
	);
});
