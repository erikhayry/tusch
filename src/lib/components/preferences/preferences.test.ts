import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import { ChooseLanguage, ChooseTheme } from '#lib/features/settings/client/preferences.ts';
import { SaveUseAi } from '#lib/features/settings/client/use-ai.ts';
import { PreferencesMessage, PreferencesNoDeps } from './preferences';

const start = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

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

	it.effect('switches AI off and on, and keeps the choice (REQ-1028-1)', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(PreferencesNoDeps, start);
			s.send(PreferencesMessage.ToggledAi()).expectExact(SaveUseAi);
			assert.isFalse(s.model.ai);
			s.resolve(SaveUseAi, Component.noop);
			s.send(PreferencesMessage.ToggledAi()).expectExact(SaveUseAi);
			assert.isTrue(s.model.ai);
			s.resolve(SaveUseAi, Component.noop);
		}),
	);
});
