// #630: an AI Command is cancelled by interrupting its fiber, and a repeat while it runs
// is ignored by the Model, since no overlap mode ignores one (REQ-032, styling.md "Kit
// notes").
import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { TestClock } from 'effect/testing';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Story, TestHost } from 'effect/ui/testing';

const Status = Schema.Literals(['idle', 'running', 'done', 'cancelled']);
const Message = UiSchema.TaggedEnum({
	ClickedGenerate: {},
	ClickedCancel: {},
	SucceededGenerate: {},
});

const GENERATE_IMAGE = 'kit-proof/GenerateImage';

/** Stands in for an AI request: it answers after ten seconds of the test's clock. */
class GenerateImage extends Command.Service<GenerateImage>()(GENERATE_IMAGE, {
	success: Message,
}) {
	static readonly layer = this.toLayer(() =>
		Effect.sleep('10 seconds').pipe(Effect.as(Message.SucceededGenerate())),
	);
}

const Generator = Html.component({
	name: 'Generator',
	model: Schema.Struct({ status: Status, runs: Schema.Number }),
	message: Message,
})
	.make({
		init: () => ({ status: 'idle' as const, runs: 0 }),
		update: {
			// The Model, not the Command, ignores a repeat: `update` would otherwise apply it.
			ClickedGenerate: ($) =>
				$.model.status === 'running'
					? $.model
					: $.evolve({ status: 'running', runs: $.model.runs + 1 }).run(GenerateImage.make()),
			ClickedCancel: ($) => $.evolve({ status: 'cancelled' }).run(Command.interrupt(GenerateImage)),
			SucceededGenerate: ($) => $.evolve({ status: 'done' }),
		},
		view: (h, model) =>
			h.div(
				h.button.on('click', Message.ClickedGenerate()).children('Generate'),
				h.button
					.disabled(!h.isRunning(GenerateImage))
					.on('click', Message.ClickedCancel())
					.children('Cancel generation'),
				h.p.attr('role', 'status').children(model.status),
			),
	})
	.pipe(Component.provide(GenerateImage.layer));

const generate = HtmlLocator.role('button', { name: 'Generate' });
const cancel = HtmlLocator.role('button', { name: 'Cancel generation' });

describe('Command cancel (#630)', () => {
	it.effect('Cancel interrupts the run: its answer never arrives', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(Generator, {});
			yield* play.click(generate);
			yield* play.expect(cancel).toBeDisabled(false);
			yield* play.click(cancel);
			yield* TestClock.adjust('10 seconds');
			yield* play.expect(HtmlLocator.role('status')).toHaveText('cancelled');
			yield* play.expect(cancel).toBeDisabled();
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);

	it.effect('a second Generate while one runs starts nothing (REQ-032)', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(Generator, {});
			yield* play.click(generate);
			yield* play.click(generate);
			assert.strictEqual(play.root.model()?.runs, 1);
			yield* TestClock.adjust('10 seconds');
			yield* play.expect(HtmlLocator.role('status')).toHaveText('done');
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);
});

describe('Generate guard as a property (#630, REQ-032)', () => {
	it.effect('in any order of clicks and answers, at most one run is ever pending', () =>
		Story.check(
			Generator,
			{},
			{
				messages: Schema.Union([Message.cases.ClickedGenerate, Message.cases.ClickedCancel]),
				commands: [[GenerateImage, { success: Message.cases.SucceededGenerate }]],
				invariant: (story) => {
					const runs = story.pending.filter(({ command }) => command.name === GENERATE_IMAGE);
					return runs.length <= 1 && (story.model.status === 'running') === (runs.length === 1);
				},
			},
		),
	);
});
