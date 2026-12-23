// The AI provider a key belongs to: one at a time, chosen beside the key (#60).
import { Schema } from 'effect';

export const AiProviderSchema = Schema.Literals(['openai', 'google']);
export type AiProvider = typeof AiProviderSchema.Type;

/** The provider of every key saved before there was a choice, and of a script's. */
export const OPENAI_PROVIDER: AiProvider = 'openai';
