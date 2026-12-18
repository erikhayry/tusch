// #630: Tabs move by arrow keys and follow focus (the workspace's Pages, Panel and Cast
// tabs on narrow screens, #650).
import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { makeTabs } from 'effect/ui/kit';
import { TestHost } from 'effect/ui/testing';

const Region = Schema.Literals(['pages', 'panel', 'cast']);
const RegionTabs = makeTabs({ value: Region });
const tabs = Region.literals.map((value) => ({ value }));
const Message = UiSchema.TaggedEnum({ Opened: { region: Region } });

const Workspace = Html.component({
	name: 'Workspace',
	model: Schema.Struct({ region: Region }),
	message: Message,
}).make({
	init: () => ({ region: 'panel' as const }),
	update: { Opened: ($, { region }) => $.evolve({ region }) },
	view: (h, model) =>
		RegionTabs(h, {
			props: { value: model.region, tabs, activateOnFocus: true },
			onEmit: { Selected: ({ value }) => Message.Opened({ region: value }) },
			view: (parts) =>
				parts.root(h.div).children(
					parts
						.list(h.div.attr('aria-label', 'Workspace'))
						.children(
							tabs.map(({ value }) => parts.tab({ element: h.button, value }).children(value)),
						),
					tabs.map(({ value }) =>
						parts.panel({ element: h.div, value })?.children(`${value} region`),
					),
				),
		}),
});

const tab = (name: string) => HtmlLocator.role('tab', { name });

describe('Tabs (#630)', () => {
	it.effect('arrow keys move between tabs, wrap, and show the focused tab’s panel', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(Workspace, {});
			yield* play.focus(tab('panel'));
			yield* play.press('ArrowRight');
			yield* play.expect(tab('cast')).toBeFocused();
			yield* play.expect(tab('cast')).toHaveAttribute('aria-selected', 'true');
			yield* play.expect(HtmlLocator.role('tabpanel', { name: 'cast' })).toHaveText('cast region');
			// The last tab wraps to the first.
			yield* play.press('ArrowRight');
			yield* play.expect(tab('pages')).toBeFocused();
			yield* play.press('End');
			yield* play.expect(tab('cast')).toBeFocused();
			assert.strictEqual(play.root.model()?.region, 'cast');
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);
});
