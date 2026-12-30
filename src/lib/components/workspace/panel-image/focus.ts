// Where focus goes in the panel image: the controls it is sent to, and the commands that wait for a
// drawing, a check or the box to settle before it moves.
import { Effect, Schema } from 'effect';
import { Command, Component, Mount } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { DRAW_BUTTON_ID } from '../selection';
import { STAGE_IMAGE } from '../stage-image';
import { PanelImageMessage, ReviewFields } from './model';

export const GenerateButton = Html.ref('PanelImage.generate', 'button');
/** The right panel's Redraw, and the box it opens (#802). */
export const REDRAW_ID = 'panel-image-redraw';
export const BOX_ID = 'panel-image-drawer';
export const AttachButton = Html.ref('PanelImage.attach', 'button');
export const focusAttach = HtmlCommand.focus(AttachButton, () => Component.noop);
export const RemoveButton = Html.ref('PanelImage.remove', 'button');
/** The box's own Draw or Redraw, which focus goes to after a removal or a restore (#803). */
export const SendButton = Html.ref('PanelImage.send', 'button');
export const focusSend = HtmlCommand.focus(SendButton, () => Component.noop);
/** Cancel while the AI reads the brief (#880), and the picked answer of each question, by its number. */
export const ReadingCancel = Html.ref('PanelImage.readingCancel', 'button');
export const focusReadingCancel = HtmlCommand.focus(ReadingCancel, () => Component.noop);
export const Answer = Html.ref('PanelImage.answer', 'button');
export const focusAnswer = (question: number) =>
	HtmlCommand.focus(Answer.at(String(question)), () => Component.noop);
/** The brief's field, which a check with nothing off can lead back to (#881). */
export const Instructions = Html.ref('PanelImage.instructions', 'textarea');
export const focusInstructions = HtmlCommand.focus(Instructions, () => Component.noop);
export const ImageFrame = Html.ref('PanelImage.image', 'div');
export const focusGenerate = HtmlCommand.focus(GenerateButton, () => Component.noop);
export const focusRemove = HtmlCommand.focus(RemoveButton, () => Component.noop);
/** The box's "Remove this version", which focus goes back to when its removal is cancelled (#1079). */
export const VersionRemoveButton = Html.ref('PanelImage.removeVersion', 'button');
export const focusVersionRemove = HtmlCommand.focus(VersionRemoveButton, () => Component.noop);
export const focusImage = HtmlCommand.focus(ImageFrame, () => Component.noop);
export const TalkField = Html.ref('PanelImage.talk', 'textarea');
export const focusTalk = HtmlCommand.focus(TalkField, () => Component.noop);
/** The status bar above the bottom bar, where the editor shows a drawing (#804). */
export const STATUS_ID = 'panel-image-status';

/** What has focus now, or nothing outside a browser. */
const focusedNow = () => (typeof document === 'undefined' ? null : document.activeElement);

/** Whether focus is where a drawing started it: on what opened the box, in the status bar, or gone. */
const stillWithDrawing = (now: Element | null) =>
	now === null ||
	!now.isConnected ||
	now === now.ownerDocument.body ||
	now.id === REDRAW_ID ||
	now.id === DRAW_BUTTON_ID ||
	now.closest(`#${STATUS_ID}`) !== null;

/**
 * Where a drawing leaves focus as it ends (#804). Focus stays with the user while it draws, and
 * moves to the new image only if it is still where the drawing started it: on the Redraw that
 * opened the box, in the status bar, or gone with what held it. Anywhere else, the user has
 * moved on, and hears that the panel is ready instead.
 */
export const SettleDrawing = Command.make(
	'PanelImage.settleDrawing',
	{ args: { panelId: Schema.String } },
	({ panelId }) =>
		Effect.sync(() =>
			PanelImageMessage.SettledDrawing({ panelId, still: stillWithDrawing(focusedNow()) }),
		),
);

/**
 * The check of a new image comes a few seconds after it (#881), unasked. It takes focus only
 * if focus is still where the drawing left it, which now includes the new image itself;
 * anywhere else the user is doing something, and hears that the check is ready instead.
 * Asked before the check opens: the box takes focus as it opens or not at all, since a box
 * opened without it puts focus back where it was.
 */
export const SettleReview = Command.make(
	'PanelImage.settleReview',
	{ args: ReviewFields },
	(review) =>
		Effect.sync(() => {
			const now = focusedNow();
			return PanelImageMessage.SettledReview({
				...review,
				still: stillWithDrawing(now) || now?.hasAttribute(STAGE_IMAGE) === true,
			});
		}),
);

/**
 * A beat between the box closing on its own, with nothing to ask about a landscape's framing
 * (#882), and the image request.
 * The box hands focus back to the button that opened it as it goes. A request that fails at
 * once, as when offline, would otherwise show its failure before that, and the failure's card
 * takes focus only from where it found it (#840).
 */
export const BoxClosing = Command.make('PanelImage.boxClosing', {}, () =>
	Effect.as(Effect.sleep('50 millis'), PanelImageMessage.BoxClosed()),
);

/**
 * Shows the status bar in the top layer, so it is fixed to the window whatever region holds it,
 * above the bottom bar on a wide screen and at the foot of the screen on a phone (#804).
 */
export const TopLayer = Mount.make('PanelImage.topLayer', {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const show = () => {
			if (node.isConnected && !node.matches(':popover-open')) {
				node.showPopover();
			}
		};
		show();
		// Moving the image to another place, as a phone's sheet opens or closes (#810), takes the
		// bar out of the page for a moment, which closes it: it shows again where it lands.
		const observer = new MutationObserver(show);
		observer.observe(node.ownerDocument.body, { childList: true, subtree: true });
		return Effect.sync(() => observer.disconnect());
	}),
);
