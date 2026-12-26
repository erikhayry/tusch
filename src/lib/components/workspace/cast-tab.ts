import { Layer } from 'effect';
import { Component } from 'effect/ui';
import { Dialog } from 'effect/ui/kit';
import {
	FixCharacterCrop,
	RemoveCharacterMark,
	SaveCropBox,
	UndoCropFix,
} from '#lib/features/panels/client/character-crops.ts';
import { m } from '#lib/paraglide/messages.js';
import castStyles from './cast.module.css';
import textStyles from './text.module.css';
import dialogStyles from './dialog.module.css';
import kit from '../kit/surfaces.module.css';
import { CastMessage, type CastModel, CastTabDef } from './cast-tab/model';
import { cropId, cropUpdates, fixUpdates, inspected } from './cast-tab/cast-updates';
import { card, one } from './cast-tab/character-view';
import { inspector } from './cast-tab/crop-inspector';

export const CastTabNoDeps = CastTabDef.make({
	init: (): CastModel => ({
		inspecting: null,
		box: null,
		fix: null,
		runs: 0,
		confirming: false,
		changing: false,
		changeFailed: false,
	}),
	update: {
		...fixUpdates,
		...cropUpdates,
	},
	view: (h, model) => {
		const { comic, currentId, layout } = h.props;
		const shown = inspected(comic, model.inspecting);

		return Dialog(h, {
			props: { open: shown !== null, triggerId: shown ? cropId(shown.crop.id) : null },
			onEmit: {
				RequestedOpen: ({ triggerId }) =>
					triggerId?.startsWith('crop-')
						? CastMessage.OpenedCrop({ imageId: triggerId.slice('crop-'.length) })
						: undefined,
				RequestedClose: () => CastMessage.ClosedCrop(),
				Settled: () => undefined,
			},
			view: (dialog) => {
				const chosen = comic.characters.find(({ id }) => id === currentId);
				const all = () =>
					comic.characters.length === 0
						? h.p.class(textStyles.hint).children(m.noCharacters())
						: h.ul
								.class(castStyles.castCards)
								.children(comic.characters.map((character) => card(h, model, dialog, character)));
				return h.div.children(
					layout === 'one' ? chosen && one(h, model, dialog, chosen) : all(),
					dialog
						.portal(h.div)
						?.children(
							dialog.backdrop(h.div.class(kit.backdrop)),
							dialog
								.viewport(h.div.class(dialogStyles.dialogViewport))
								.children(inspector(h, model, dialog, shown)),
						),
				);
			},
		});
	},
});

export const CastTab = CastTabNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			FixCharacterCrop.layer,
			UndoCropFix.layer,
			RemoveCharacterMark.layer,
			SaveCropBox.layer,
		),
	),
);
