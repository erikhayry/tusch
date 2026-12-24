// What the AI still needs before it can make a comic (#1001), and a dialog that takes it where the
// user is, so nothing they typed is lost: the key first, then the models.
import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Html } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { m } from '#lib/paraglide/messages.js';
import { KeyForm } from './key-form';
import { ModelsDialog } from './models-form';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';
import surface from '../kit/surfaces.module.css';

export const NeededByAiSchema = Schema.Literals(['key', 'models']);
type NeededByAi = typeof NeededByAiSchema.Type;

/** What is missing, or null when nothing is, or while the server hasn't said. */
export const neededByAi = (
	status: AsyncResult.AsyncResult<SettingsStatus, unknown>,
): NeededByAi | null => {
	if (!AsyncResult.isSuccess(status)) {
		return null;
	}
	const { hasKey, textModel, imageModel } = status.value;
	if (!hasKey) {
		return 'key';
	}
	return textModel === null || imageModel === null ? 'models' : null;
};

/** What it says, and what the button that opens the dialog does. */
const AI_NEEDS: Record<NeededByAi, { line: () => string; action: () => string }> = {
	key: { line: m.needsKey, action: m.addKey },
	models: { line: m.needsModels, action: m.chooseModels },
};

/** Says what is missing, with the button that takes it; nothing when nothing is. */
export const aiNeedsLine = <M>(
	h: Html.H<M>,
	needed: NeededByAi | null,
	onOpen: (step: NeededByAi) => M,
) =>
	needed === null
		? null
		: h.div
				.class(styles.needs)
				.attr('data-needs-ai', '')
				.children(
					h.p.class(styles.hint).children(AI_NEEDS[needed].line()),
					h.button
						.class(kit.button)
						.attrs({ type: 'button', 'aria-haspopup': 'dialog' })
						.on('click', onOpen(needed))
						.children(AI_NEEDS[needed].action()),
				);

/**
 * The dialog of the step it is at, if any. A dialog that closes names its own step, so the key's,
 * going as the models' opens, can't close that one too.
 */
export const aiSetupDialog = <M>(
	h: Html.H<M>,
	options: {
		readonly step: NeededByAi | null;
		readonly onKeySaved: (modelsSaved: boolean) => M;
		readonly onClose: (step: NeededByAi) => M;
	},
) =>
	h.div.class(styles.setup).children(
		Dialog(h, {
			key: 'setup-key',
			props: { open: options.step === 'key' },
			onEmit: {
				RequestedOpen: () => undefined,
				RequestedClose: () => options.onClose('key'),
				Settled: () => undefined,
			},
			view: (dialog) =>
				h.div(
					dialog.portal(h.div)?.children(
						dialog.backdrop(h.div.class(surface.backdrop)) ?? null,
						dialog.popup(h.div.class(surface.dialog)).children(
							dialog.title(h.h2.class(styles.groupTitle)).children(m.keyStepTitle()),
							KeyForm(h, {
								props: { place: 'composer' },
								onEmit: { Saved: ({ modelsSaved }) => options.onKeySaved(modelsSaved) },
							}),
							dialog.close(h.button.class(kit.button)).children(m.later()),
						),
					),
				),
		}),
		ModelsDialog(h, { open: options.step === 'models', onClose: () => options.onClose('models') }),
	);
