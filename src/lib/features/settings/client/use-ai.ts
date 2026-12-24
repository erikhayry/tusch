// Whether Tusch uses AI at all (#1028), kept in `localStorage` as `use_ai`, `on` or `off`. It is
// read once, before the first screen is drawn, so nothing of the AI's shows and then goes.
import { Effect, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { OnOffSchema } from '../contracts/ai-loop';

const USE_AI_STORAGE_KEY = 'use_ai';

/** On, unless it was switched off here: a missing or unknown value reads as on. */
export const readUseAi = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	const stored = Schema.decodeUnknownOption(OnOffSchema)(yield* store.get(USE_AI_STORAGE_KEY));
	return Option.getOrElse(stored, () => 'on') === 'on';
}).pipe(Effect.orElseSucceed(() => true));

export class SaveUseAi extends Command.Service<SaveUseAi>()('tusch/settings/SaveUseAi', {
	args: { on: Schema.Boolean },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			// Blocked storage: the choice holds until the page closes.
			return ({ on }) => store.set(USE_AI_STORAGE_KEY, on ? 'on' : 'off').pipe(Effect.ignore);
		}),
	);
}
