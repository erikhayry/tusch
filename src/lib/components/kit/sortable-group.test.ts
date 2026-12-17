// #630: SortableGroup moves a row between two lists by keyboard (the storyboard's
// "Move to…" path, REQ-037).
import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { SortableGroup } from 'effect/ui/kit';
import { TestHost } from 'effect/ui/testing';

const List = Schema.Struct({ id: Schema.String, items: Schema.Array(Schema.String) });
const Place = Schema.Struct({ list: Schema.String, index: Schema.Number });
const Message = UiSchema.TaggedEnum({ MovedRow: { from: Place, to: Place } });

const Board = Html.component({
	name: 'Board',
	model: Schema.Struct({ lists: Schema.Array(List) }),
	message: Message,
}).make({
	init: () => ({
		lists: [
			{ id: 'page-1', items: ['a', 'b'] },
			{ id: 'page-2', items: [] },
		],
	}),
	update: {
		MovedRow: ($, { from, to }) => {
			const lists = $.model.lists.map((list) => ({ ...list, items: [...list.items] }));
			const source = lists.find(({ id }) => id === from.list);
			const target = lists.find(({ id }) => id === to.list);
			const [row] = source?.items.splice(from.index, 1) ?? [];
			if (row !== undefined) {
				target?.items.splice(to.index, 0, row);
			}
			return { lists };
		},
	},
	view: (h, model) =>
		SortableGroup(h, {
			props: { lists: model.lists },
			onEmit: ({ from, to }) => Message.MovedRow({ from, to }),
			view: (sortable) =>
				sortable.root(h.div).children(
					model.lists.map((list) =>
						sortable
							.list({ element: h.ul.attr('aria-label', list.id), id: list.id })
							.children(
								list.items.map((row) =>
									sortable
										.item({ element: h.li, id: row })
										.children(
											sortable
												.handle({ element: h.button, id: row })
												.attr('aria-label', `Move ${row}`),
											row,
										),
								),
							),
					),
					sortable.status(h.div).children(sortable.announcement?._tag ?? ''),
				),
		}),
});

const handle = (row: string) => HtmlLocator.role('button', { name: `Move ${row}` });

describe('SortableGroup (#630)', () => {
	it.effect('moves a row into an empty list by keyboard and keeps focus on it', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(Board, {});
			// Enter or Space on a native button arrives as its `click`, which the test host
			// leaves to the browser, so activation is `click` (styling.md, "Kit notes").
			yield* play.focus(handle('a'));
			yield* play.click(handle('a'));
			yield* play.press('ArrowRight');
			yield* play.click(handle('a'));
			assert.deepStrictEqual(play.root.model()?.lists, [
				{ id: 'page-1', items: ['b'] },
				{ id: 'page-2', items: ['a'] },
			]);
			yield* play.expect(handle('a')).toBeFocused();
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);
});
