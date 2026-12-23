import { Schema } from 'effect';
import { AiProviderSchema } from './provider';

// Whether a key is set, never the key itself: the key stays in an HttpOnly
// cookie the browser can't read (REQ-029). The chosen models are no secret, but they sit
// beside the key, where the server reads them.
export const SettingsStatusSchema = Schema.Struct({
	hasKey: Schema.Boolean,
	/** Whose key it is; OpenAI before one is saved. */
	provider: AiProviderSchema,
	textModel: Schema.NullOr(Schema.String),
	imageModel: Schema.NullOr(Schema.String),
});
export type SettingsStatus = typeof SettingsStatusSchema.Type;
