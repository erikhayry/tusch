import { Schema } from 'effect';

// Whether an OpenAI key is set, never the key itself: the key stays in an HttpOnly
// cookie the browser can't read (REQ-029).
export const SettingsStatusSchema = Schema.Struct({ hasKey: Schema.Boolean });
