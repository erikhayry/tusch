import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { TestClock } from 'effect/testing';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { HtmlLocator, HtmlPlay, HtmlScene } from 'effect/ui/html/testing';
import { Locator, Story, TestHost } from 'effect/ui/testing';
import { m } from '#lib/paraglide/messages.js';
import { ReadNotifyState, RequestNotify } from '#lib/client/notifications.ts';
import {
	type Activity,
	ActivityCard,
	ActivityCardEvents,
	ActivityCardMessage,
	formatElapsed,
	Settle,
} from './activity-card';
import { failureWords } from './failures';
import { NewKey, NewKeyEvents } from '../settings/new-key';

const running: Activity = {
	_tag: 'Running',
	description: 'Drawing panel 4',
	announcement: 'Drawing panel 4. This can take a couple of minutes.',
	note: 'Stay in this comic. Leaving cancels it.',
	notify: false,
};
const failed: Activity = {
	_tag: 'Failed',
	title: "Couldn't generate the image",
	message: 'OpenAI is busy or your limit is reached.',
	nextStep: 'Wait a minute and try again.',
	details: 'rate_limited',
};
const partial: Activity = {
	_tag: 'Partial',
	note: "Landscape didn't work.",
	retryLabel: 'Try again for landscape',
};

// The card can save a new key, so it needs a client even where no test sends one.
const host = Layer.merge(TestHost.layer(), FetchHttpClient.layer);

const button = (name: string) => HtmlLocator.role('button', { name });

describe('formatElapsed', () => {
	it('reads whole seconds as minutes and seconds', () => {
		assert.deepStrictEqual([0, 42, 60, 725].map(formatElapsed), ['0:00', '0:42', '1:00', '12:05']);
	});
});

describe('ActivityCard states (REQ-375-1)', () => {
	it.effect('leaves focus where the user moved it while the card settled (#840)', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ActivityCard, { activity: running });
			scene.resolve(Settle, ActivityCardMessage.Settled({ free: false })).expectNone();
		}),
	);

	it.effect(
		'running: says what is made, how long it has run and what leaving does; Cancel asks to stop',
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ActivityCard, { activity: running });
				scene
					.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(HtmlLocator.role('status'))
					.toHaveText(running.announcement)
					.expect(Locator.text(m.elapsedSoFar({ time: '0:00' })))
					.toHaveText(m.elapsedSoFar({ time: '0:00' }))
					.expect(Locator.text(running.note))
					.toHaveText(running.note)
					// A Play has no browser defaults: a click is what Enter and Space deliver.
					.click(button(m.cancelGeneration()))
					.emitted(ActivityCardEvents.Cancelled());
			}),
	);

	it.effect(
		'failed: announces the reason and next step, keeps the inputs, and offers Try again and Close',
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ActivityCard, { activity: failed });
				scene
					.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(HtmlLocator.role('alert'))
					.toHaveText(`${failed.title}${failed.message}${failed.nextStep}`)
					.expect(Locator.text(m.inputsKept()))
					.toHaveText(m.inputsKept())
					.expect(Locator.text('rate_limited'))
					.toBeAbsent()
					.click(button(m.tryAgain()))
					.emitted(ActivityCardEvents.TriedAgain())
					.click(button(m.close()))
					.emitted(ActivityCardEvents.Closed({}));
			}),
	);

	it.effect(
		'a failure with a new key field tries again once the key is accepted (REQ-1056-2)',
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ActivityCard, {
					activity: { ...failed, newKey: 'openai' },
				});
				scene
					.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
					.resolve(HtmlCommand.Focus, { found: true })
					.childEmit(NewKey, 'new-key', NewKeyEvents.Saved())
					.emitted(ActivityCardEvents.TriedAgain());
			}),
	);

	it('only a key that was not accepted gets the field (REQ-1056-5)', () => {
		assert.strictEqual(failureWords('notSetUp', 'google').newKey, 'google');
		assert.isUndefined(failureWords('rateLimited', 'openai').newKey);
		assert.isUndefined(failureWords('permission', 'openai').newKey);
	});

	// The details sit in a Kit Collapsible, a headless child a Scene doesn't run.
	it.effect('failed: "Show details" opens the technical details', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(ActivityCard, { activity: failed });
			yield* play.expect(button(m.showDetails())).toHaveAttribute('aria-expanded', 'false');
			yield* play.click(button(m.showDetails()));
			yield* play.expect(button(m.showDetails())).toHaveAttribute('aria-expanded', 'true');
			yield* play.expect(Locator.text('rate_limited')).toHaveText('rate_limited');
		}).pipe(Effect.scoped, Effect.provide(host)),
	);

	it.effect('failed with no details has no "Show details"', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ActivityCard, {
				activity: { ...failed, details: null },
			});
			scene
				.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(button(m.showDetails()))
				.toBeAbsent();
		}),
	);

	it.effect('partly done: says what didn\u2019t work and offers to try that part again', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ActivityCard, { activity: partial });
			scene
				.expect(HtmlLocator.role('status'))
				.toHaveText(partial.note)
				.click(button(partial.retryLabel))
				.emitted(ActivityCardEvents.TriedAgain());
		}),
	);
});

describe('ActivityCard notifications (REQ-92-1)', () => {
	const offering: Activity = { ...running, notify: true };
	const notifySwitch = HtmlLocator.role('switch', { name: m.notifyWhenDone() });

	it.effect('offers the switch without asking, asks once when turned on, then stays on', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ActivityCard, { activity: offering });
			scene
				.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
				.resolve(HtmlCommand.Focus, { found: true })
				.resolve(ReadNotifyState, 'off')
				.expect(notifySwitch)
				.toHaveAttribute('aria-checked', 'false')
				.click(notifySwitch)
				.expectExact(RequestNotify)
				.resolve(RequestNotify, 'on')
				.expect(notifySwitch)
				.toHaveAttribute('aria-checked', 'true')
				.expect(notifySwitch)
				.toHaveAttribute('aria-readonly', 'true');
		}),
	);

	it.effect('blocked notifications get a note and no switch; unsupported ones get nothing', () =>
		Effect.gen(function* () {
			const blocked = yield* HtmlScene.make(ActivityCard, { activity: offering });
			blocked
				.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
				.resolve(HtmlCommand.Focus, { found: true })
				.resolve(ReadNotifyState, 'blocked')
				.expect(notifySwitch)
				.toBeAbsent()
				.expect(Locator.text(m.notificationsBlocked()))
				.toHaveText(m.notificationsBlocked());
			const unsupported = yield* HtmlScene.make(ActivityCard, { activity: offering });
			unsupported
				.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
				.resolve(HtmlCommand.Focus, { found: true })
				.resolve(ReadNotifyState, 'unsupported')
				.expect(notifySwitch)
				.toBeAbsent()
				.expect(Locator.text(m.notificationsBlocked()))
				.toBeAbsent();
		}),
	);

	it.effect('a card that offers no switch never reads the permission', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ActivityCard, { activity: running });
			scene
				.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(notifySwitch)
				.toBeAbsent();
		}),
	);
});

describe('ActivityCard focus (REQ-375-2)', () => {
	it.effect('takes focus on Cancel while running, and on Try again once failed', () =>
		Effect.gen(function* () {
			const runningCard = yield* HtmlPlay.make(ActivityCard, { activity: running });
			// After a beat, so a second press of the key that started it can't cancel (REQ-032).
			yield* runningCard.expect(button(m.cancelGeneration())).toBeFocused(false);
			yield* TestClock.adjust('400 millis');
			yield* runningCard.expect(button(m.cancelGeneration())).toBeFocused();
			const failedCard = yield* HtmlPlay.make(ActivityCard, { activity: failed });
			yield* TestClock.adjust('400 millis');
			yield* failedCard.expect(button(m.tryAgain())).toBeFocused();
		}).pipe(Effect.scoped, Effect.provide(host)),
	);
});

describe('ActivityCard clock', () => {
	it.effect('ticks only while the request runs', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(ActivityCard, { activity: running });
			assert.deepStrictEqual(
				s
					.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
					.resolve(HtmlCommand.Focus, { found: true }).subscriptions,
				['elapsed'],
			);
			const done = yield* Story.make(ActivityCard, { activity: failed });
			assert.deepStrictEqual(
				done
					.resolve(Settle, ActivityCardMessage.Settled({ free: true }))
					.resolve(HtmlCommand.Focus, { found: true }).subscriptions,
				[],
			);
		}),
	);
});

// An owner as the workspace and the composer will be: the request is a Command in a fiber,
// Cancel interrupts it, and the Model ignores a repeat while it runs (REQ-032).
const OwnerMessage = UiSchema.TaggedEnum({
	ClickedGenerate: {},
	CancelledGeneration: {},
	SucceededGeneration: {},
});

class SlowRequest extends Command.Service<SlowRequest>()('test/SlowRequest', {
	success: OwnerMessage,
}) {
	static readonly layer = this.toLayer(() =>
		Effect.sleep('1 minute').pipe(Effect.as(OwnerMessage.SucceededGeneration())),
	);
}

const Owner = Html.component({
	name: 'Owner',
	model: Schema.Struct({ running: Schema.Boolean, runs: Schema.Number, done: Schema.Boolean }),
	message: OwnerMessage,
})
	.make({
		init: () => ({ running: false, runs: 0, done: false }),
		update: {
			ClickedGenerate: ($) =>
				$.model.running
					? $.model
					: $.evolve({ running: true, runs: (n) => n + 1, done: false }).run(SlowRequest.make()),
			CancelledGeneration: ($) => $.evolve({ running: false }).run(Command.interrupt(SlowRequest)),
			SucceededGeneration: ($) => $.evolve({ running: false, done: true }),
		},
		view: (h, model) =>
			h.div(
				h.button.on('click', OwnerMessage.ClickedGenerate()).children('Generate'),
				model.running
					? ActivityCard(h, {
							key: `run-${model.runs}`,
							props: { activity: running },
							onEmit: {
								Cancelled: () => OwnerMessage.CancelledGeneration(),
								TriedAgain: () => undefined,
								Closed: () => undefined,
							},
						})
					: null,
				h.p.children(model.done ? 'done' : h.isRunning(SlowRequest) ? 'busy' : 'idle'),
			),
	})
	.pipe(Component.provide(SlowRequest.layer));

const elapsed = (time: string) => Locator.text(m.elapsedSoFar({ time }));

describe('An AI request with its card', () => {
	it.effect('Cancel stops the request and its clock', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(Owner, {});
			yield* play.click(button('Generate'));
			yield* TestClock.adjust('3 seconds');
			yield* play.expect(elapsed('0:03')).toHaveText(m.elapsedSoFar({ time: '0:03' }));
			yield* play.click(button(m.cancelGeneration()));
			yield* play.expect(HtmlLocator.role('status')).toBeAbsent();
			yield* play.expect(Locator.text('idle')).toHaveText('idle');
			// Past when the request would have answered: nothing arrives.
			yield* TestClock.adjust('2 minutes');
			yield* play.expect(Locator.text('idle')).toHaveText('idle');
			// A new request starts its clock again from 0:00.
			yield* play.click(button('Generate'));
			yield* play.expect(elapsed('0:00')).toHaveText(m.elapsedSoFar({ time: '0:00' }));
		}).pipe(Effect.scoped, Effect.provide(host)),
	);

	it.effect('a second Generate while one runs starts nothing (REQ-032)', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(Owner, {});
			yield* play.click(button('Generate'));
			yield* TestClock.adjust('5 seconds');
			yield* play.click(button('Generate'));
			assert.strictEqual(play.root.model()?.runs, 1);
			// The clock carried on: the repeat didn't restart the card.
			yield* TestClock.adjust('1 second');
			yield* play.expect(elapsed('0:06')).toHaveText(m.elapsedSoFar({ time: '0:06' }));
			yield* TestClock.adjust('1 minute');
			yield* play.expect(Locator.text('done')).toHaveText('done');
		}).pipe(Effect.scoped, Effect.provide(host)),
	);
});
