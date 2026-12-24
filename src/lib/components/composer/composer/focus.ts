// Where focus goes in New comic.
import { Component } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';

export const FIELD_REFS = {
	source: Html.ref('Composer.source', 'textarea'),
	instructions: Html.ref('Composer.instructions', 'textarea'),
};

export const TitleField = Html.ref('Composer.title', 'input');

export const SubmitButton = Html.ref('Composer.submit', 'button');
export const focusSubmit = HtmlCommand.focus(SubmitButton, () => Component.noop);
/** The picked answer of each question about the story, by its number. */
export const StoryAnswer = Html.ref('Composer.storyAnswer', 'button');
export const MakeOutlineButton = Html.ref('Composer.makeOutline', 'button');
