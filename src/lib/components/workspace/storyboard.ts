import { Layer, Stream } from 'effect';
import { Component, Subscription } from 'effect/ui';
import { HtmlSubscription } from 'effect/ui/html';
import { Popover } from 'effect/ui/kit';
import { pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { AddPage, DeletePage, MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import { FoldedPagesLive } from '#lib/features/settings/client/folded-pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { COVER_ID, isPanelsComic } from '#lib/types/comic.ts';
import { ADD_BUTTON_ID } from './selection';
import styles from './workspace.module.css';
import rowsStyles from './storyboard.module.css';
import textStyles from './text.module.css';
import type { PartsOf } from '../kit/parts';
import kit from '../kit/controls.module.css';
import { StoryboardDef, StoryboardMessage, type StoryboardModel } from './storyboard/model';
import { link, panelsOf, thumbnail } from './storyboard/panel-row';
import { foldedOf, pageUpdates } from './storyboard/page-updates';
import { addAnchor, addBox, addUpdates, addingCard } from './storyboard/add-panel';
import { outArea, pageView, panelsList } from './storyboard/page-tree';
import { AddPageButton } from './storyboard/focus';
import { dragUpdates } from './storyboard/drag';

/** The breakpoint a drag needs, the same as the workspace's (styling.md, "Layout"). */
const WIDE = '(min-width: 48em)';

/** The list itself: the cover, then the pages as a compact tree (#892): each page a row that folds,
 * its panels one line each. */
const list = StoryboardDef.fragment((h, model: StoryboardModel, parts: PartsOf<typeof Popover>) => {
	const { comic, selection } = h.props;
	const pages = pagesOf(comic);
	const panels = panelsOf(comic);
	const folded = new Set(foldedOf(model.folded, h.queries.folded));
	return (
		h.nav
			.class(styles.storyboard)
			.attr('aria-labelledby', 'workspace-storyboard')
			// Only a press that hasn't become a drag yet hears its moves (REQ-713).
			.on('pointermove', ({ x, y }) =>
				model.drag !== null && !model.drag.moved
					? StoryboardMessage.MovedPointer({ x, y })
					: undefined,
			)
			.children(
				// The tab names the list on screen; the heading names it to a screen reader (#892).
				h.h2
					.class(textStyles.visuallyHidden)
					.attr('id', 'workspace-storyboard')
					.children(m.storyboard()),
				h.ol.class(rowsStyles.slots).children(
					// A quick strip has no cover, so it offers none (#723).
					comic.layout === 'strip'
						? null
						: h.li.key(COVER_ID).children(
								link(h, { _tag: 'Cover' }, COVER_ID, selection._tag === 'Cover')
									.on('click', StoryboardMessage.ChoseCover())
									.children(
										thumbnail(h, comic.cover),
										h.span.class(rowsStyles.slotLabel).children(m.coverAndSettings()),
									),
							),
					addingCard(h, model, 0),
				),
				comic.panels.length === 0
					? h.p.class(rowsStyles.emptyNote).children(m.noPanelsYet())
					: [
							isPanelsComic(comic)
								? panelsList(h, model, panels, pages)
								: h.ol
										.class(rowsStyles.pages)
										.children(
											pages.map((page, at) =>
												pageView(h, model, panels, page, at, !folded.has(at)),
											),
										),
							outArea(h, model, panels, pages),
						],
				// A Panels comic has no pages to add (#896).
				comic.panels.length === 0 || isPanelsComic(comic)
					? null
					: // At the foot of the left panel, in view however far the list scrolls (#900).
						h.button
							.class(kit.button, styles.addPage)
							.ref(AddPageButton)
							.attr('type', 'button')
							.on('click', StoryboardMessage.PressedAddPage())
							.children(m.addPage()),
				model.pagesFailed
					? h.p.class(textStyles.error).attr('role', 'alert').children(m.pagesNotSaved())
					: null,
				addBox(h, model, parts),
			)
	);
});

/**
 * The storyboard (docs/v2/ux-proposal.md, "Storyboard (left)"): the cover, then every panel in
 * reading order, with an add button before the first and after each (REQ-021, REQ-323-2). A new
 * panel is written by the AI where it goes, with the activity card in its place (REQ-445).
 */
export const StoryboardNoDeps = StoryboardDef.make({
	onPropsChange: (props, previous) => {
		if (props.add !== null && props.add.seq !== previous.add?.seq) {
			return StoryboardMessage.OpenedAdd({
				index: props.add.index,
				...(props.add.place ? { place: props.add.place } : {}),
			});
		}
		return props.focus !== null && props.focus.seq !== previous.focus?.seq
			? StoryboardMessage.AskedFocus({ target: props.focus.target })
			: undefined;
	},
	// "Add panel" from the Cast tab draws the storyboard anew, already asked to add (#805).
	init: ($): StoryboardModel => ({
		adding:
			$.props.add === null
				? null
				: {
						index: $.props.add.index,
						...($.props.add.place ? { place: $.props.add.place } : {}),
						instruction: '',
						empty: false,
					},
		request: null,
		runs: 0,
		deletingPage: null,
		folded: null,
		pagesBusy: false,
		pagesFailed: false,
		wide: false,
		drag: null,
	}),
	update: {
		...addUpdates,
		...pageUpdates,
		...dragUpdates,
	},
	subscriptions: ({ props, model }) => [
		props.deletePage !== null &&
			Subscription.make(
				'delete-page',
				Stream.make(StoryboardMessage.ArrivedToDelete({ page: props.deletePage })),
			),
		HtmlSubscription.onMediaQuery(WIDE, (wide) => StoryboardMessage.ChangedWide({ wide })),
		// A drag ends wherever the pointer is released, so the listeners run only while one is held.
		model.drag !== null &&
			HtmlSubscription.onDocument('pointerup', () => StoryboardMessage.ReleasedPointer()),
		model.drag !== null &&
			HtmlSubscription.onDocument('pointercancel', () => StoryboardMessage.CancelledPointer()),
	],
	view: (h, model) => {
		const { comic } = h.props;
		const adding = model.adding;
		const anchor = adding && model.wide ? addAnchor(comic, adding.index, adding.place) : null;
		// The add box opens over the bottom bar's "Add panel", beside the page the new panel goes
		// on, like the Redraw box (#805).
		return Popover(h, {
			props: {
				open: adding !== null,
				id: 'add-panel-box',
				triggerId: adding === null ? null : ADD_BUTTON_ID,
				// Closed by its submit, focus is the request's: the card's "Try again" or the new
				// panel. Handing it back to the trigger could land after them (REQ-449-3, REQ-375-2).
				finalFocus: model.request === null && !model.pagesBusy,
				side: 'inline-end',
				align: 'start',
				sideOffset: 16,
				sticky: true,
				positionMethod: 'fixed',
				...(anchor ? { anchor } : {}),
			},
			onEmit: {
				RequestedOpen: () => undefined,
				// Focus leaving doesn't close it, as with the Redraw box: Escape, Cancel or a press
				// outside does.
				RequestedClose: ({ reason }) =>
					reason === 'focus-out' ? undefined : StoryboardMessage.ClosedAdd(),
				Settled: () => undefined,
			},
			view: (parts) => list(h, model, parts),
		});
	},
});

export const Storyboard = StoryboardNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreatePanel.layer,
			AddWrittenPanel.layer,
			MovePanel.layer,
			AddPage.layer,
			DeletePage.layer,
			FoldedPagesLive,
		),
	),
);
