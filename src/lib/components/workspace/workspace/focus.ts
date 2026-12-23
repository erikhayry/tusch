// Giving focus to a named part of the workspace.
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';

/**
 * Where a drop on `place` puts the panel: the slot, or for "Not in comic" its own page's tray
 * (#798). None for the place it is already in.
 */

export const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);
