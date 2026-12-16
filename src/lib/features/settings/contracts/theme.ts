// The colour scheme the user picks under "Appearance" in Settings (REQ-419). The control
// comes later; the key and values are fixed here because index.html reads them before
// first paint (vite.config.ts injects that script).
export const THEME_STORAGE_KEY = 'tusch-theme';

/** The choices that override the system's scheme; "System" stores nothing. */
export const STORED_THEMES = ['light', 'dark'] as const;
