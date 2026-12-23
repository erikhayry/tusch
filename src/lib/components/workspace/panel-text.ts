import { Component } from 'effect/ui';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { SuggestTexts } from '#lib/features/panels/client/suggest-texts.ts';
import { m } from '#lib/paraglide/messages.js';
import panelTextStyles from './panel-text.module.css';
import textStyles from './text.module.css';
import { NO_LINE, PanelTextDef, type PanelTextModel } from './panel-text/model';
import { newTexts, textEdits } from './panel-text/text-updates';
import { suggestions } from './panel-text/suggestions';
import { captionsOf, linesOf, newLineForm } from './panel-text/lists';
import { sceneOf, settingView } from './panel-text/scene';

/**
 * A panel's captions and dialogue in the inspector, each edited, moved and removed in place,
 * with "Add caption", the AI's description of the scene folded, and the setting as chips
 * (docs/v2/ux-proposal.md, "Inspector"). Each edit is one write.
 */
export const PanelTextNoDeps = PanelTextDef.make({
	init: (): PanelTextModel => ({
		editing: null,
		newCaption: '',
		newCaptionEmpty: false,
		saving: false,
		failed: false,
		newLine: NO_LINE,
		speakersOpen: false,
		scene: null,
		suggesting: null,
	}),
	update: { ...textEdits, ...newTexts, ...suggestions },
	view: (h, model) => {
		const { comic, panelId } = h.props;
		const panel = comic.panels.find(({ id }) => id === panelId);
		if (!panel) {
			return h.div.attr('hidden', '');
		}
		return h.div
			.class(panelTextStyles.panelText)
			.children(
				...captionsOf(h, model, panel),
				...linesOf(h, model, panel),
				newLineForm(h, model),
				model.failed
					? h.p.class(textStyles.error).attr('role', 'alert').children(m.textNotSaved())
					: null,
				sceneOf(h, model, panel),
				settingView(h, panel),
			);
	},
});

export const PanelText = PanelTextNoDeps.pipe(
	Component.provide(ChangePanelText.layer),
	Component.provide(SuggestTexts.layer),
);
