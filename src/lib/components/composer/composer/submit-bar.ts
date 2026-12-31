// The bar under the form: Create comic, or the AI's progress or failure in its place.
import { m } from '#lib/paraglide/messages.js';
import { ActivityCard, type Activity } from '../../activity-card/activity-card';
import { failureWords } from '../../activity-card/failures';
import { partOf } from '#lib/features/comics/client/write-long-comic.ts';
import { missingOf, type Missing } from '../composer-input';
import { aiNeedsLine, neededByAi } from '../../settings/ai-setup';
import styles from '../composer.module.css';
import submitStyles from '../submit-bar.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { ComposerDef, type ComposerModel, byHand } from './model';
import { ComposerMessage } from './messages';
import { SubmitButton } from './focus';

/** What "Create comic" says is missing before it is pressed (#789, #790). */
const MISSING: Record<Missing, () => string> = {
	source: () => m.missingSource(),
	title: () => m.missingTitle(),
	comic: () => m.pickEpisodeComic(),
	anyComic: () => m.episodeNeedsComic(),
};

/** Which of the AI's steps a run is on: the story check, the comic, its outline or the article. */
type Stage = 'check' | 'create' | 'outline' | 'read';

const stageOf = (model: ComposerModel): Stage => {
	if (model.made !== null) {
		return 'check';
	}
	if (model.pending === null) {
		return 'create';
	}
	return model.outlining ? 'outline' : 'read';
};

/** What a running card says and announces at each step. */
const RUNNING: Record<Stage, { description: () => string; announcement: () => string }> = {
	check: {
		description: () => m.checkingStory(),
		announcement: () => m.checkingStoryAnnouncement(),
	},
	create: {
		description: () => m.creatingComicProgress(),
		announcement: () => m.creatingComicAnnouncement(),
	},
	outline: {
		description: () => m.writingOutline(),
		announcement: () => m.writingOutlineAnnouncement(),
	},
	read: {
		description: () => m.readingArticle(),
		announcement: () => m.readingArticleAnnouncement(),
	},
};

/** The panels of a long comic that are written now, or that failed (#1074); none for any other. */
const partShown = ({ long, made }: ComposerModel) =>
	long === null || made !== null ? null : partOf(long.input, long.part);

/** The AI's progress or failure, in Create comic's place. */
export const card = ComposerDef.fragment((h, model: ComposerModel, activity: Activity) => {
	return ActivityCard(h, {
		// Reading the article and writing the comic are two cards, each announced (#884).
		key: `${stageOf(model)}-${model.runs}-${activity._tag}`,
		// Following a link to Settings would close New comic and lose the story (#1056).
		props: { activity, choosesModels: true },
		onEmit: {
			Cancelled: () => ComposerMessage.CancelledCreate(),
			TriedAgain: () => ComposerMessage.Submitted(),
			Closed: ({ chooseModels }) =>
				chooseModels
					? ComposerMessage.NeededModels({ card: 'create' })
					: ComposerMessage.ClosedFailure(),
		},
	});
});

/** Create comic, with what it still needs above it. */
const submit = ComposerDef.fragment((h, model: ComposerModel) => {
	const hand = byHand(model.mode, h.reads.preferences.ai);
	const asWritten = hand ? { ...model, mode: 'written' as const } : model;
	// A new episode from the library needs its comic first, or a comic to exist (#791).
	const noComic: Missing = h.props.choices.length === 0 ? 'anyComic' : 'comic';
	const missing: Missing | null =
		model.mode === 'episode' && h.props.episodeOf === null ? noComic : missingOf(asWritten);
	// A written comic is made without the AI; the others would only fail (#1001).
	const needed = hand ? null : neededByAi(h.queries.status);
	const missingId = missing === null ? null : 'composer-missing';
	const plain = missingId === null ? {} : { 'aria-describedby': missingId };
	return [
		aiNeedsLine(h, needed, (step) => ComposerMessage.OpenedAiSetup({ step })),
		// Dimmed, yet it can be focused and pressed, to say why (#789).
		missing === null
			? null
			: h.p.class(styles.hint).attr('id', 'composer-missing').children(MISSING[missing]()),
		h.button
			.class(kit.primary)
			.attrs({
				type: 'submit',
				...(missing === null ? {} : { 'data-incomplete': 'true' }),
				...(hand ? plain : usesAi(missingId)),
			})
			.ref(SubmitButton)
			.children(hand ? m.createComicSubmit() : aiLabel(h, m.createComicSubmit())),
	];
});

/** A card in the footer, scrolling in a box of its own when it is taller than the screen. */
const scrolling = ComposerDef.fragment((h, model: ComposerModel, activity: Activity) =>
	h.div.class(submitStyles.cardScroll).children(card(h, model, activity)),
);

/** What the footer holds: the running card, the failure, or Create comic. */
const inside = ComposerDef.fragment((h, model: ComposerModel) => {
	const part = partShown(model);
	if (model.running) {
		const words = RUNNING[stageOf(model)];
		return scrolling(h, model, {
			_tag: 'Running',
			// The part changes in the same card: it is announced once, and its clock goes on.
			description: part === null ? words.description() : m.creatingComicPart(part),
			announcement: words.announcement(),
			note: m.stayOnPage(),
			notify: true,
		});
	}
	if (model.failure !== null) {
		return scrolling(h, model, {
			_tag: 'Failed',
			title: part === null ? m.generationFailedComicTitle() : m.generationFailedPartTitle(part),
			...failureWords(model.failure.reason, h.reads.preferences.provider),
			details: model.failure.details,
		});
	}
	return submit(h, model);
});

/** The footer, pinned so a phone sees it without scrolling past the styles (REQ-296-2): Create
 * comic, or the AI's progress or failure in its place (#790). */
export const submitBar = ComposerDef.fragment((h, model: ComposerModel) =>
	h.div.class(submitStyles.submitBar).children(inside(h, model)),
);
