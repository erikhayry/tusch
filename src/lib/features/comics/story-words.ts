// The words a child wrote in a kids comic (docs/v2/ux-proposal.md, "Writing a panel"). Pure,
// so the panel screen, its picture and the Reader count alike.
import type { Comic, Panel } from '#lib/types/comic.ts';

/** How many words a scene needs before Draw my picture, in English and Swedish alike. */
export const WORDS_TO_DRAW = 5;

/** A word is a run of non-spaces with a letter or a digit in it, so a lone dash isn't one. */
export const countWords = (text: string) =>
	text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** Every word of a panel: its scene, its boxes of words and its speech. */
const panelWords = (panel: Panel) =>
	countWords(panel.visualDescription) +
	panel.captions.reduce((sum, caption) => sum + countWords(caption), 0) +
	panel.dialogue.reduce((sum, line) => sum + countWords(line.text), 0);

/** "Your story so far": every word the child wrote in the comic's panels. */
export const storyWords = (comic: Pick<Comic, 'panels'>) =>
	comic.panels.reduce((sum, panel) => sum + panelWords(panel), 0);
