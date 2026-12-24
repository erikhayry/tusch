import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { neededByAi } from '../settings/ai-setup';
import { ComposerMessage } from './composer/messages';
import { ComposerNoDeps } from './composer';

const ready: SettingsStatus = {
	hasKey: true,
	provider: 'openai',
	textModel: 'writer',
	imageModel: 'artist',
};
const noKey: SettingsStatus = { ...ready, hasKey: false };

const composer = Story.make(ComposerNoDeps, {
	title: 'New comic',
	mode: 'full',
	episodeOf: null,
	picking: false,
	choices: [],
	returnTo: { _tag: 'Library', params: {}, search: {} } as const,
}).pipe(
	Effect.map((s) =>
		s
			.shared(PreferencesNoDeps, {
				locale: 'en',
				theme: 'system',
				provider: 'openai',
				ai: true,
			} as const)
			.loaded('savedStyles', [])
			.loaded('status', noKey),
	),
);

describe('What the AI needs in New comic (#1001)', () => {
	it('is the key first, then both models, and nothing while the status is unknown', () => {
		const needed = (status: SettingsStatus) => neededByAi(AsyncResult.success(status));
		assert.strictEqual(needed(noKey), 'key');
		assert.strictEqual(needed({ ...ready, textModel: null }), 'models');
		assert.strictEqual(needed({ ...ready, imageModel: null }), 'models');
		assert.isNull(needed(ready));
		assert.isNull(neededByAi(AsyncResult.initial()));
	});

	it.effect("the models follow a saved key, and the key's dialog can't close theirs", () =>
		Effect.gen(function* () {
			const s = yield* composer;
			s.send(ComposerMessage.OpenedAiSetup({ step: 'key' })).expectNone();
			s.send(ComposerMessage.SavedAiKey({ modelsSaved: false })).expectNone();
			s.send(ComposerMessage.ClosedAiSetup({ step: 'key' })).expectNone();
			assert.strictEqual(s.model.settingUpAi, 'models');
			s.send(ComposerMessage.ClosedAiSetup({ step: 'models' })).expectExact(HtmlCommand.Focus);
			assert.isNull(s.model.settingUpAi);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('a key saved while the models already are closes the dialog', () =>
		Effect.gen(function* () {
			const s = yield* composer;
			s.send(ComposerMessage.OpenedAiSetup({ step: 'key' }));
			s.send(ComposerMessage.SavedAiKey({ modelsSaved: true })).expectExact(HtmlCommand.Focus);
			assert.isNull(s.model.settingUpAi);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);
});
