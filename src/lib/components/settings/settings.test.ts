import { assert, describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { HtmlCommand } from 'effect/ui/html';
import { Locator, Story } from 'effect/ui/testing';
import {
	SaveKey,
	SaveModels,
	SettingsFailure,
} from '#lib/features/settings/client/settings-api.ts';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesMessage, PreferencesNoDeps } from '../preferences/preferences';
import { SettingsMessage, SettingsNoDeps } from './settings';

const english = { locale: 'en', theme: 'system' } as const;

const typed = (key: string) => SettingsMessage.ChangedKey({ key: Redacted.make(key) });
const noKey: SettingsStatus = { hasKey: false, textModel: null, imageModel: null };
const withKey: SettingsStatus = { hasKey: true, textModel: null, imageModel: null };
const noModels = { text: [], image: [] };

/** Settings with its two queries answered. */
const settings = (
	status: SettingsStatus = noKey,
	models: { text: string[]; image: string[] } = noModels,
) =>
	Story.make(SettingsNoDeps, {}).pipe(
		Effect.map((s) =>
			s.shared(PreferencesNoDeps, english).loaded('status', status).loaded('models', models),
		),
	);

describe('Settings', () => {
	it.effect('sends no request for an empty key, and says so under the field (REQ-449-5)', () =>
		Effect.gen(function* () {
			const s = yield* settings();
			s.send(typed('   ')).send(SettingsMessage.SubmittedKey()).expectNone();
			assert.strictEqual(s.model.keyFieldError, 'required');
			assert.isFalse(s.model.checking);
		}),
	);

	it.effect('checks a key once, however often it is submitted (REQ-028)', () =>
		Effect.gen(function* () {
			const s = yield* settings();
			s.send(typed(' sk-new ')).send(SettingsMessage.SubmittedKey()).expectExact(SaveKey);
			// Two Redacted values compare equal whatever they hold, so compare what it holds.
			const args = s.pending[0]?.command.args as { key: Redacted.Redacted<string> } | undefined;
			assert.strictEqual(args && Redacted.value(args.key), 'sk-new');
			// A second submit while it runs starts nothing: the first is still the only one.
			s.keepPending(SaveKey).send(SettingsMessage.SubmittedKey());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(SaveKey, { modelsSaved: false });
			assert.isTrue(s.model.keySaved);
			// The page holds the typed key no longer once it is saved.
			assert.strictEqual(Redacted.value(s.model.key), '');
		}),
	);

	it.effect('asks for models after a key only when none are saved (REQ-480-2, REQ-480-3)', () =>
		Effect.gen(function* () {
			for (const modelsSaved of [false, true]) {
				const s = yield* settings();
				s.send(typed('sk-new')).send(SettingsMessage.SubmittedKey()).expectExact(SaveKey);
				s.resolve(SaveKey, { modelsSaved });
				assert.strictEqual(s.model.modelsDialog, !modelsSaved);
			}
		}),
	);

	it.effect(
		'shows a rejected key under the field and any other failure in the card (REQ-447-1)',
		() =>
			Effect.gen(function* () {
				const s = yield* settings();
				s.send(typed('sk-invalid')).send(SettingsMessage.SubmittedKey()).expectExact(SaveKey);
				s.fail(SaveKey, new SettingsFailure({ reason: 'invalidKey' }));
				assert.deepStrictEqual([s.model.keyFieldError, s.model.keyFailure], ['invalidKey', null]);
				s.send(SettingsMessage.SubmittedKey()).expectExact(SaveKey);
				s.fail(SaveKey, new SettingsFailure({ reason: 'rateLimited' }));
				assert.deepStrictEqual([s.model.keyFieldError, s.model.keyFailure], [null, 'rateLimited']);
			}),
	);

	it.effect('Close keeps the typed key and gives focus back to "Save key" (REQ-449-4)', () =>
		Effect.gen(function* () {
			const s = yield* settings();
			s.send(typed('sk-new-key')).send(SettingsMessage.SubmittedKey()).expectExact(SaveKey);
			s.fail(SaveKey, new SettingsFailure({ reason: 'provider' }))
				.send(SettingsMessage.ClosedKeyFailure())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.keyFailure);
			assert.strictEqual(Redacted.value(s.model.key), 'sk-new-key');
		}),
	);

	it.effect('saves the models picked, or says both are needed (REQ-030)', () =>
		Effect.gen(function* () {
			const s = yield* settings(withKey, { text: ['t'], image: ['i'] });
			s.send(SettingsMessage.PickedModel({ kind: 'textModel', model: 't' }))
				.send(SettingsMessage.SubmittedModels())
				.expectNone();
			assert.strictEqual(s.model.modelsNotice, 'missing');
			s.send(SettingsMessage.PickedModel({ kind: 'imageModel', model: 'i' }))
				.send(SettingsMessage.SubmittedModels())
				.expectExact(SaveModels);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				models: { textModel: 't', imageModel: 'i' },
			});
			s.resolve(SaveModels, { textModel: 't', imageModel: 'i' });
			assert.deepStrictEqual([s.model.modelsNotice, s.model.modelsDialog], ['saved', false]);
		}),
	);

	it.effect('keeps a saved model when only the other one is picked', () =>
		Effect.gen(function* () {
			const s = yield* settings({ ...withKey, textModel: 'saved-text', imageModel: 'saved-image' });
			s.send(SettingsMessage.PickedModel({ kind: 'imageModel', model: 'new-image' }))
				.send(SettingsMessage.SubmittedModels())
				.expectExact(SaveModels);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				models: { textModel: 'saved-text', imageModel: 'new-image' },
			});
			s.resolve(SaveModels, { textModel: 'saved-text', imageModel: 'new-image' });
		}),
	);

	it.effect('stops checking a key on Cancel', () =>
		Effect.gen(function* () {
			const s = yield* settings();
			s.send(typed('sk-new')).send(SettingsMessage.SubmittedKey()).expectExact(SaveKey);
			s.keepPending(SaveKey)
				.send(SettingsMessage.CancelledKeyCheck())
				// Focus goes back to "Save key" as the card goes (REQ-449-4).
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.checking);
		}),
	);

	it.effect('replaces the model pickers with a hint until a key is saved (REQ-300-1)', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsNoDeps, {});
			scene
				.shared(PreferencesNoDeps, english)
				.loaded('status', noKey)
				.loadFailed('models', new SettingsFailure({ reason: 'invalidKey' }))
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

	it.effect('shows the saved models in their pickers once a key is saved (REQ-030)', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsNoDeps, {});
			scene
				.shared(PreferencesNoDeps, english)
				.loaded('status', { hasKey: true, textModel: 'gpt-6-luna', imageModel: null })
				.loaded('models', { text: ['gpt-6-luna'], image: ['gpt-image-2.5-flare'] })
				.expect(Locator.text(m.keyBadgeSaved()))
				.toHaveText(m.keyBadgeSaved())
				.expect(HtmlLocator.role('combobox', { name: m.selectTextModel() }))
				.toHaveText('gpt-6-luna')
				.expect(HtmlLocator.role('combobox', { name: m.selectImageModel() }))
				.toHaveText(m.chooseModel())
				.expect(Locator.text(m.noKeyModelsHint()))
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
