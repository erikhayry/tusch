// How a button says that it uses the AI (#1027): a sparkle before its label and the AI's own
// colour on its border, both from `[data-ai]` in the kit. A screen reader hears the button's name
// as it was, then "Uses AI" as its description.
import type { Html } from 'effect/ui/html';
import { Sparkles } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { icon } from '../icon/icon';

const USES_AI_ID = 'uses-ai';

/** The words every marked button is described by. The App draws them once, unseen. */
export const usesAiWords = <M>(h: Html.H<M>) =>
	h.span.attrs({ id: USES_AI_ID, hidden: '' }).children(m.usesAi());

/** A marked button's attributes. It takes what else describes the button, which is heard first. */
export const usesAi = (...describedBy: ReadonlyArray<string | null>) => ({
	'data-ai': '',
	'aria-describedby': [...describedBy, USES_AI_ID].filter((id) => id !== null).join(' '),
});

/** Its label, after the sparkle, which is hidden from screen readers. */
export const aiLabel = <M>(h: Html.H<M>, label: string) => [icon(h, Sparkles), label];
