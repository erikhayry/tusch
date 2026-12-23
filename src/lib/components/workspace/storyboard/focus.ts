// Where focus goes in the Pages list.
import { Effect } from 'effect';
import { Command, Component } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { ADD_BUTTON_ID } from '../selection';

export const thumbRef = (target: string) => Html.ref(`Storyboard.thumb-${target}`, 'a');

/** Back on the bottom bar's "Add panel", which the workspace draws (#805). */
export const FocusAddButton = Command.make('Storyboard.focusAdd', {}, () =>
	Effect.sync(() => {
		document.getElementById(ADD_BUTTON_ID)?.focus();
		return Component.noop;
	}),
);

export const InstructionField = Html.ref('Storyboard.instruction', 'textarea');
export const AddPageButton = Html.ref('Storyboard.addPage', 'button');

/** After the refetch, so the pages are redrawn before focus moves. */
export const REDRAWN = '10 seconds';

export const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);
