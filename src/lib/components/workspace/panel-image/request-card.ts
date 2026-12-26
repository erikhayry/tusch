// The activity card of an image request, and the status bar it is shown in.
import type { Html } from 'effect/ui/html';
import type { GenerationFailureReason } from '#lib/features/comics/client/generation-failure.ts';
import type { AiProvider } from '#lib/features/settings/contracts/provider.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageFormat } from '#lib/types/comic.ts';
import { ActivityCard } from '../../activity-card/activity-card';
import { failureWords } from '../../activity-card/failures';
import styles from '../workspace.module.css';
import imageStyles from './image.module.css';
import boxStyles from '../box.module.css';
import kit from '../../kit/controls.module.css';
import { PanelImageMessage, type PanelImageModel, type Request } from './model';
import { VARIANTS, slotOf } from './slot';
import { inLandscapes, waitingPortraits } from './drawing';
import { STATUS_ID, TopLayer } from './focus';

/** The card's words for a failure; a panel image that never came says so plainly (REQ-447-6). */
const failureText = (reason: GenerationFailureReason, cover: boolean, provider: AiProvider) =>
	reason === 'noImage' && !cover
		? { message: m.failedNoPanelImage(), nextStep: m.failedInvalidAnswerNext() }
		: failureWords(reason, provider);

/** A child is told kindly that a picture was refused, and to say it another way (#756). */
const kidsRefused = () => ({ message: m.kidsDrawFailed(), nextStep: m.kidsDrawFailedNext() });

/** The activity card while the image is made, or why it wasn't. */
export const requestCard = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ panel: place, words: slotWords }: NonNullable<ReturnType<typeof slotOf>>,
	request: Request,
	provider: AiProvider,
	{
		format,
		kids = false,
		takeFocus = true,
	}: { readonly format: ImageFormat; readonly kids?: boolean; readonly takeFocus?: boolean },
) => {
	// A panel out of the comic has no number (#798).
	const drawingPanel = (panel: NonNullable<typeof place>) =>
		panel.number === null
			? m.drawingOutPanelImage({ title: panel.panel.editorialTitle, variants })
			: m.drawingPanelImage({
					number: panel.number,
					title: panel.panel.editorialTitle,
					variants,
				});
	const failure = request.failure;
	const refusedChild = kids && failure?.reason === 'refused';
	const words =
		failure &&
		(refusedChild ? kidsRefused() : failureText(failure.reason, place === null, provider));
	const variants = VARIANTS[request.variant ?? format]();
	return ActivityCard(h, {
		key: `panel-image-${model.runs}-${failure === null ? 'running' : 'failed'}`,
		props: {
			takeFocus,
			activity:
				failure === null || words === null
					? {
							_tag: 'Running',
							// Draw all landscapes says how far it has come (#898).
							description: inLandscapes(
								model,
								place ? drawingPanel(place) : m.generatingCover({ variants }),
							),
							announcement: slotWords.announcement(),
							note: m.stayInComic(),
							notify: true,
						}
					: {
							_tag: 'Failed',
							title: refusedChild ? m.kidsDrawFailedTitle() : slotWords.failedTitle(),
							...words,
							details: failure.details,
						},
		},
		onEmit: {
			Cancelled: () => PanelImageMessage.Cancelled(),
			TriedAgain: () => PanelImageMessage.TriedAgain(),
			Closed: () => PanelImageMessage.ClosedFailure(),
		},
	});
};

/**
 * Several portraits drawn alone wait for approval (#882): "Approve all" approves them and draws
 * their landscapes one after another. Only while nothing draws and no box is open.
 */
const waitingBar = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	comic: Comic,
) => {
	const count = waitingPortraits(model, comic).length;
	if (count < 2 || model.drawer !== null) {
		return null;
	}
	return h.div
		.key('status-waiting')
		.class(styles.statusBar)
		.attrs({ id: STATUS_ID, popover: 'manual' })
		.onMount(TopLayer())
		.children(
			h.div
				.class(imageStyles.waiting)
				.children(
					h.p.attr('role', 'status').children(m.portraitsWaiting({ count })),
					h.div
						.class(boxStyles.drawerActions)
						.children(
							h.button
								.class(kit.button)
								.attr('type', 'button')
								.on('click', PanelImageMessage.DismissedWaiting())
								.children(m.notNow()),
							h.button
								.class(kit.primary)
								.attr('type', 'button')
								.on('click', PanelImageMessage.PressedApproveAll())
								.children(m.approveAll()),
						),
				),
		);
};

/**
 * The status bar above the bottom bar (#804): the drawing's activity card, for whichever panel
 * or the cover it is, so the rest of the comic stays usable and a failure stays until the user
 * tries again or closes it. It doesn't take focus while it draws; a failure's card does.
 */
export const statusBar = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	comic: Comic,
	provider: AiProvider,
) => {
	const request = model.request;
	const slot = request === null ? null : slotOf(comic, request.panelId);
	if (request === null || slot === null) {
		return waitingBar(h, model, comic);
	}
	return h.div
		.key(`status-${model.runs}`)
		.class(styles.statusBar)
		.attrs({ id: STATUS_ID, popover: 'manual' })
		.onMount(TopLayer())
		.children(
			requestCard(h, model, slot, request, provider, {
				format: comic.imageFormat ?? 'both',
				takeFocus: false,
			}),
		);
};
