import { Layer } from 'effect';
import { Command, Component, Head, Router } from 'effect/ui';
import { storyWords } from '#lib/features/comics/story-words.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import {
	AddKidsCharacter,
	AddKidsPanel,
	SaveKidsScene,
	SetPanelCast,
} from '#lib/features/panels/client/kids-panel.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import styles from './kids-panel.module.css';
import kit from '../kit/controls.module.css';
import {
	KidsPanelDef,
	KidsPanelMessage,
	type KidsPanelModel,
	placeOf,
	withScene,
} from './kids-panel/model';
import { castUpdates } from './kids-panel/cast-updates';
import { focusAfter, textUpdates } from './kids-panel/text-updates';
import { sceneStep } from './kids-panel/scene-step';
import { castStep } from './kids-panel/cast-step';
import { speechStep } from './kids-panel/speech-step';

const Navigation = Router.navigable(AppRoute);

/** The way back to the Library, the title and Read my comic. */
const bar = KidsPanelDef.fragment((h, index: number) => {
	const { comic, title } = h.props;
	const count = comic.panels.length;
	return h.div.class(styles.bar).children(
		h.a.class(kit.button).attr('href', AppRoute.Library.href()).children(m.library()),
		h.h1.class(styles.heading).children(m.kidsPanelHeading({ title, number: index + 1, count })),
		h.a
			.class(kit.button)
			.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
			.children(m.kidsReadMyComic()),
	);
});

/** The panels before and after, and New panel. */
const nav = KidsPanelDef.fragment((h, model: KidsPanelModel, index: number) => {
	const { comic } = h.props;
	const previous = comic.panels[index - 1];
	const next = comic.panels[index + 1];
	const panelHref = (id: string) =>
		AppRoute.Panel.href({ params: { comicId: comic.id, panelId: id } });

	return h.nav
		.class(styles.nav)
		.attr('aria-label', m.kidsPanels())
		.children(
			// Panel 1's previous is the cover screen (#758).
			h.a
				.class(kit.button)
				.attr(
					'href',
					previous
						? panelHref(previous.id)
						: AppRoute.Comic.href({ params: { comicId: comic.id } }),
				)
				.children(m.kidsPreviousPanel()),
			h.button
				.class(kit.button)
				.attr('type', 'button')
				.disabled(model.addingPanel)
				.on('click', KidsPanelMessage.RequestedNewPanel())
				.children(m.kidsNewPanel()),
			next
				? h.a.class(kit.button).attr('href', panelHref(next.id)).children(m.kidsNextPanel())
				: h.span,
		);
});

/**
 * A kids comic's panel screen (docs/v2/ux-proposal.md, "Writing a panel"): write first, then
 * draw. Three numbered steps (what happens, who is in it, what they say), the word count, the
 * picture beside them, and the way to the panels before and after. Each change is one write.
 */
export const KidsPanelNoDeps = KidsPanelDef.make({
	init: ($) => ({
		scene: placeOf($.props.comic, $.props.panelId)?.panel.visualDescription ?? '',
		newCharacter: null,
		newText: null,
		editing: null,
		addingPanel: false,
		failed: false,
	}),
	update: {
		...castUpdates,
		...textUpdates,
		// Kept once typing pauses: the word count and Draw my picture follow the stored words.
		ChangedScene: ($, { text }) =>
			$.evolve({ scene: text }).run(
				SaveKidsScene.make({
					comicId: $.props.comic.id,
					panelId: $.props.panelId,
					scene: text,
					pause: true,
				}).pipe(
					Command.match({
						onSuccess: () => KidsPanelMessage.Kept({ focus: 'none' }),
						onFailure: () => KidsPanelMessage.FailedChange(),
					}),
				),
			),
		// Leaving the field keeps it at once, replacing a save still waiting for the pause.
		LeftScene: ($) =>
			$.run(
				SaveKidsScene.make({
					comicId: $.props.comic.id,
					panelId: $.props.panelId,
					scene: $.model.scene,
					pause: false,
				}).pipe(
					Command.match({
						onSuccess: () => KidsPanelMessage.Kept({ focus: 'none' }),
						onFailure: () => KidsPanelMessage.FailedChange(),
					}),
				),
			),
		Kept: ($, { focus }) => {
			const target = focusAfter(focus);
			const kept = $.evolve({ failed: false });
			return target === null ? kept : kept.run(target);
		},
		FailedChange: ($) => $.evolve({ failed: true }),
		// A new panel goes right after this one, and opens.
		RequestedNewPanel: ($) => {
			const place = placeOf($.props.comic, $.props.panelId);
			if ($.model.addingPanel || place === null) {
				return $.model;
			}
			return $.evolve({ addingPanel: true }).run(
				AddKidsPanel.make({ comicId: $.props.comic.id, index: place.index + 1 }).pipe(
					Command.match({
						onSuccess: (panelId) => KidsPanelMessage.AddedPanel({ panelId }),
						onFailure: () => KidsPanelMessage.FailedChange(),
					}),
					// The library has the panel before its address opens, so it is found.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		AddedPanel: ($, { panelId }) =>
			$.evolve({ addingPanel: false }).run(
				Navigation.Panel.push({ params: { comicId: $.props.comic.id, panelId } }).pipe(
					Command.asNoop,
				),
			),
	},
	head: ($) => {
		const place = placeOf($.props.comic, $.props.panelId);
		return [
			Head.title(
				place
					? m.kidsPanelHeading({
							title: $.props.title,
							number: place.index + 1,
							count: $.props.comic.panels.length,
						})
					: $.props.title,
			),
		];
	},
	view: (h, model) => {
		const { comic, panelId } = h.props;
		const place = placeOf(comic, panelId);
		if (place === null) {
			return h.div.attr('hidden', '');
		}
		const { panel, index } = place;
		const words = storyWords(withScene(comic, panelId, model.scene));

		return h.div
			.class(styles.root)
			.children(
				bar(h, index),
				model.failed
					? h.p.class(styles.error).attr('role', 'alert').children(m.textNotSaved())
					: null,
				h.div
					.class(styles.columns)
					.children(
						h.div.class(styles.picture).children(h.slots.panelImage),
						h.div
							.class(styles.steps)
							.children(
								sceneStep(h, model),
								castStep(h, model, panel),
								speechStep(h, model, panel),
								h.p
									.class(styles.words)
									.children(
										words === 1 ? m.kidsStoryWordsOne() : m.kidsStoryWordsMany({ count: words }),
									),
							),
					),
				nav(h, model, index),
			);
	},
});

export const KidsPanel = KidsPanelNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			SaveKidsScene.layer,
			SetPanelCast.layer,
			AddKidsCharacter.layer,
			AddKidsPanel.layer,
			ChangePanelText.layer,
		),
	),
);
