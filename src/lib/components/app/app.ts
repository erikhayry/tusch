import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { Library } from '../library/library';

// The root. Routes and the shared shell come in #627; until then every address shows
// the Library.
export const App = Html.component({
	name: 'App',
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => Library(h, {}),
});
