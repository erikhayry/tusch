import { Schema } from 'effect';

// The colour scheme the user picks under "Appearance" in Settings (REQ-419). The key and
// stored values are fixed: index.html reads them before first paint (vite.config.ts
// injects that script), and a change here would lose every saved choice.
export const THEME_STORAGE_KEY = 'tusch-theme';

/** The choices that override the system's scheme; "System" stores nothing. */
export const STORED_THEMES = ['light', 'dark'] as const;

/** What the Appearance group offers, in its order. */
export const ThemeChoiceSchema = Schema.Literals(['system', ...STORED_THEMES]);
export type ThemeChoice = typeof ThemeChoiceSchema.Type;
