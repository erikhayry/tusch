import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';

// The Library at `/`. Until comics can be stored (#625) and listed (#638) it is always
// empty; the first-run choice replaces the empty line in #631.
export const Library = Html.component({
	name: 'Library',
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => h.main(h.h1(m.yourComics()), h.p(m.emptyLibrary())),
});
