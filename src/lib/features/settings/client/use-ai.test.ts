import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { readUseAi } from './use-ai';

describe('Use AI (#1028)', () => {
	it.effect('is on until it is switched off here, and reads junk as on (REQ-1028-1)', () =>
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			assert.isTrue(yield* readUseAi);
			yield* store.set('use_ai', 'off');
			assert.isFalse(yield* readUseAi);
			yield* store.set('use_ai', 'maybe');
			assert.isTrue(yield* readUseAi);
		}).pipe(Effect.provide(KeyValueStore.layerMemory)),
	);
});
