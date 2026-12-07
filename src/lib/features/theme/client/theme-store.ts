import { browser } from '$app/env';
import { ThemeSchema, type Theme } from '#lib/types/theme.ts';

/** The app.html script reads this key before first paint; keep both in step. */
const STORAGE_KEY = 'theme';

/** The stored choice; a missing, corrupt or blocked value reads as `system`. */
export function readStoredTheme(): Theme {
	if (!browser) {
		return 'system';
	}
	try {
		const parsed = ThemeSchema.safeParse(localStorage.getItem(STORAGE_KEY));
		return parsed.success ? parsed.data : 'system';
	} catch {
		return 'system';
	}
}

/** Stores the choice and applies it at once. `system` clears the stored value. */
export function saveTheme(theme: Theme): void {
	try {
		if (theme === 'system') {
			localStorage.removeItem(STORAGE_KEY);
		} else {
			localStorage.setItem(STORAGE_KEY, theme);
		}
	} catch {
		// Blocked storage: the choice still applies to this page, it is just not remembered.
	}
	if (theme === 'system') {
		delete document.documentElement.dataset.theme;
	} else {
		document.documentElement.dataset.theme = theme;
	}
}
