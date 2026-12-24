// The scene, and the time, place and season of a panel the AI wrote.
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import { settingOf } from '../setting';
import panelTextStyles from '../panel-text.module.css';
import textStyles from '../text.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { PanelTextDef, PanelTextMessage, type PanelTextModel } from './model';
import { SceneField, SceneSuggestButton } from './focus';
import { suggestionsFor } from './suggestions';

/** The scene: a field in a written comic, whose scene is the user's (REQ-524-5), else as the AI described it (#801). */
export const sceneOf = PanelTextDef.fragment((h, model: PanelTextModel, panel: Panel) => {
	const { comic } = h.props;
	const sceneView = !comic.written
		? h.section
				.attr('aria-labelledby', 'panel-text-scene')
				.children(
					h.h2.class(textStyles.heading).attr('id', 'panel-text-scene').children(m.sceneByAi()),
					h.p.class(panelTextStyles.sceneText).children(panel.visualDescription),
				)
		: h.form
				.class(panelTextStyles.textEdit)
				.attrs({ novalidate: '', 'aria-labelledby': 'panel-text-scene' })
				.on('submit', PanelTextMessage.SubmittedScene())
				.children(
					h.h2
						.class(textStyles.heading)
						.children(
							h.label
								.attrs({ id: 'panel-text-scene', for: 'panel-text-scene-field' })
								.children(m.scene()),
						),
					h.textarea
						.class(kit.textarea)
						.ref(SceneField)
						.attrs({
							id: 'panel-text-scene-field',
							rows: '3',
							...(model.scene?.empty
								? { 'aria-invalid': 'true', 'aria-describedby': 'panel-text-scene-error' }
								: {}),
						})
						.value(model.scene?.text ?? panel.visualDescription)
						.on('input', ({ value }) => PanelTextMessage.ChangedScene({ text: value }))
						.on('keydown', ({ key }) =>
							key === 'Escape' ? PanelTextMessage.CancelledScene() : undefined,
						),
					model.scene?.empty
						? h.p
								.class(textStyles.error)
								.attr('id', 'panel-text-scene-error')
								.children(m.sceneEmpty())
						: null,
					// Suggestions are for the scene as it is kept, so the button waits for Save or Cancel.
					model.scene === null && h.reads.preferences.ai
						? h.div.class(panelTextStyles.textActions).children(
								h.button
									.class(kit.button)
									.ref(SceneSuggestButton)
									.attrs({ type: 'button', 'aria-label': m.suggestForScene(), ...usesAi() })
									.on('click', PanelTextMessage.PressedSuggest({ kind: 'scene', index: 0 }))
									.children(aiLabel(h, m.suggest())),
							)
						: null,
					suggestionsFor(h, model, 'scene', 0),
					// Save and Cancel show once the scene has changed.
					model.scene === null
						? null
						: h.div
								.class(panelTextStyles.textActions)
								.children(
									h.button.class(kit.button).attr('type', 'submit').children(m.save()),
									h.button
										.class(kit.button)
										.attr('type', 'button')
										.on('click', PanelTextMessage.CancelledScene())
										.children(m.cancel()),
								),
				);

	return sceneView;
});

/** The panel's time, place and season. A written comic has none (REQ-524-2). */
export const settingView = PanelTextDef.fragment((h, panel: Panel) => {
	const setting = settingOf(panel);
	return setting.length === 0 || h.props.comic.written
		? null
		: h.section
				.attr('aria-labelledby', 'panel-text-setting')
				.children(
					h.h2.class(textStyles.heading).attr('id', 'panel-text-setting').children(m.setting()),
					h.dl
						.class(panelTextStyles.chips)
						.children(
							setting.map(({ key, label, value }) =>
								h.div
									.key(key)
									.class(panelTextStyles.chip)
									.children(h.dt.children(label()), h.dd.children(value())),
							),
						),
				);
});
