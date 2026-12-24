// The bar under the form: Create comic, or the AI's progress or failure in its place.
import { m } from '#lib/paraglide/messages.js';
import { ActivityCard, type Activity } from '../../activity-card/activity-card';
import { failureWords } from '../../activity-card/failures';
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

/** The AI's progress or failure, in Create comic's place. */
export const card = ComposerDef.fragment((h, model: ComposerModel, activity: Activity) => {
	return ActivityCard(h, {
		// Reading the article and writing the comic are two cards, each announced (#884).
		key: `${model.made !== null ? 'check' : model.pending === null ? 'create' : model.outlining ? 'outline' : 'read'}-${model.runs}-${activity._tag}`,
		props: { activity },
		onEmit: {
			Cancelled: () => ComposerMessage.CancelledCreate(),
			TriedAgain: () => ComposerMessage.Submitted(),
			Closed: () => ComposerMessage.ClosedFailure(),
		},
	});
});

/** The footer, pinned so a phone sees it without scrolling past the styles (REQ-296-2): Create
 * comic, or the AI's progress or failure in its place (#790). */
export const submitBar = ComposerDef.fragment((h, model: ComposerModel) => {
	const hand = byHand(model.mode, h.reads.preferences.ai);
	// A new episode from the library needs its comic first, or a comic to exist (#791).
	const missing: Missing | null =
		model.mode === 'episode' && h.props.episodeOf === null
			? h.props.choices.length === 0
				? 'anyComic'
				: 'comic'
			: missingOf(hand ? { ...model, mode: 'written' } : model);
	// A written comic is made without the AI; the others would only fail (#1001).
	const needed = hand ? null : neededByAi(h.queries.status);
	return h.div.class(submitStyles.submitBar).children(
		model.running
			? card(h, model, {
					_tag: 'Running',
					description:
						model.made !== null
							? m.checkingStory()
							: model.pending === null
								? m.creatingComicProgress()
								: model.outlining
									? m.writingOutline()
									: m.readingArticle(),
					announcement:
						model.made !== null
							? m.checkingStoryAnnouncement()
							: model.pending === null
								? m.creatingComicAnnouncement()
								: model.outlining
									? m.writingOutlineAnnouncement()
									: m.readingArticleAnnouncement(),
					note: m.stayOnPage(),
					notify: true,
				})
			: model.failure !== null
				? card(h, model, {
						_tag: 'Failed',
						title: m.generationFailedComicTitle(),
						...failureWords(model.failure.reason, h.reads.preferences.provider),
						details: model.failure.details,
					})
				: [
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
								...(hand
									? missing === null
										? {}
										: { 'aria-describedby': 'composer-missing' }
									: usesAi(missing === null ? null : 'composer-missing')),
							})
							.ref(SubmitButton)
							.children(hand ? m.createComicSubmit() : aiLabel(h, m.createComicSubmit())),
					],
	);
});
