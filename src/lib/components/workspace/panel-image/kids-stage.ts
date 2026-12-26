// A kids comic's panel: the picture, Talk to the AI, and choosing between two pictures (#757).
import type { Html } from 'effect/ui/html';
import { countWords, WORDS_TO_DRAW } from '#lib/features/comics/story-words.ts';
import type { AiProvider } from '#lib/features/settings/contracts/provider.ts';
import { m } from '#lib/paraglide/messages.js';
import { COVER_ID, type Comic, type Panel } from '#lib/types/comic.ts';
import { panelPlace } from '../selection';
import { stageImage } from '../stage-image';
import styles from './image.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { PanelImageMessage, type PanelImageModel } from './model';
import { changeError, slotOf } from './slot';
import { requestCard } from './request-card';
import { running } from './drawing';
import { GenerateButton, ImageFrame, TalkField } from './focus';

/** The tip chips, each with the start of a sentence the child finishes (#757). */
const TIPS = [
	{ label: m.kidsTipColours, starter: m.kidsStarterColours },
	{ label: m.kidsTipSize, starter: m.kidsStarterSize },
	{ label: m.kidsTipWhere, starter: m.kidsStarterWhere },
	{ label: m.kidsTipFeelings, starter: m.kidsStarterFeelings },
];

/** The field with a sentence starter added after what is already typed. */
export const withStarter = (text: string, starter: string) =>
	`${text}${text === '' || /\s$/.test(text) ? '' : ' '}${starter} `;

/**
 * Each character in the panel's latest crop, sent with a kids comic's request so they keep
 * looking the same: the child never picks references (docs/v2/ux-proposal.md, "Kids mode").
 */
export const kidsReferences = (comic: Comic, panel: Panel) =>
	(panel.characterIds ?? []).flatMap((characterId) => {
		const latest = comic.characters.find(({ id }) => id === characterId)?.images.at(-1);
		return latest ? [{ characterId, imageId: latest.id }] : [];
	});

/** What a kids redraw is for: the cover or a panel, whether it is drawn, and its references. */
export const kidsTarget = (comic: Comic, panelId: string | null) => {
	if (panelId === COVER_ID) {
		return { id: COVER_ID, drawn: comic.cover !== undefined, references: [] };
	}
	const place = panelId === null ? null : panelPlace(comic, panelId);
	return (
		place && {
			id: place.panel.id,
			drawn: place.panel.image !== undefined,
			references: kidsReferences(comic, place.panel),
		}
	);
};

/**
 * A kids comic's picture (docs/v2/ux-proposal.md, "Writing a panel"): portrait, with Draw my
 * picture while it has none, available once the scene has enough words.
 */
export const kidsStage = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
	provider: AiProvider,
	ai: boolean,
) => {
	const slot = slotOf(comic, panelId);
	if (slot === null) {
		return h.div.attr('hidden', '');
	}
	const request = model.request?.panelId === slot.id ? model.request : null;
	if (request) {
		return requestCard(h, model, slot, request, provider, { format: 'portrait', kids: true });
	}
	const busy = running(model.request);
	const previous = slot.panel ? slot.panel.panel.previousImage?.image : comic.previousCover;
	if (slot.image && previous) {
		return kidsChoice(h, model, slot.id, slot.image, previous, busy);
	}
	// With AI switched off the picture is only shown: a child has no upload (#1028).
	if (!ai) {
		return h.div
			.class(styles.stageBody)
			.children(
				stageImage(h, slot.image, m.kidsNoPicture(), { ref: ImageFrame, variant: 'portrait' }),
			);
	}
	if (slot.image) {
		return kidsTalk(h, model, slot.id, slot.image, busy);
	}
	if (slot.panel === null) {
		return kidsCoverDraw(h, busy);
	}
	return kidsPanelDraw(h, slot.panel.panel.visualDescription, busy);
};

/** A kids panel with no picture yet: Draw my picture, once enough words are written. */
const kidsPanelDraw = (h: Html.H<PanelImageMessage>, description: string, busy: boolean) => {
	const missing = Math.max(0, WORDS_TO_DRAW - countWords(description));
	const needs =
		missing === 1 ? m.kidsDrawNeedsWordOne() : m.kidsDrawNeedsWordsMany({ count: missing });
	return h.div.class(styles.stageBody).children(
		stageImage(h, undefined, m.kidsPictureEmpty(), { ref: ImageFrame, variant: 'portrait' }),
		h.div.class(styles.imageActions).children(
			h.button
				.class(kit.button)
				.ref(GenerateButton)
				.attrs({
					type: 'button',
					...usesAi(missing > 0 ? 'kids-draw-hint' : null),
				})
				.disabled(missing > 0 || busy)
				.on('click', PanelImageMessage.RequestedDrawing())
				.children(aiLabel(h, m.kidsDrawPicture())),
		),
		missing > 0 ? h.p.attr('id', 'kids-draw-hint').children(needs) : null,
		busy ? h.p.children(m.imageBusy()) : null,
	);
};

/** A kids cover with none drawn yet: Draw my cover, from everything the child wrote (#758). */
const kidsCoverDraw = (h: Html.H<PanelImageMessage>, busy: boolean) =>
	h.div.class(styles.stageBody).children(
		stageImage(h, undefined, m.kidsCoverEmpty(), { ref: ImageFrame, variant: 'portrait' }),
		h.div.class(styles.imageActions).children(
			h.button
				.class(kit.button)
				.ref(GenerateButton)
				.attrs({ type: 'button', ...usesAi(busy ? 'kids-busy' : null) })
				.disabled(busy)
				.on('click', PanelImageMessage.RequestedDrawing())
				.children(aiLabel(h, m.kidsDrawCover())),
		),
		busy ? h.p.attr('id', 'kids-busy').children(m.imageBusy()) : null,
	);

/** A drawn kids picture, with Talk to the AI under it (docs/v2/ux-proposal.md, "Talking to the AI"). */
const kidsTalk = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	panelId: string,
	image: NonNullable<Comic['cover']>,
	busy: boolean,
) => {
	const text = model.talk[panelId] ?? '';
	const asked = model.asked[panelId];
	const empty = text.trim() === '';
	return h.div.class(styles.stageBody).children(
		stageImage(h, image, null, { ref: ImageFrame, variant: 'portrait' }),
		h.div.class(styles.talk).children(
			h.label.attr('for', 'kids-talk').class(styles.talkLabel).children(m.kidsTalkLabel()),
			h.div
				.class(styles.imageActions)
				.attrs({ role: 'group', 'aria-label': m.kidsTips() })
				.children(
					...TIPS.map(({ label, starter }) =>
						h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', PanelImageMessage.PickedTip({ starter: starter() }))
							.children(label()),
					),
				),
			h.textarea
				.ref(TalkField)
				.class(styles.talkField)
				.attrs({ id: 'kids-talk', rows: '3', 'aria-describedby': 'kids-talk-help' })
				.value(text)
				.on('input', ({ value }) => PanelImageMessage.ChangedTalk({ text: value })),
			h.p.attr('id', 'kids-talk-help').children(m.kidsTalkHelp()),
			asked ? h.p.class(styles.asked).children(m.kidsLastAsked({ text: asked })) : null,
			h.div.class(styles.imageActions).children(
				h.button
					.class(kit.button)
					.ref(GenerateButton)
					.attrs({ type: 'button', ...usesAi(busy ? 'kids-busy' : null) })
					.disabled(empty || busy)
					.on('click', PanelImageMessage.RequestedRedraw())
					.children(aiLabel(h, m.kidsRedraw())),
			),
			busy ? h.p.attr('id', 'kids-busy').children(m.imageBusy()) : null,
			changeError(h, model, panelId),
		),
	);
};

/** After a redraw, the last picture and the new one side by side, to keep one (#757). */
const kidsChoice = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	panelId: string,
	image: NonNullable<Comic['cover']>,
	previous: NonNullable<Comic['cover']>,
	busy: boolean,
) => {
	const deciding = busy || model.keeping !== null || model.restoring !== null;
	const figure = (shown: NonNullable<Comic['cover']>, caption: string, fresh: boolean) =>
		h.figure
			.class(styles.choice)
			.children(
				stageImage(h, shown, null, { ...(fresh && { ref: ImageFrame }), variant: 'portrait' }),
				h.figcaption.children(caption),
			);
	return h.div
		.class(styles.stageBody)
		.children(
			h.h2.class(styles.talkLabel).children(m.kidsWhichPicture()),
			h.div
				.class(styles.compare)
				.children(
					figure(previous, m.kidsLastPicture(), false),
					figure(image, m.kidsNewPicture(), true),
				),
			model.asked[panelId]
				? h.p.class(styles.asked).children(m.kidsLastAsked({ text: model.asked[panelId] ?? '' }))
				: null,
			h.div
				.class(styles.imageActions)
				.children(
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.disabled(deciding)
						.on('click', PanelImageMessage.PressedKeep({ panelId }))
						.children(m.kidsKeepNew()),
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.disabled(deciding)
						.on('click', PanelImageMessage.PressedRestore({ panelId }))
						.children(m.kidsGoBack()),
				),
			changeError(h, model, panelId),
		);
};
