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
export const FirstStoryAnswer = Html.ref('Composer.firstStoryAnswer', 'button');
