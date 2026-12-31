// The Library's side panel (#787): the wordmark, Import, Settings and the filters.
import { AsyncResult } from 'effect/reactivity';
import { RadioGroup } from 'effect/ui/kit';
import { FileUp, Settings as SettingsIcon } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { SETTINGS_DIALOG_ID } from '../../settings/settings';
import { HeaderHeight } from '../../header/header-height';
import { icon } from '../../icon/icon';
import styles from '../library.module.css';
import sideStyles from './side-panel.module.css';
import { activeFilterOf, filtersOf } from '../filters';
import { LibraryDef, LibraryMessage, type LibraryModel } from './model';
import { ImportInput } from './import-updates';

/** A comic file is JSON; any other file is refused as not one (REQ-493-3). */
export const COMIC_FILE_TYPES = ['.json', 'application/json'];

/** The filters, a Kit radio group named "Show": the arrow keys move and pick, and picking
 * moves no focus (#788). Only what holds a comic is offered. */
const filters = LibraryDef.fragment((h, model: LibraryModel, comics: ReadonlyArray<Comic>) => {
	const offered = filtersOf(comics);
	const active = activeFilterOf(comics, model.filter);
	return AsyncResult.isSuccess(h.queries.comics)
		? RadioGroup(h, {
				key: 'filters',
				props: { value: active, items: offered.map(({ value }) => ({ value })) },
				onEmit: { Picked: ({ value }) => LibraryMessage.PickedFilter({ value }) },
				view: (group) =>
					group
						.root(h.div.class(sideStyles.filters).attr('aria-label', m.libraryFilters()))
						.children(
							offered.map(({ value, label, count }) =>
								group
									.radio({ element: h.button.class(sideStyles.filter).key(value), value })
									.children(
										h.span.class(sideStyles.filterLabel).children(label),
										' ',
										h.span.class(sideStyles.filterCount).children(String(count)),
									),
							),
						),
			})
		: null;
});

/** The side panel stands in for the header on this screen (#787): the wordmark, Import and
 * Settings. On a phone it is a bar at the top, kept in view. It is the page's banner, as the
 * header is on every other view, so the landmarks match. */
export const sidePanel = LibraryDef.fragment(
	(h, model: LibraryModel, comics: ReadonlyArray<Comic>) => {
		return h.header
			.class(sideStyles.side)
			.onMount(HeaderHeight())
			.children(
				h.div.class(sideStyles.wordmark).children(m.tusch()),
				h.div.class(sideStyles.sideNav).children(
					// Not disabled while a file imports: focus would drop to the page. Choosing it again
					// then does nothing (ChoseImport).
					h.button
						.class(sideStyles.sideItem)
						.attrs({ type: 'button', 'aria-disabled': model.importing ? 'true' : undefined })
						.on('click', LibraryMessage.ChoseImport())
						.children(
							icon(h, FileUp),
							h.span.class(sideStyles.sideLabel).children(m.importComic()),
						),
					h.nav.attr('aria-label', m.mainNavigation()).children(
						h.a
							.class(sideStyles.sideItem)
							.attr('href', AppRoute.Settings.href())
							// Where focus goes when Settings closes, also after a reload (#1108).
							.attr('data-final-focus', SETTINGS_DIALOG_ID)
							.children(
								icon(h, SettingsIcon),
								h.span.class(sideStyles.sideLabel).children(m.settings()),
							),
					),
				),
				filters(h, model, comics),
				// Chosen through Import; a dropped file needs no input.
				h.input
					.class(styles.visuallyHidden)
					.ref(ImportInput)
					.attrs({
						type: 'file',
						accept: COMIC_FILE_TYPES.join(','),
						tabindex: '-1',
						'aria-hidden': 'true',
					})
					.disabled(model.importing)
					.on('change', ({ files: [file] }) =>
						file === undefined ? undefined : LibraryMessage.PickedImport({ file }),
					),
			);
	},
);
