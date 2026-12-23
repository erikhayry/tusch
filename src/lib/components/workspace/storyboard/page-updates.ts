// Folding, adding and deleting pages.
import { AsyncResult } from 'effect/reactivity';
import { Command, Router } from 'effect/ui';
import { isEmptyPage, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { AddPage, DeletePage } from '#lib/features/pages/client/page-commands.ts';
import { SaveFoldedPages } from '#lib/features/settings/client/folded-pages.ts';
import { AppRoute } from '#lib/routes.ts';
import { StoryboardDef, StoryboardEvents, StoryboardMessage } from './model';
import { AddPageButton, REDRAWN, focusOn, thumbRef } from './focus';

/** How a page change ends: a move answers with the panel it moved, for focus to follow. */
export const pageEnds = (panelId: string | null) =>
	Command.match({
		onSuccess: () =>
			panelId === null ? StoryboardMessage.ChangedPages() : StoryboardMessage.Moved({ panelId }),
		onFailure: () => StoryboardMessage.FailedPages(),
	});

export const Navigation = Router.navigable(AppRoute);

/** The folded pages: those folded since the list opened, else what this browser kept (#892). */
export const foldedOf = (
	toggled: ReadonlyArray<number> | null,
	stored: AsyncResult.AsyncResult<ReadonlyArray<number>, unknown>,
): ReadonlyArray<number> => toggled ?? (AsyncResult.isSuccess(stored) ? stored.value : []);

/** The pages: folding, adding and deleting them, and the cover's row. */
export const pageUpdates = {
	AskedFocus: StoryboardDef.update('AskedFocus', ($, { target }) =>
		$.run(focusOn(thumbRef(target))),
	),
	// A page folds open or shut, and the list keeps it for this comic (#892).
	ToggledPage: StoryboardDef.update('ToggledPage', ($, { page }) => {
		const was = foldedOf($.model.folded, $.queries.folded);
		const pages = was.includes(page)
			? was.filter((at) => at !== page)
			: [...was, page].toSorted((a, b) => a - b);
		return $.evolve({ folded: () => pages }).run(
			SaveFoldedPages.make({ comicId: $.props.comic.id, pages }).pipe(
				Command.as(StoryboardMessage.SavedFolded()),
			),
		);
	}),
	SavedFolded: StoryboardDef.update('SavedFolded', ($) => $.model),
	ChoseCover: StoryboardDef.update('ChoseCover', ($) => $.emit(StoryboardEvents.ChoseCover())),
	PressedAddPage: StoryboardDef.update('PressedAddPage', ($) =>
		$.model.pagesBusy
			? $.model
			: $.evolve({ pagesBusy: true, pagesFailed: false }).run(
					AddPage.make({ comicId: $.props.comic.id }).pipe(
						pageEnds(null),
						Command.afterRefetch(REDRAWN),
					),
				),
	),
	// The page's own button is gone: focus goes to Add page, at the end of the pages.
	ChangedPages: StoryboardDef.update('ChangedPages', ($) => {
		const deleted = $.model.deletingPage !== null;
		const next = $.evolve({ pagesBusy: false, deletingPage: () => null });
		return deleted ? next.run(focusOn(AddPageButton)) : next;
	}),
	FailedPages: StoryboardDef.update('FailedPages', ($) =>
		$.evolve({ pagesBusy: false, pagesFailed: true, deletingPage: () => null }),
	),
	// A drag is for wide screens only (REQ-713-7): leaving that size ends one under way.
	ChangedWide: StoryboardDef.update('ChangedWide', ($, { wide }) =>
		$.evolve({ wide: () => wide, drag: () => (wide ? $.model.drag : null) }),
	),
	// The page tools' Delete page, asked and confirmed there: the address loses its value at once,
	// so a reload deletes nothing more, and only an empty page goes (REQ-593-8).
	ArrivedToDelete: StoryboardDef.update('ArrivedToDelete', ($, { page }) => {
		const { comic } = $.props;
		const cleared = Navigation.Comic.replace({ params: { comicId: comic.id } }).pipe(
			Command.asNoop,
		);
		const at = page - 1;
		const target = pagesOf(comic)[at];
		if (target === undefined || !isEmptyPage(target) || $.model.pagesBusy) {
			return $.run(cleared);
		}
		return $.evolve({ pagesBusy: true, pagesFailed: false, deletingPage: () => at }).run(
			cleared,
			DeletePage.make({ comicId: comic.id, page: at }).pipe(
				pageEnds(null),
				Command.afterRefetch(REDRAWN),
			),
		);
	}),
};
