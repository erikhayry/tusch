import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Switch } from 'effect/ui/kit';
import { AiLoopLive, GetAiLoop, SaveAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import {
	AI_LOOP_DEFAULT,
	type AiLoopSetting,
	AiLoopSettingSchema,
} from '#lib/features/settings/contracts/ai-loop.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

export const AiLoopMessage = UiSchema.TaggedEnum({
	Toggled: { setting: AiLoopSettingSchema },
});

/** Built per draw, so the words follow the language. */
const SETTINGS: ReadonlyArray<{
	readonly setting: AiLoopSetting;
	readonly label: () => string;
	readonly hint: () => string;
}> = [
	{ setting: 'askBeforeDrawing', label: m.askBeforeDrawing, hint: m.askBeforeDrawingHint },
	{ setting: 'checkAfterDrawing', label: m.checkAfterDrawing, hint: m.checkAfterDrawingHint },
];

/**
 * "When the AI draws" in Settings (docs/canvas-editor/ai-loop/design.md): a switch per step of
 * the AI's own loop, each on from the start and kept in this browser. A switch applies at
 * once, and shows what was picked until the saved value is read again.
 */
export const AiLoopNoDeps = Html.component({
	name: 'AiLoop',
	model: Schema.Struct({
		/** What was switched here and not read back yet. */
		picked: Schema.Record(Schema.String, Schema.Boolean),
	}),
	message: AiLoopMessage,
	queries: { saved: { query: GetAiLoop, args: () => ({}) } },
	// Only so a language switch redraws it (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ picked: {} }),
	update: {
		Toggled: ($, { setting }) => {
			const saved = AsyncResult.isSuccess($.queries.saved)
				? $.queries.saved.value
				: AI_LOOP_DEFAULT;
			const on = !($.model.picked[setting] ?? saved[setting]);
			return $.evolve({ picked: (picked) => ({ ...picked, [setting]: on }) }).run(
				SaveAiLoop.make({ setting, on }).pipe(Command.asNoop),
			);
		},
	},
	view: (h, model) => {
		const saved = AsyncResult.isSuccess(h.queries.saved) ? h.queries.saved.value : AI_LOOP_DEFAULT;
		return h.div.class(styles.form).children(
			SETTINGS.map(({ setting, label, hint }) => {
				const hintId = `settings-ai-loop-${setting}`;
				return Switch(h, {
					props: { checked: model.picked[setting] ?? saved[setting] },
					onToggle: () => AiLoopMessage.Toggled({ setting }),
					view: (parts) =>
						h.div
							.class(styles.field)
							.key(setting)
							.children(
								h.label.class(styles.switchRow).children(
									parts
										.root(h.button.class(kit.switch))
										.attr('aria-describedby', hintId)
										.children(parts.thumb(h.span.class(kit.thumb))),
									label(),
								),
								h.p.class(styles.hint).attr('id', hintId).children(hint()),
							),
				});
			}),
		);
	},
});

export const AiLoop = AiLoopNoDeps.pipe(Component.provide(AiLoopLive));
