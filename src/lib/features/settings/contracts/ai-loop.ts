import { Schema } from 'effect';

/**
 * The AI's own questions and checks around a drawing (docs/canvas-editor/ai-loop/design.md),
 * each kept in this browser under its own key. A missing or unknown value reads as on.
 */
export const AI_LOOP_STORAGE_KEYS = {
	askBeforeDrawing: 'ask_before_drawing',
	checkAfterDrawing: 'check_after_drawing',
} as const;

export const AiLoopSettingSchema = Schema.Literals(['askBeforeDrawing', 'checkAfterDrawing']);
export type AiLoopSetting = typeof AiLoopSettingSchema.Type;

/** How a setting is stored. */
export const OnOffSchema = Schema.Literals(['on', 'off']);

export const AiLoopSchema = Schema.Struct({
	askBeforeDrawing: Schema.Boolean,
	checkAfterDrawing: Schema.Boolean,
});
export type AiLoop = typeof AiLoopSchema.Type;

/** Every setting is on from the start. */
export const AI_LOOP_DEFAULT: AiLoop = { askBeforeDrawing: true, checkAfterDrawing: true };
