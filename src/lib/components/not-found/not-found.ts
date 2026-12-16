import { Schema } from 'effect';
import { Head } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute, type Missing, MissingSchema } from '#lib/routes.ts';

const REASON: Record<Missing, () => string> = {
	address: m.addressNotFound,
	comic: m.comicNotFound,
	panel: m.panelNotFound,
	page: m.pageNotFound,
	character: m.characterNotFound,
};

/**
 * Not found (REQ-024). It links back to the comic when only something in it is missing,
 * and to the Library otherwise.
 */
export const NotFound = Html.component({
	name: 'NotFound',
	props: Schema.Struct({ missing: MissingSchema, comicId: Schema.NullOr(Schema.String) }),
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	head: () => [Head.title(m.notFoundTitle())],
	view: (h) => {
		const { missing, comicId } = h.props;
		const back =
			comicId === null
				? h.a.attr('href', AppRoute.Library.href()).children(m.backToLibrary())
				: h.a.attr('href', AppRoute.Comic.href({ params: { comicId } })).children(m.backToComic());
		return h.section(h.h1(m.notFoundTitle()), h.p(REASON[missing]()), h.p(back));
	},
});
