// Saving the key: the server checks it with its provider and keeps it only if the provider
// accepts it (REQ-028).
import { Effect, Schema } from 'effect';
import { m } from '#lib/paraglide/messages.js';
import { AiProviderSchema, OPENAI_PROVIDER } from './provider';

export const SaveKeyInputSchema = Schema.Struct({
	key: Schema.Trim.check(Schema.isNonEmpty({ message: m.byokRequired() })),
	/** Left out by a page loaded before there was a choice. */
	provider: AiProviderSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(OPENAI_PROVIDER))),
});

/** Whether both models are chosen already, so the models dialog can stay shut (REQ-480-3). */
export const SaveKeyResultSchema = Schema.Struct({ modelsSaved: Schema.Boolean });
