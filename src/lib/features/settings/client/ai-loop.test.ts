import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { AI_LOOP_STORAGE_KEYS } from '../contracts/ai-loop';
import { readAiLoop } from './ai-loop';

describe('AI loop settings (#880)', () => {
	it.effect('REQ-880-5: asks before drawing until it is switched off, and reads junk as on', () =>
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			assert.deepStrictEqual(yield* readAiLoop, { askBeforeDrawing: true });
			yield* store.set(AI_LOOP_STORAGE_KEYS.askBeforeDrawing, 'off');
			assert.deepStrictEqual(yield* readAiLoop, { askBeforeDrawing: false });
			yield* store.set(AI_LOOP_STORAGE_KEYS.askBeforeDrawing, 'maybe');
			assert.deepStrictEqual(yield* readAiLoop, { askBeforeDrawing: true });
		}).pipe(Effect.provide(KeyValueStore.layerMemory)),
	);
});
