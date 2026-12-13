import {
	comicCommands,
	expectCommitted,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import type { AddSpeechBubbleValues } from '../contracts/addSpeechBubble';

/** Client command for the add-speech-bubble form (REQ-524-4). */
export function addSpeechBubble(
	{ comicId, panelId, characterId, text }: AddSpeechBubbleValues,
	commands: Pick<ComicCommands, 'addDialogue'> = comicCommands,
): void {
	expectCommitted(commands.addDialogue(comicId, panelId, { characterId, text }));
}
