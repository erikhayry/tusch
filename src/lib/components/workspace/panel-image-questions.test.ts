// The AI asks before it draws a panel (#880): the Redraw box's Next, its questions and Draw.
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import type { PanelQuestion } from '#lib/features/panels/contracts/panel-questions.ts';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { sceneWithAnswers, withAnswers } from './panel-answers';
import { PanelImageEvents, PanelImageMessage } from './panel-image/model';
import { PanelImageNoDeps } from './panel-image';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const first = comic?.panels[0];
const PANEL = first?.id ?? '';

const QUESTIONS: PanelQuestion[] = [
	{
		question: 'Her hood: up or down?',
		answers: [
			{ text: 'Up', scene: null },
			{ text: 'Down', scene: 'Her hood is down.' },
		],
	},
	{
		question: 'How heavy is the rain?',
		answers: [
			{ text: 'Heavy', scene: null },
			{ text: 'A storm', scene: null },
		],
	},
];
const ASKED = { plan: 'Ida on the pier at night.', questions: QUESTIONS };

const stage = (askBeforeDrawing = true, panelId = PANEL) =>
	Story.make(PanelImageNoDeps, { comic: comic as Comic, panelId }).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing, checkAfterDrawing: false }),
		),
	);

/** The box on panel 1 with a brief typed, sent with Next: the AI is reading it. */
const sentBrief = Effect.gen(function* () {
	const s = yield* stage();
	s.send(PanelImageMessage.ToggledDrawer())
		.send(PanelImageMessage.ChangedInstructions({ text: 'A rainy night' }))
		.send(PanelImageMessage.Submitted())
		.resolve(HtmlCommand.Focus, { found: true });
	return s;
});
type Stage = Effect.Success<typeof sentBrief>;

/** The questions on screen, with focus on the first answer. */
const asked = sentBrief.pipe(
	Effect.map((s) =>
		s.resolve(AskPanelQuestions, ASKED).resolve(HtmlCommand.Focus, { found: true }),
	),
);

/** What the drawing that just started was asked for; the request is then ended. */
const drawn = (s: Stage, panelId = PANEL) => {
	s.expectExact(CreatePanelImage);
	s.emitted(PanelImageEvents.Drawing({ panelId }));
	const sent = s.pending[0]?.command.args;
	s.fail(CreatePanelImage, new GenerationFailure({ reason: 'connection', details: null })).emitted(
		PanelImageEvents.Drawing({ panelId: null }),
	);
	return sent;
};

const BRIEF = {
	comicId: comic?.id,
	panelId: PANEL,
	instructions: 'A rainy night',
	useCurrentImage: true,
};

describe('PanelImage questions (#880)', () => {
	it.effect(
		'REQ-880-1: Next has the AI read the brief once, and nothing to ask waits for Draw',
		() =>
			Effect.gen(function* () {
				const s = yield* sentBrief;
				assert.strictEqual(s.model.drawer?.step._tag, 'Reading');
				s.expectExact(AskPanelQuestions);
				assert.deepStrictEqual(s.pending[0]?.command.args, { ...BRIEF, references: [] });
				// A repeat while it reads starts nothing (REQ-032).
				s.keepPending(AskPanelQuestions).send(PanelImageMessage.Submitted());
				assert.strictEqual(s.pending.length, 1);
				s.resolve(AskPanelQuestions, { plan: 'The scene.', questions: [] });
				// The plan is there to approve, with focus on Draw, and nothing is drawn yet (#980).
				assert.deepStrictEqual(s.model.drawer?.step, {
					_tag: 'Questions',
					plan: 'The scene.',
					questions: [],
					picks: [],
					framing: false,
				});
				s.expectExact(HtmlCommand.Focus).resolve(HtmlCommand.Focus, { found: true });
				s.send(PanelImageMessage.Submitted());
				assert.deepStrictEqual(drawn(s), {
					request: { ...BRIEF, variant: null, photos: [], references: [] },
				});
			}),
	);

	it.effect('REQ-880-2: Draw sends the picked answers in the instruction and the scene', () =>
		Effect.gen(function* () {
			const s = yield* asked;
			const step = s.model.drawer?.step;
			assert.deepStrictEqual(step?._tag === 'Questions' ? [step.plan, step.picks] : null, [
				ASKED.plan,
				[0, 0],
			]);
			s.send(PanelImageMessage.PickedAnswer({ question: 0, answer: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.Submitted());
			assert.deepStrictEqual(drawn(s), {
				request: {
					...BRIEF,
					instructions: 'A rainy night\nHer hood: up or down? Down\nHow heavy is the rain? Heavy',
					variant: null,
					photos: [],
					references: [],
					scene: `${first?.visualDescription} Her hood is down.`,
				},
			});
		}),
	);

	it.effect('REQ-880-3: Skip questions draws with the recommendations, whatever was picked', () =>
		Effect.gen(function* () {
			const s = yield* asked;
			s.send(PanelImageMessage.PickedAnswer({ question: 0, answer: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.SkippedQuestions());
			assert.deepStrictEqual(drawn(s), {
				request: {
					...BRIEF,
					instructions: 'A rainy night\nHer hood: up or down? Up\nHow heavy is the rain? Heavy',
					variant: null,
					photos: [],
					references: [],
				},
			});
		}),
	);

	it.effect('REQ-880-4: Cancel while the AI reads goes back to the brief as it was', () =>
		Effect.gen(function* () {
			const s = yield* sentBrief;
			s.keepPending(AskPanelQuestions)
				.send(PanelImageMessage.WentBackToBrief())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(
				[s.model.drawer?.step._tag, s.model.drawer?.instructions, s.pending.length],
				['Brief', 'A rainy night', 0],
			);
			// An answer that was already on its way changes nothing.
			s.send(PanelImageMessage.GotQuestions(ASKED));
			assert.strictEqual(s.model.drawer?.step._tag, 'Brief');
		}),
	);

	it.effect('REQ-980-1: "Change the brief" goes back to it from the plan, and draws nothing', () =>
		Effect.gen(function* () {
			const s = yield* sentBrief;
			s.resolve(AskPanelQuestions, { plan: 'The scene.', questions: [] })
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.WentBackToBrief())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(
				[s.model.drawer?.step._tag, s.model.drawer?.instructions, s.pending.length],
				['Brief', 'A rainy night', 0],
			);
		}),
	);

	it.effect('REQ-880-6: a brief that could not be read waits for Draw too', () =>
		Effect.gen(function* () {
			const s = yield* sentBrief;
			s.resolve(AskPanelQuestions, { plan: '', questions: [] }).resolve(HtmlCommand.Focus, {
				found: true,
			});
			assert.strictEqual(s.model.drawer?.step._tag, 'Questions');
			assert.strictEqual(s.pending.length, 0);
			s.send(PanelImageMessage.Submitted());
			assert.deepStrictEqual(drawn(s), {
				request: { ...BRIEF, variant: null, photos: [], references: [] },
			});
		}),
	);

	it.effect('closing the box while the AI reads ends the reading', () =>
		Effect.gen(function* () {
			const s = yield* sentBrief;
			s.keepPending(AskPanelQuestions)
				.send(PanelImageMessage.ClosedDrawer())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual([s.model.drawer, s.pending.length], [null, 0]);
		}),
	);

	it.effect('REQ-880-5: with "Ask before drawing" off, the box draws at once', () =>
		Effect.gen(function* () {
			const s = yield* stage(false);
			s.send(PanelImageMessage.ToggledDrawer()).send(PanelImageMessage.Submitted());
			assert.deepStrictEqual(drawn(s), {
				request: { ...BRIEF, instructions: '', variant: null, photos: [], references: [] },
			});
		}),
	);

	it.effect('the cover is drawn without questions', () =>
		Effect.gen(function* () {
			const s = yield* stage(true, COVER_ID);
			s.send(PanelImageMessage.ToggledDrawer()).send(PanelImageMessage.Submitted());
			assert.deepStrictEqual(drawn(s, COVER_ID), {
				request: {
					...BRIEF,
					panelId: COVER_ID,
					instructions: '',
					variant: null,
					photos: [],
					references: [],
				},
			});
		}),
	);

	it('writes nothing into an instruction or a scene when there is nothing to add', () => {
		assert.strictEqual(withAnswers('  As typed ', [], []), '  As typed ');
		assert.strictEqual(withAnswers('', QUESTIONS, [1, 1]).split('\n').length, 2);
		assert.isUndefined(sceneWithAnswers('A pier.', QUESTIONS, [0, 1]));
		assert.strictEqual(sceneWithAnswers('A pier.', QUESTIONS, [1, 0]), 'A pier. Her hood is down.');
	});
});
