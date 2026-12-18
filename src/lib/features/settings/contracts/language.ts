import { Schema } from 'effect';
import { locales } from '#lib/paraglide/runtime.js';

/** The languages Tusch is written in, as the Language group in Settings offers them. */
export const LocaleSchema = Schema.Literals(locales);
export type Locale = typeof LocaleSchema.Type;
