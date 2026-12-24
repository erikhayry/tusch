import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { FirstRunMessage, FirstRunNoDeps } from './first-run';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const noKey: SettingsStatus = {
	hasKey: false,
	provider: 'openai',
	textModel: null,
	imageModel: null,
};

const firstRun = (status: SettingsStatus = noKey) =>
	Story.make(FirstRunNoDeps, {}).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english).loaded('status', status)),
	);

/** The composer, opened with the cursor in its source field. */
const FROM_FIRST_RUN = { _tag: 'Composer', params: {}, search: { from: 'first-run' } };

/** Where the pending push goes. */
const pushed = (s: { pending: ReadonlyArray<{ command: { args: unknown } }> }) =>
	(s.pending[0]?.command.args as { route?: unknown } | undefined)?.route;

describe('FirstRun', () => {
	it.effect('opens the key step in place when no key is saved (REQ-234-1)', () =>
		Effect.gen(function* () {
			const s = yield* firstRun();
			s.send(FirstRunMessage.ChoseAi()).expectNone();
			assert.isTrue(s.model.keyStep);
		}),
	);

	it.effect('opens the composer at once when a key is saved', () =>
		Effect.gen(function* () {
			const s = yield* firstRun({
				hasKey: true,
				provider: 'openai',
				textModel: 't',
				imageModel: 'i',
			});
			s.send(FirstRunMessage.ChoseAi()).expectExact(Router.Push);
			assert.deepStrictEqual(pushed(s), FROM_FIRST_RUN);
			s.resolve(Router.Push, 'navigated');
			assert.isFalse(s.model.keyStep);
		}),
	);

	it.effect('asks for models after a new key, then opens the composer (REQ-234-3)', () =>
		Effect.gen(function* () {
			const s = yield* firstRun();
			s.send(FirstRunMessage.ChoseAi()).send(FirstRunMessage.SavedKey({ modelsSaved: false }));
			s.expectNone();
			assert.isTrue(s.model.modelsDialog);
			s.send(FirstRunMessage.ClosedModelsDialog()).expectExact(Router.Push);
			assert.deepStrictEqual(pushed(s), FROM_FIRST_RUN);
			s.resolve(Router.Push, 'navigated');
			assert.isFalse(s.model.modelsDialog);
		}),
	);

	it.effect('opens the composer straight after a key when models are saved (REQ-480-3)', () =>
		Effect.gen(function* () {
			const s = yield* firstRun();
			s.send(FirstRunMessage.ChoseAi())
				.send(FirstRunMessage.SavedKey({ modelsSaved: true }))
				.expectExact(Router.Push)
				.resolve(Router.Push, 'navigated');
			assert.isFalse(s.model.modelsDialog);
		}),
	);
});
