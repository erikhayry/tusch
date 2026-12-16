import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';

export const App = Html.component({
	name: 'App',
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => h.main(h.h1(m.tusch())),
});
