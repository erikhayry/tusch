// The story both AlertDialog proofs use (#630): a removal that asks first, whose
// confirm button repeats the action (forms.md, "Loading and errors").
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { AlertDialog } from 'effect/ui/kit';

const Message = UiSchema.TaggedEnum({
	RequestedOpenConfirm: {},
	RequestedCloseConfirm: {},
	ConfirmedDelete: {},
});

export const DeleteComic = Html.component({
	name: 'DeleteComic',
	model: Schema.Struct({ confirming: Schema.Boolean, deleted: Schema.Boolean }),
	message: Message,
}).make({
	init: () => ({ confirming: false, deleted: false }),
	update: {
		RequestedOpenConfirm: ($) => $.evolve({ confirming: true }),
		RequestedCloseConfirm: ($) => $.evolve({ confirming: false }),
		ConfirmedDelete: ($) => $.evolve({ confirming: false, deleted: true }),
	},
	view: (h, model) =>
		AlertDialog(h, {
			props: { open: model.confirming },
			onEmit: {
				RequestedOpen: () => Message.RequestedOpenConfirm(),
				RequestedClose: () => Message.RequestedCloseConfirm(),
				Settled: () => undefined,
			},
			view: (dialog) =>
				h.div(
					dialog.trigger(h.button).children('Delete comic'),
					dialog
						.portal(h.div)
						?.children(
							dialog
								.popup(h.div)
								.children(
									dialog.title(h.h2).children('Delete this comic?'),
									dialog.description(h.p).children('Its pages and pictures go too.'),
									dialog.initialFocus(dialog.close(h.button)).children('Cancel'),
									h.button.on('click', Message.ConfirmedDelete()).children('Delete comic'),
								),
						),
				),
		}),
});
