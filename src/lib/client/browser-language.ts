// Paraglide's `preferredLanguage` strategy matches a browser tag only in full (`sv-SE`) or by
// its base (`sv`) against a locale's full name, so `sv` and `sv-FI` found no Swedish (REQ-1076-1).
// This custom strategy (`custom-browser` in package.json's compile:messages) takes the browser's
// languages in its own order and matches each by language, so `sv-FI` is Swedish and `en-GB`
// before `sv-SE` stays English. It is imported first in main.ts, so it is registered before any
// message reads the locale.
import { defineCustomClientStrategy, locales, type Locale } from '#lib/paraglide/runtime.js';

export const BROWSER_STRATEGY = 'custom-browser';

const languageOf = (tag: string) => tag.toLowerCase().split('-')[0];

export const localeForLanguages = (languages: readonly string[]): Locale | undefined => {
	for (const language of languages) {
		const tag = language.toLowerCase();
		const match = locales.find(
			(locale) => locale === tag || languageOf(locale) === languageOf(tag),
		);
		if (match) {
			return match;
		}
	}
	return undefined;
};

defineCustomClientStrategy(BROWSER_STRATEGY, {
	// The server reads no browser languages: its locale is the base one, as before.
	getLocale: () =>
		typeof window === 'undefined' ? undefined : localeForLanguages(navigator.languages),
	// Nothing to store: the choice is kept by Paraglide's localStorage strategy.
	setLocale: () => {},
});
