// Saving the OpenAI key: the server checks it with OpenAI and keeps it only if OpenAI
// accepts it (REQ-028).
import { Schema } from 'effect';
import { m } from '#lib/paraglide/messages.js';

export const SaveKeyInputSchema = Schema.Struct({
	key: Schema.Trim.check(Schema.isNonEmpty({ message: m.byokRequired() })),
});

/** Whether both models are chosen already, so the models dialog can stay shut (REQ-480-3). */
export const SaveKeyResultSchema = Schema.Struct({ modelsSaved: Schema.Boolean });
