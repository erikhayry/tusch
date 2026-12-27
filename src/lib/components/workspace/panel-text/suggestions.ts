// Other ways to say a text, from the AI (#887).
import { Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { SuggestTexts } from '#lib/features/panels/client/suggest-texts.ts';
import { PanelTextSchema } from '#lib/features/panels/contracts/panel-text.ts';
import type { SuggestedText } from '#lib/features/panels/contracts/text-suggestions.ts';
import { m } from '#lib/paraglide/messages.js';
import { failureWords } from '../../activity-card/failures';
import { NewKey, newKeyProps } from '../../settings/new-key';
import panelTextStyles from '../panel-text.module.css';
import textStyles from '../text.module.css';
import kit from '../../kit/controls.module.css';
import { PanelTextDef, PanelTextMessage, type PanelTextModel } from './model';
import { SuggestionButton, suggestRef } from './focus';
import { keep } from './text-updates';

const SUGGESTION_HINTS = {
	caption: m.suggestionHintCaption,
	line: m.suggestionHintLine,
	scene: m.suggestionHintScene,
};

const askFor = (
	{ comic, panelId }: { readonly comic: { readonly id: string }; readonly panelId: string },
	place: { readonly kind: SuggestedText; readonly index: number },
) =>
	SuggestTexts.make({ comicId: comic.id, panelId, place }).pipe(
		Command.match({
			onSuccess: (suggestions) => PanelTextMessage.GotSuggestions({ suggestions }),
			onFailure: ({ reason }) => PanelTextMessage.FailedSuggestions({ reason }),
		}),
	);

/** Other ways to say a text, from the AI (#887). */
export const suggestions = {
	// One text at a time: asking about another drops what the first was asked (#887).
	PressedSuggest: PanelTextDef.update('PressedSuggest', ($, { kind, index }) => {
		const place = { kind, index };
		return $.model.saving || $.model.suggesting?.asking
			? $.model
			: $.evolve({
					suggesting: () => ({ place, asking: true, suggestions: [], failure: null }),
				}).run(askFor($.props, place));
	}),
	// A new key was accepted, so the same text is asked about again (#1056). The field goes,
	// so focus returns to "Suggest".
	SavedNewKey: PanelTextDef.update('SavedNewKey', ($) => {
		const asked = $.model.suggesting;
		return asked === null || asked.asking
			? $.model
			: $.evolve({ suggesting: () => ({ ...asked, asking: true, failure: null }) }).run(
					askFor($.props, asked.place),
					HtmlCommand.focus(suggestRef(asked.place), () => Component.noop),
				);
	}),
	// Focus goes to the result, the first suggestion; with none it stays on Suggest.
	GotSuggestions: PanelTextDef.update('GotSuggestions', ($, { suggestions }) => {
		const asked = $.model.suggesting;
		if (asked === null || !asked.asking) {
			return $.model;
		}
		const got = $.evolve({ suggesting: () => ({ ...asked, asking: false, suggestions }) });
		return suggestions.length === 0
			? got
			: got.run(HtmlCommand.focus(SuggestionButton.at('0'), () => Component.noop));
	}),
	FailedSuggestions: PanelTextDef.update('FailedSuggestions', ($, { reason }) =>
		$.evolve({
			suggesting: (asked) => asked && { ...asked, asking: false, failure: reason },
		}),
	),
	// A picked suggestion is an edit like any other: one write, and a step of Undo.
	PickedSuggestion: PanelTextDef.update('PickedSuggestion', ($, { at }) => {
		const asked = $.model.suggesting;
		const text = Schema.decodeUnknownOption(PanelTextSchema)(asked?.suggestions[at]?.text);
		if (asked === null || $.model.saving || text._tag === 'None') {
			return $.model;
		}
		const { kind, index } = asked.place;
		return $.evolve({
			saving: () => true,
			failed: () => false,
			suggesting: () => null,
		}).run(
			keep(
				$,
				kind === 'scene'
					? { _tag: 'SetScene', text: text.value }
					: { _tag: 'Edit', kind, index, text: text.value },
			),
		);
	}),
	ClosedSuggestions: PanelTextDef.update('ClosedSuggestions', ($) => {
		const asked = $.model.suggesting;
		return asked === null
			? $.model
			: $.evolve({ suggesting: () => null }).run(
					Command.interrupt(SuggestTexts),
					HtmlCommand.focus(suggestRef(asked.place), () => Component.noop),
				);
	}),
};

/** What the AI was asked about this text: it is thinking, its ways to say it, or why not. */
export const suggestionsFor = PanelTextDef.fragment(
	(h, model: PanelTextModel, kind: SuggestedText, index: number) => {
		const asked = model.suggesting;
		if (asked === null || asked.place.kind !== kind || asked.place.index !== index) {
			return null;
		}
		const titleId = 'panel-text-suggestions';
		const close = (label: string) =>
			h.button
				.class(kit.button)
				.attr('type', 'button')
				.on('click', PanelTextMessage.ClosedSuggestions())
				.children(label);
		const body = () => {
			if (asked.asking) {
				return [h.p.attr('role', 'status').children(m.thinkingOfOtherWays()), close(m.cancel())];
			}
			if (asked.failure !== null) {
				const { message, nextStep, newKey } = failureWords(
					asked.failure,
					h.reads.preferences.provider,
				);
				return [
					h.p.class(textStyles.error).attr('role', 'alert').children(`${message} ${nextStep}`),
					newKey
						? NewKey(h, {
								key: 'new-key',
								props: newKeyProps(newKey),
								onEmit: {
									Saved: () => PanelTextMessage.SavedNewKey(),
									NeededModels: () => undefined,
								},
							})
						: null,
					close(m.close()),
				];
			}
			if (asked.suggestions.length === 0) {
				return [h.p.attr('role', 'status').children(m.noSuggestions()), close(m.close())];
			}
			return [
				h.ul
					.class(panelTextStyles.lines)
					.attr('aria-labelledby', titleId)
					.children(
						asked.suggestions.map(({ text, note }, at) =>
							h.li.key(`suggestion-${at}`).children(
								h.button
									.class(panelTextStyles.suggestion)
									.ref(SuggestionButton.at(String(at)))
									.attr('type', 'button')
									.on('click', PanelTextMessage.PickedSuggestion({ at }))
									.children(
										h.span.children(text),
										// The note reads after the text, apart from it.
										h.span.class(panelTextStyles.suggestionNote).children(note),
									),
							),
						),
					),
				h.p.class(panelTextStyles.suggestionHint).children(SUGGESTION_HINTS[kind]()),
				close(m.close()),
			];
		};
		return h.div
			.class(panelTextStyles.suggestions)
			.attrs({ role: 'group', 'aria-labelledby': titleId })
			.children(h.p.class(textStyles.label).attr('id', titleId).children(m.otherWays()), ...body());
	},
);
