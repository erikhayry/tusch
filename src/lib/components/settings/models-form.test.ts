import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Story } from 'effect/ui/testing';
import { SaveModels } from '#lib/features/settings/client/settings-api.ts';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ModelsFormEvents, ModelsFormMessage, ModelsFormNoDeps } from './models-form';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const withKey: SettingsStatus = {
	hasKey: true,
	provider: 'openai',
	textModel: null,
	imageModel: null,
};

/** The form on Settings, with its two queries answered. */
const modelsForm = (
	status: SettingsStatus = withKey,
	models: { text: string[]; image: string[] } = { text: ['t'], image: ['i'] },
) =>
	Story.make(ModelsFormNoDeps, { place: 'page' }).pipe(
		Effect.map((s) =>
			s.shared(PreferencesNoDeps, english).loaded('status', status).loaded('models', models),
		),
	);

describe('ModelsForm', () => {
	it.effect('saves the models picked, or says both are needed (REQ-030)', () =>
		Effect.gen(function* () {
			const s = yield* modelsForm();
			s.send(ModelsFormMessage.PickedModel({ kind: 'textModel', model: 't' }))
				.send(ModelsFormMessage.SubmittedModels())
				.expectNone();
			assert.strictEqual(s.model.modelsNotice, 'missing');
			s.send(ModelsFormMessage.PickedModel({ kind: 'imageModel', model: 'i' }))
				.send(ModelsFormMessage.SubmittedModels())
				.expectExact(SaveModels);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				models: { textModel: 't', imageModel: 'i' },
			});
			// Saved, it tells its owner, so the models dialog closes (REQ-480-1).
			s.resolve(SaveModels, { textModel: 't', imageModel: 'i' }).emitted(ModelsFormEvents.Saved());
			assert.strictEqual(s.model.modelsNotice, 'saved');
		}),
	);

	it.effect('keeps a saved model when only the other one is picked', () =>
		Effect.gen(function* () {
			const s = yield* modelsForm({
				...withKey,
				textModel: 'saved-text',
				imageModel: 'saved-image',
			});
			s.send(ModelsFormMessage.PickedModel({ kind: 'imageModel', model: 'new-image' }))
				.send(ModelsFormMessage.SubmittedModels())
				.expectExact(SaveModels);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				models: { textModel: 'saved-text', imageModel: 'new-image' },
			});
			s.resolve(SaveModels, { textModel: 'saved-text', imageModel: 'new-image' }).emitted(
				ModelsFormEvents.Saved(),
			);
		}),
	);

	it.effect('shows the saved models in their pickers (REQ-030)', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ModelsFormNoDeps, { place: 'page' });
			scene
				.shared(PreferencesNoDeps, english)
				.loaded('status', {
					hasKey: true,
					provider: 'openai',
					textModel: 'gpt-6-luna',
					imageModel: null,
				})
				.loaded('models', { text: ['gpt-6-luna'], image: ['gpt-image-2.5-flare'] })
				.expect(HtmlLocator.role('combobox', { name: m.selectTextModel() }))
				.toHaveText('gpt-6-luna')
				.expect(HtmlLocator.role('combobox', { name: m.selectImageModel() }))
				.toHaveText(m.chooseModel());
		}),
	);
});
