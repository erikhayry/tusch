// Where focus goes after an edit, and the controls it goes to.
import { Component } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import type { PanelTextChange, PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import type { Panel } from '#lib/types/comic.ts';
import type { Button, Focus, SuggestedPlace } from './model';

/** Refs by name, so each row's buttons can take focus after an edit. */
export const buttonRef = (kind: PanelTextKind, button: Button, index: number) =>
	Html.ref(`PanelText.${kind}-${button}-${index}`, 'button');
export const HEADINGS = {
	caption: Html.ref('PanelText.caption-heading', 'h2'),
	line: Html.ref('PanelText.line-heading', 'h2'),
};
export const EditField = Html.ref('PanelText.edit-field', 'input');
export const NewLineField = Html.ref('PanelText.new-line', 'input');
export const SceneField = Html.ref('PanelText.scene-field', 'textarea');
export const SceneSuggestButton = Html.ref('PanelText.scene-suggest', 'button');
export const SuggestionButton = Html.ref('PanelText.suggestion', 'button');
export const suggestRef = ({ kind, index }: SuggestedPlace) =>
	kind === 'scene' ? SceneSuggestButton : buttonRef(kind, 'suggest', index);

export const focus = (target: Focus) => {
	switch (target._tag) {
		case 'Button':
			return HtmlCommand.focus(
				buttonRef(target.kind, target.button, target.index),
				() => Component.noop,
			);
		case 'Heading':
			return HtmlCommand.focus(HEADINGS[target.kind], () => Component.noop);
		case 'NewLine':
			return HtmlCommand.focus(NewLineField, () => Component.noop);
		case 'Scene':
			return HtmlCommand.focus(SceneField, () => Component.noop);
		default:
			return null;
	}
};

export const countOf = (panel: Panel, kind: PanelTextKind) =>
	kind === 'caption' ? panel.captions.length : panel.dialogue.length;

/**
 * Where focus goes after an edit: a removed text's place goes to the text that took it, else
 * the one before it, else the heading (REQ-225); a moved one keeps its button if it still has
 * one; an edited one goes back to its Edit button.
 */
export const focusAfter = (count: number, change: PanelTextChange): Focus => {
	if (change._tag === 'AddCaption') {
		return { _tag: 'NewCaption' };
	}
	if (change._tag === 'AddLine') {
		return { _tag: 'NewLine' };
	}
	if (change._tag === 'SetScene') {
		return { _tag: 'Scene' };
	}
	const { kind, index } = change;
	if (change._tag === 'Edit') {
		return { _tag: 'Button', kind, button: 'edit', index };
	}
	if (change._tag === 'Move') {
		const to = index + change.by;
		// The pressed button stays under focus unless the row reached that end.
		const afterUp = to > 0 ? 'up' : 'down';
		const afterDown = to < count - 1 ? 'down' : 'up';
		const button = change.by === -1 ? afterUp : afterDown;
		return { _tag: 'Button', kind, button, index: to };
	}
	const left = count - 1;
	return left === 0
		? { _tag: 'Heading', kind }
		: { _tag: 'Button', kind, button: 'delete', index: Math.min(index, left - 1) };
};
