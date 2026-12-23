import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import {
	ChooseLanguage,
	ChooseStyleLook,
	ChooseTheme,
} from '#lib/features/settings/client/preferences.ts';
import { dressesForStyle, PreferencesMessage, PreferencesNoDeps } from './preferences';

const start = { locale: 'en', theme: 'system' } as const;

describe('Preferences', () => {
	it.effect('shows a new theme at once and applies it (REQ-419-1)', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(PreferencesNoDeps, start);
			s.send(PreferencesMessage.ChoseTheme({ theme: 'dark' })).expectExact(ChooseTheme);
			assert.strictEqual(s.model.theme, 'dark');
			s.resolve(ChooseTheme, Component.noop);
		}),
	);

	it.effect('shares a new language only once it applies (REQ-294-3)', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(PreferencesNoDeps, start);
			s.send(PreferencesMessage.ChoseLanguage({ locale: 'sv-se' })).expectExact(ChooseLanguage);
			// Readers drawn now would still get English text from Paraglide.
			assert.strictEqual(s.model.locale, 'en');
			s.resolve(ChooseLanguage, 'sv-se');
			assert.strictEqual(s.model.locale, 'sv-se');
		}),
	);

	it.effect("dresses the editor for the comic's style until it is switched off (REQ-827-4)", () =>
		Effect.gen(function* () {
			const s = yield* Story.make(PreferencesNoDeps, start);
			assert.isTrue(dressesForStyle(s.model));
			s.send(PreferencesMessage.ChoseStyleLook({ on: false })).expectExact(ChooseStyleLook);
			assert.isFalse(dressesForStyle(s.model));
			s.resolve(ChooseStyleLook, Component.noop);
		}),
	);
});
