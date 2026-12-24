import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator, Story } from 'effect/ui/testing';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesMessage, PreferencesNoDeps } from '../preferences/preferences';
import { SettingsMessage, SettingsNoDeps } from './settings';

/** The comic Settings was opened over (#793). */
const COMIC = {
	_tag: 'Comic',
	params: { comicId: '00000000-0000-4000-8000-000000000001' },
	search: {},
} as const;

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const noKey: SettingsStatus = {
	hasKey: false,
	provider: 'openai',
	textModel: null,
	imageModel: null,
};

/** Settings with the key status answered. */
const settings = (status: SettingsStatus = noKey) =>
	Story.make(SettingsNoDeps, { returnTo: COMIC }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english).loaded('status', status)),
	);

describe('Settings', () => {
	it.effect('Close goes back to the screen Settings was opened over (#793)', () =>
		Effect.gen(function* () {
			const s = yield* settings();
			s.send(SettingsMessage.Closed()).expectExact(Router.Replace);
			assert.deepStrictEqual(s.pending[0]?.command.args, { route: COMIC });
			s.resolve(Router.Replace, 'navigated');
		}),
	);

	it.effect('asks for models after a key only when none are saved (REQ-480-2, REQ-480-3)', () =>
		Effect.gen(function* () {
			for (const modelsSaved of [false, true]) {
				const s = yield* settings();
				s.send(SettingsMessage.SavedKey({ modelsSaved })).expectNone();
				assert.strictEqual(s.model.modelsDialog, !modelsSaved);
			}
		}),
	);

	it.effect('replaces the model pickers with a hint until a key is saved (REQ-300-1)', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsNoDeps, { returnTo: COMIC });
			scene
				.shared(PreferencesNoDeps, english)
				.loaded('status', noKey)
				.expect(Locator.text(m.keyBadgeMissing()))
				.toHaveText(m.keyBadgeMissing())
				.expect(Locator.text(m.noKeyModelsHint()))
				.toHaveText(m.noKeyModelsHint())
				.expect(HtmlLocator.role('combobox'))
				.toBeAbsent()
				// No key is not a failure (REQ-449-5).
				.expect(Locator.text(m.modelsUnavailable()))
				.toBeAbsent();
		}),
	);

	it.effect(
		'hands a language or theme it knows to Preferences, and ignores any other (REQ-294-3, REQ-419-1)',
		() =>
			Effect.gen(function* () {
				const s = yield* settings();
				s.send(SettingsMessage.PickedLanguage({ value: 'sv-se' })).sent(
					PreferencesNoDeps,
					PreferencesMessage.ChoseLanguage({ locale: 'sv-se' }),
				);
				s.send(SettingsMessage.PickedTheme({ value: 'dark' })).sent(
					PreferencesNoDeps,
					PreferencesMessage.ChoseTheme({ theme: 'dark' }),
				);
				s.send(SettingsMessage.PickedTheme({ value: 'sepia' })).expectNone();
				s.send(SettingsMessage.PickedLanguage({ value: 'fi' })).expectNone();
			}),
	);
});
