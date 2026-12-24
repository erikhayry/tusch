import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Story } from 'effect/ui/testing';
import { SaveAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { AiLoopMessage, AiLoopNoDeps } from './ai-loop';

describe('AiLoop (#880)', () => {
	it.effect('REQ-880-5: a switch saves at once, and shows the choice before it is read back', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(AiLoopNoDeps, {}).pipe(
				Effect.map((made) =>
					made
						.shared(PreferencesNoDeps, {
							locale: 'en',
							theme: 'system',
							provider: 'openai',
							ai: true,
						})
						.loaded('saved', { askBeforeDrawing: true, checkAfterDrawing: true }),
				),
			);
			const toggled = AiLoopMessage.Toggled({ setting: 'askBeforeDrawing' });
			s.send(toggled).expectExact(SaveAiLoop);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				setting: 'askBeforeDrawing',
				on: false,
			});
			assert.deepStrictEqual(s.model.picked, { askBeforeDrawing: false });
			s.resolve(SaveAiLoop, undefined).send(toggled).expectExact(SaveAiLoop);
			assert.deepStrictEqual(s.pending[0]?.command.args, { setting: 'askBeforeDrawing', on: true });
			s.resolve(SaveAiLoop, undefined);
		}),
	);
});
