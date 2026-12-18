// The Menu story both Menu proofs use (#630): a panel's "More" menu.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';

const items = [
	{ value: 'duplicate', label: 'Duplicate' },
	{ value: 'move', label: 'Move to…' },
	{ value: 'delete', label: 'Delete' },
];
const Message = UiSchema.TaggedEnum({
	OpenedMenu: {},
	ClosedMenu: {},
	PickedAction: { action: Schema.String },
});

export const PanelActions = Html.component({
	name: 'PanelActions',
	model: Schema.Struct({ open: Schema.Boolean, picked: Schema.NullOr(Schema.String) }),
	message: Message,
}).make({
	init: () => ({ open: false, picked: null }),
	update: {
		OpenedMenu: ($) => $.evolve({ open: true }),
		ClosedMenu: ($) => $.evolve({ open: false }),
		PickedAction: ($, { action }) => $.evolve({ picked: action }),
	},
	view: (h, model) =>
		Menu(h, {
			props: { open: model.open, items },
			onEmit: {
				RequestedOpen: () => Message.OpenedMenu(),
				RequestedClose: () => Message.ClosedMenu(),
				Picked: ({ value }) => Message.PickedAction({ action: value }),
				Highlighted: () => undefined,
				RequestedQuery: () => undefined,
				Settled: () => undefined,
			},
			view: (menu) =>
				h.div(
					menu.trigger({ element: h.button }).children('More'),
					menu
						.positioner(h.div)
						.children(
							menu
								.popup(h.div)
								.children(
									items.map(({ value, label }) =>
										menu.item({ element: h.div, value }).children(label),
									),
								),
						),
				),
		}),
});
