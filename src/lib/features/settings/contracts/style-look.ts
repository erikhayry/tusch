import { Option, Schema } from 'effect';
import { OnOffSchema } from './ai-loop';

/**
 * Whether the editor dresses for the comic's style (#827,
 * docs/canvas-editor/playful/design.md, "Style packs"), kept in this browser. A missing or
 * unknown value reads as on.
 */
export const STYLE_LOOK_STORAGE_KEY = 'style_look';

/** What is stored, read: on unless it says off. */
export const styleLookOf = (stored: unknown): boolean =>
	Option.match(Schema.decodeUnknownOption(OnOffSchema)(stored), {
		onNone: () => true,
		onSome: (value) => value === 'on',
	});
