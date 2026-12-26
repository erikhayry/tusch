// The bar under the canvas.
import { Button, Toolbar, Tooltip } from 'effect/ui/kit';
import { File as PagesIcon, Minus, PanelLeftOpen, Plus, Redo2, Undo2, Users } from 'lucide';
import { liveHistory, type TextStep } from '#lib/features/comics/client/text-history.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { FooterHeight } from '../../header/header-height';
import { icon } from '../../icon/icon';
import { type LeftTab, panelPlace, ADD_BUTTON_ID, DRAW_BUTTON_ID } from '../selection';
import textStyles from '../text.module.css';
import barStyles from './bottom-bar.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { WorkspaceDef, type WorkspaceModel } from './model';
import { type Frame, listName } from './frame';
import { type BarTip, WorkspaceMessage } from './messages';
import { ListButton, PanelsToggle } from './refs';

/** What a step changed, in words: "caption of panel 1" (#808). */
const changeWords = (comic: Comic, { kind, before, number: at }: TextStep) => {
	switch (before._tag) {
		case 'Title':
			return m.changeTitle();
		case 'Writer':
			return m.changeWriter();
		case 'Looks':
			return m.changeLooks();
		case 'ImageFormat':
			return m.changeImageFormat();
		case 'Pages':
			if (kind === 'layout') {
				return m.changeLayout({ number: at ?? 1 });
			}
			return kind === 'takeOut' ? m.changeTakeOut() : m.changeMove({ number: at ?? 1 });
	}
	const number =
		panelPlace(comic, before.panelId)?.number ??
		comic.panels.findIndex(({ id }) => id === before.panelId) + 1;
	switch (kind) {
		case 'caption':
			return m.changeCaption({ number });
		case 'line':
			return m.changeLine({ number });
		default:
			return m.changeScene({ number });
	}
};

/**
 * The bottom bar's items: the panel's or the cover's Draw or Redraw (#803), Add panel, which is
 * always there (#805), Undo, Redo and the zoom. The side panels' toggle is in the left panel
 * (#900), and last here while they are hidden, since nothing of them then shows (#979).
 */
const toolbarItems = (
	drawn: 'panel' | 'cover' | null,
	wide: boolean,
	can: { readonly undo: boolean; readonly redo: boolean },
	panelsHidden: boolean,
) =>
	wide ? [...wideItems(drawn, can), ...(panelsHidden ? [{ value: 'panels' }] : [])] : PHONE_ITEMS;

/**
 * A phone's bar (#810): Pages, Cast and Add panel, which fit 320 px. Draw or Redraw is first in
 * the panel's or the cover's sheet.
 */
const PHONE_ITEMS = [{ value: 'pages' }, { value: 'cast' }, { value: 'add' }];

const wideItems = (
	drawn: 'panel' | 'cover' | null,
	can: { readonly undo: boolean; readonly redo: boolean },
) => [
	...(drawn === null ? [] : [{ value: 'draw' }]),
	{ value: 'add' },
	// Undo and Redo stay focusable when there is nothing to take, so focus isn't lost (#808).
	{ value: 'undo', disabled: !can.undo, focusableWhenDisabled: true },
	{ value: 'redo', disabled: !can.redo, focusableWhenDisabled: true },
	{ value: 'zoomOut' },
	{ value: 'zoomFit' },
	{ value: 'zoomIn' },
];

/** The bottom bar (#795), and what Undo or Redo just did, heard once. */
export const bottomBar = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { comic, drawn, drawnImage, panelsGone, phone, toggleName } = at;
		// The bottom bar (#795): the selected panel's Draw or Redraw, Add panel, Undo, Redo and the
		// zoom. One Tab stop, the arrows move along.
		const steps = liveHistory(model.history, comic);
		const can = { undo: steps.undo.length > 0, redo: steps.redo.length > 0 };
		// What Undo or Redo just did, heard once; always here so the change is announced (#808).
		const said = h.p
			.class(textStyles.visuallyHidden)
			.attr('role', 'status')
			.children(
				model.said &&
					(model.said.direction === 'undo' ? m.undid : m.redid)({
						change: changeWords(comic, model.said.step),
					}),
			);
		const toolbar = Toolbar(h, {
			key: 'toolbar',
			props: { items: toolbarItems(drawn, !phone, can, panelsGone) },
			view: (parts) => {
				/** An icon button whose name, and its shortcut if it has one, shows in a tooltip. */
				const barButton = (
					way: BarTip,
					value: string,
					name: string,
					glyph: typeof Plus,
					onPress: typeof WorkspaceMessage.Type,
					shortcut?: { readonly keys: string; readonly words: string },
					ref?: typeof PanelsToggle,
				) =>
					Tooltip(h, {
						key: `bar-${way}`,
						props: { open: model.barTip === way, delay: 300 },
						onEmit: {
							RequestedOpen: () => WorkspaceMessage.ShowedBarTip({ tip: way }),
							RequestedClose: () => WorkspaceMessage.ShowedBarTip({ tip: null }),
						},
						view: (tip) =>
							h.span.class(textStyles.tipHost).children(
								Button(h, {
									element: tip.trigger(
										parts.button({
											element: (ref
												? h.button.class(kit.iconButton).ref(ref)
												: h.button.class(kit.iconButton)
											).attrs({
												'aria-label': name,
												...(shortcut ? { 'aria-keyshortcuts': shortcut.keys } : {}),
											}),
											value,
										}),
									),
									onPress,
								}).children(icon(h, glyph)),
								tip
									.positioner(h.div)
									.children(
										tip
											.popup(h.div.class(surface.tip))
											.children(
												shortcut
													? [
															h.span.children(name),
															' ',
															h.kbd.class(barStyles.shortcut).children(shortcut.words),
														]
													: name,
											),
									),
							),
					});
				// A phone's bar: Pages, Cast and Add panel (#810).
				const listButton = (list: LeftTab, name: string, glyph: typeof Plus) =>
					Button(h, {
						element: parts.button({
							element: h.button
								.class(kit.button, barStyles.barItem)
								.ref(ListButton[list])
								.attr('aria-haspopup', 'dialog'),
							value: list,
						}),
						onPress: WorkspaceMessage.OpenedList({ list }),
					}).children(icon(h, glyph), name);
				const root = parts
					.root(h.div.class(barStyles.toolbar).attr('aria-label', m.editorToolbar()))
					.onMount(FooterHeight());
				if (phone) {
					return root.children(
						listButton('pages', listName(comic, 'pages'), PagesIcon),
						listButton('cast', m.inspectorCast(), Users),
						Button(h, {
							element: parts.button({
								element: h.button
									.class(kit.primary, barStyles.barItem)
									.attrs({ id: ADD_BUTTON_ID, 'aria-haspopup': 'dialog' }),
								value: 'add',
							}),
							onPress: WorkspaceMessage.PressedAddPanel(),
						}).children(icon(h, Plus), m.addPanel()),
					);
				}
				const drawLabel = drawnImage === undefined ? m.draw() : m.redraw();
				return root.children(
					drawn
						? Button(h, {
								// Opens the Redraw box, which gives focus back here (#802).
								element: parts.button({
									element: h.button
										.class(kit.primary, barStyles.tight)
										.attrs({ id: DRAW_BUTTON_ID, 'aria-haspopup': 'dialog', ...usesAi() }),
									value: 'draw',
								}),
								onPress: WorkspaceMessage.PressedDraw(),
							}).children(aiLabel(h, drawLabel))
						: null,
					// Always offered: it adds where the selection says (#805).
					Button(h, {
						element: parts.button({
							element: h.button
								.class(kit.button, barStyles.tight)
								.attrs({ id: ADD_BUTTON_ID, 'aria-haspopup': 'dialog' }),
							value: 'add',
						}),
						onPress: WorkspaceMessage.PressedAddPanel(),
					}).children(m.addPanel()),
					parts.separator(h.div.class(barStyles.separator)),
					barButton(
						'undo',
						'undo',
						m.undo(),
						Undo2,
						WorkspaceMessage.PressedStep({ direction: 'undo' }),
						{ keys: 'Control+Z Meta+Z', words: m.undoShortcut() },
					),
					barButton(
						'redo',
						'redo',
						m.redo(),
						Redo2,
						WorkspaceMessage.PressedStep({ direction: 'redo' }),
						{ keys: 'Control+Shift+Z Meta+Shift+Z', words: m.redoShortcut() },
					),
					// The canvas's zoom, from 48em (#797): minus and plus are icon buttons named
					// in a tooltip; the percentage fits the comic to the window.
					// From the first frame on a screen not yet measured, so the bar doesn't jump (#979).
					!phone
						? [
								parts.separator(h.div.class(barStyles.separator)),
								barButton('out', 'zoomOut', m.zoomOut(), Minus, WorkspaceMessage.PressedZoomOut()),
								Button(h, {
									element: parts.button({
										element: h.button
											.class(kit.button, barStyles.zoomValue, barStyles.tight)
											.attr('aria-label', m.zoomFit({ percent: `${model.zoom}%` })),
										value: 'zoomFit',
									}),
									onPress: WorkspaceMessage.PressedZoomFit(),
								}).children(`${model.zoom}%`),
								barButton('in', 'zoomIn', m.zoomIn(), Plus, WorkspaceMessage.PressedZoomIn()),
							]
						: [],
					panelsGone
						? [
								parts.separator(h.div.class(barStyles.separator)),
								barButton(
									'panels',
									'panels',
									toggleName,
									PanelLeftOpen,
									WorkspaceMessage.ToggledSidePanels(),
									undefined,
									PanelsToggle,
								),
							]
						: [],
				);
			},
		});
		return [toolbar, said] as const;
	},
);
