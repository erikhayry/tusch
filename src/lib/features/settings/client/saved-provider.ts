// Whose key was saved last, kept in `localStorage` as `ai_provider`, so a message can name the
// provider without asking the server. A new key typed in a failure is saved for it too (#1056).
// Which provider an AI request goes to is read on the server, from the cookie beside the key
// (`src/lib/server/api/settings.ts`).
import { Effect, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { m } from '#lib/paraglide/messages.js';
import { type AiProvider, AiProviderSchema, OPENAI_PROVIDER } from '../contracts/provider';

const PROVIDER_STORAGE_KEY = 'ai_provider';

/** Nothing saved, or storage that can't be read, is OpenAI: every earlier key was. */
export const readSavedProvider = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	const stored = yield* store.get(PROVIDER_STORAGE_KEY);
	return Option.getOrElse(
		Schema.decodeUnknownOption(AiProviderSchema)(stored),
		() => OPENAI_PROVIDER,
	);
}).pipe(Effect.orElseSucceed(() => OPENAI_PROVIDER));

export class RememberProvider extends Command.Service<RememberProvider>()(
	'tusch/settings/RememberProvider',
	{ args: { provider: AiProviderSchema } },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			// Blocked storage: the words are right until the page closes.
			return ({ provider }) => store.set(PROVIDER_STORAGE_KEY, provider).pipe(Effect.ignore);
		}),
	);
}

const NAMES: Record<AiProvider, () => string> = {
	openai: m.providerOpenAi,
	google: m.providerGoogle,
};

/** The provider's name, as every message that names it takes it. */
export const named = (provider: AiProvider) => ({ provider: NAMES[provider]() });
