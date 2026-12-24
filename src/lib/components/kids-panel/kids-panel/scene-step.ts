// Step 1: what happens.
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import styles from '../kids-panel.module.css';
import kit from '../../kit/controls.module.css';
import { KidsPanelDef, KidsPanelMessage, type KidsPanelModel } from './model';

const SceneField = Html.ref('KidsPanel.scene', 'textarea');

/** 1. What happens: the scene, with questions to think about under it. */
export const sceneStep = KidsPanelDef.fragment((h, model: KidsPanelModel) => {
	return h.section
		.class(styles.step)
		.attr('aria-labelledby', 'kids-scene-title')
		.children(
			h.h2
				.class(styles.stepTitle)
				.attr('id', 'kids-scene-title')
				.children(h.label.attr('for', 'kids-scene').children(m.kidsStepScene())),
			h.textarea
				.class(kit.textarea)
				.ref(SceneField)
				.attrs({ id: 'kids-scene', rows: '4', 'aria-describedby': 'kids-scene-questions' })
				.value(model.scene)
				.on('input', ({ value }) => KidsPanelMessage.ChangedScene({ text: value }))
				.on('change', KidsPanelMessage.LeftScene()),
			h.p.class(styles.hint).attr('id', 'kids-scene-questions').children(m.kidsSceneQuestions()),
		);
});
