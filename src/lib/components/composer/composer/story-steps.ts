// The steps shown over the form: the story's questions, its outline and its check.
import { RadioGroup } from 'effect/ui/kit';
import {
	OUTLINE_LINE_MAX_LENGTH,
	OutlinePanelsSchema,
} from '#lib/features/comics/contracts/story-outline.ts';
import { m } from '#lib/paraglide/messages.js';
import { QuestionList } from '../../questions/question-list';
import { canAddRow, type OutlineRow } from '../outline';
import styles from '../composer.module.css';
import storyStyles from './story-steps.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { ComposerDef, type ComposerModel } from './model';
import { ComposerMessage, type StoryCheckItem } from './messages';
import {
	AddOutlinePage,
	FirstOutlineLine,
	LastOutlineLine,
	OpenComicButton,
	StoryFixButton,
} from './story-updates';
import { MakeOutlineButton, StoryAnswer } from './focus';

/** The story check (#886): what a reader would notice, each with its fix and Ignore. */
export const checkStep = ComposerDef.fragment(
	(h, model: ComposerModel, items: ReadonlyArray<StoryCheckItem>) => {
		return h.section
			.class(storyStyles.story)
			.attr('aria-labelledby', 'composer-check-title')
			.children(
				h.h3
					.class(styles.sectionTitle)
					.attr('id', 'composer-check-title')
					.children(m.storyCheckTitle()),
				h.p.class(styles.hint).children(m.storyCheckHint()),
				h.ul.class(storyStyles.checks).children(
					items.map(({ id, problem, why, fix, state }) => {
						const problemId = `composer-check-${id}`;
						return h.li
							.class(storyStyles.check)
							.key(String(id))
							.children(
								h.div.children(
									h.p.class(storyStyles.problem).attr('id', problemId).children(problem),
									why === '' ? null : h.p.class(styles.hint).children(why),
								),
								state === 'fixed'
									? h.p.class(storyStyles.fixed).attr('role', 'status').children(m.storyFixed())
									: h.div.class(storyStyles.checkActions).children(
											h.button
												.class(kit.button)
												.attrs({ type: 'button', 'aria-label': m.ignoreProblem({ problem }) })
												.on('click', ComposerMessage.IgnoredStory({ id }))
												.children(m.ignore()),
											h.button
												.class(kit.primary)
												.ref(StoryFixButton.at(String(id)))
												.attrs({ type: 'button', 'aria-describedby': problemId })
												.on('click', ComposerMessage.PressedStoryFix({ id }))
												.children(fix),
										),
							);
					}),
				),
				model.fixFailed
					? h.p.class(styles.error).attr('role', 'alert').children(m.storyFixFailed())
					: null,
				h.div
					.class(storyStyles.storyActions)
					.children(
						h.button
							.class(kit.primary)
							.ref(OpenComicButton)
							.attr('type', 'button')
							.on('click', ComposerMessage.OpenedComic())
							.children(m.openTheComic()),
					),
			);
	},
);

/** A page of the outline: its line, its number of panels and its moves. */
const outlineRow = ComposerDef.fragment(
	(h, model: ComposerModel, rows: ReadonlyArray<OutlineRow>, at: number) => {
		const row = rows[at];
		if (row === undefined) {
			return null;
		}
		const { id, line, panels } = row;

		const number = at + 1;
		const lineId = `composer-outline-line-${id}`;
		const plain = h.input.class(kit.field);
		// The ends have refs, for focus after a page is added or removed.
		const ended = at === rows.length - 1 ? plain.ref(LastOutlineLine) : plain;
		const input = at === 0 ? plain.ref(FirstOutlineLine) : ended;
		const mover = (by: -1 | 1, label: string, text: string) =>
			h.button
				.class(kit.button)
				.key(`move-${by}`)
				.attrs({
					type: 'button',
					'aria-label': label,
					...(rows[at + by] === undefined ? { disabled: '' } : {}),
				})
				.on('click', ComposerMessage.MovedOutlinePage({ id, by }))
				.children(text);
		return h.li
			.class(storyStyles.outlineRow)
			.key(String(id))
			.children(
				h.label.class(styles.label).attr('for', lineId).children(m.pageNumber({ number })),
				input
					.attrs({
						id: lineId,
						type: 'text',
						maxlength: String(OUTLINE_LINE_MAX_LENGTH),
						...(model.outlineEmpty
							? { 'aria-invalid': 'true', 'aria-describedby': 'composer-outline-error' }
							: {}),
					})
					.value(line)
					.on('input', ({ value }) => ComposerMessage.ChangedOutlineLine({ id, text: value })),
				RadioGroup(h, {
					key: `panels-${id}`,
					props: {
						value: String(panels),
						items: OutlinePanelsSchema.literals.map((count) => ({
							value: String(count),
						})),
					},
					onEmit: {
						Picked: ({ value }) => ComposerMessage.PickedOutlinePanels({ id, value }),
					},
					view: (group) =>
						group
							.root(
								h.div
									.class(storyStyles.outlinePanels)
									.attr('aria-label', m.outlinePanels({ number })),
							)
							.children(
								h.span.attr('aria-hidden', 'true').children(m.outlinePanelsLabel()),
								OutlinePanelsSchema.literals.map((count) =>
									group
										.radio({
											element: h.button.class(kit.radio).attr('type', 'button').key(String(count)),
											value: String(count),
										})
										.children(
											group.indicator({
												element: h.span.class(kit.dot),
												value: String(count),
												keepMounted: true,
											}),
											String(count),
										),
								),
							),
				}),
				h.div.class(storyStyles.outlineMoves).children(
					mover(-1, m.movePageUp({ number }), m.moveUp()),
					mover(1, m.movePageDown({ number }), m.moveDown()),
					h.button
						.class(kit.button)
						.attrs({
							type: 'button',
							'aria-label': m.deleteOutlinePage({ number }),
							...(rows.length <= 1 ? { disabled: '' } : {}),
						})
						.on('click', ComposerMessage.DeletedOutlinePage({ id }))
						.children(m.delete()),
				),
			);
	},
);

/** The outline (#885): a row per page. */
export const outlineStep = ComposerDef.fragment(
	(h, model: ComposerModel, rows: ReadonlyArray<OutlineRow>) => {
		return h.form
			.class(storyStyles.story)
			.attrs({ 'aria-labelledby': 'composer-outline-title', novalidate: '' })
			.on('submit', ComposerMessage.WroteOutline())
			.children(
				h.h3
					.class(styles.sectionTitle)
					.attr('id', 'composer-outline-title')
					.children(m.outlineTitle()),
				h.p.class(styles.hint).children(m.outlineHint()),
				h.ol
					.class(storyStyles.outline)
					.children(rows.map((_, at) => outlineRow(h, model, rows, at))),
				model.outlineEmpty
					? h.p
							.class(styles.error)
							.attrs({ id: 'composer-outline-error', role: 'alert' })
							.children(m.outlineEmpty())
					: null,
				h.div.children(
					h.button
						.class(kit.button)
						.ref(AddOutlinePage)
						.attrs({ type: 'button', ...(canAddRow(rows) ? {} : { disabled: '' }) })
						.on('click', ComposerMessage.AddedOutlinePage())
						.children(m.addPage()),
				),
				h.div.class(storyStyles.storyActions).children(
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.on(
							'click',
							model.story === null
								? ComposerMessage.CancelledCreate()
								: ComposerMessage.LeftOutline(),
						)
						.children(m.backToForm()),
					h.button
						.class(kit.primary)
						.attrs({ type: 'submit', ...usesAi() })
						.children(aiLabel(h, m.writePanels())),
				),
			);
	},
);

/** What the AI found in the source, and its questions about the story (#884). */
export const questionsStep = ComposerDef.fragment(
	(h, model: ComposerModel, story: NonNullable<ComposerModel['story']>) => {
		return h.form
			.class(storyStyles.story)
			.attr('aria-labelledby', 'composer-story-title')
			.on('submit', ComposerMessage.AnsweredStory({ skipped: false }))
			.children(
				h.h3
					.class(styles.sectionTitle)
					.attr('id', 'composer-story-title')
					.children(m.storyQuestionsTitle()),
				story.found === ''
					? null
					: h.p
							.class(storyStyles.found)
							.children(h.strong.children(m.storyFound()), ' ', story.found),
				h.div.class(storyStyles.storyQuestions).children(
					QuestionList(h, {
						id: 'composer-story-question',
						questions: story.questions,
						picks: story.picks,
						onPick: (question, answer) => ComposerMessage.PickedStoryAnswer({ question, answer }),
						picked: StoryAnswer,
					}),
				),
				h.div.class(storyStyles.storyActions).children(
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.on('click', ComposerMessage.CancelledCreate())
						.children(m.backToForm()),
					h.button
						.class(kit.button)
						.attrs({ type: 'button', ...usesAi() })
						.on('click', ComposerMessage.AnsweredStory({ skipped: true }))
						.children(aiLabel(h, m.skipQuestions())),
					h.button
						.class(kit.primary)
						.ref(MakeOutlineButton)
						.attrs({ type: 'submit', ...usesAi() })
						.children(aiLabel(h, m.makeOutline())),
				),
			);
	},
);
