import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Head } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { ListComics } from '#lib/features/comics/client/list-comics.ts';
import { m } from '#lib/paraglide/messages.js';

// The Library at `/`; the App provides its query. It lists the stored comics in #638; until then it says when
// there are none, and the first-run choice replaces that line in #631.
export const Library = Html.component({
	name: 'Library',
	model: Schema.Struct({}),
	message: Schema.Never,
	queries: { comics: { query: ListComics, args: () => ({}) } },
}).make({
	init: () => ({}),
	update: ($) => $.model,
	head: () => [Head.title(m.yourComics())],
	view: (h) =>
		h.section(
			h.h1(m.yourComics()),
			AsyncResult.match(h.queries.comics, {
				onInitial: () => null,
				onFailure: () => h.p.attr('role', 'alert').children(m.comicsUnreadable()),
				onSuccess: ({ value }) => (value.length === 0 ? h.p(m.emptyLibrary()) : null),
			}),
		),
});
