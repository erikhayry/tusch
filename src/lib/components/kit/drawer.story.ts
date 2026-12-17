// The Drawer story (#630): Comic details as a bottom sheet on a narrow screen.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Drawer } from 'effect/ui/kit';

const Message = UiSchema.TaggedEnum({ RequestedOpenSheet: {}, RequestedCloseSheet: {} });

export const ComicDetailsSheet = Html.component({
	name: 'ComicDetailsSheet',
	model: Schema.Struct({ open: Schema.Boolean }),
	message: Message,
}).make({
	init: () => ({ open: false }),
	update: {
		RequestedOpenSheet: ($) => $.evolve({ open: true }),
		RequestedCloseSheet: ($) => $.evolve({ open: false }),
	},
	view: (h, model) =>
		Drawer(h, {
			props: { open: model.open, swipeDirection: 'down' },
			onEmit: {
				RequestedOpen: () => Message.RequestedOpenSheet(),
				RequestedClose: () => Message.RequestedCloseSheet(),
				Snapped: () => undefined,
				Settled: () => undefined,
			},
			view: (drawer) =>
				h.div(
					drawer.trigger(h.button).children('Comic details'),
					drawer
						.portal(h.div)
						?.children(
							drawer.backdrop(h.div),
							drawer
								.viewport(h.div)
								.children(
									drawer
										.popup(h.div)
										.children(
											drawer.title(h.h2).children('Comic details'),
											drawer.content(h.div).children(h.label.children('Title', h.input)),
											drawer.close(h.button).children('Close'),
										),
								),
						),
				),
		}),
});
