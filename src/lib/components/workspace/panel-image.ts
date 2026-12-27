// A panel's image in the workspace: drawing it, checking it, changing it and the Redraw box.
import { Layer } from 'effect';
import { Component } from 'effect/ui';
import { HtmlSubscription } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';
import { ApprovePanelImage } from '#lib/features/panels/client/approve-panel-image.ts';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { GetAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import { PreparePhoto } from '#lib/features/panels/client/prepare-photo.ts';
import { RemovePanelImage } from '#lib/features/panels/client/remove-panel-image.ts';
import { KeepPanelImage } from '#lib/features/panels/client/keep-panel-image.ts';
import { RestorePanelImage } from '#lib/features/panels/client/restore-panel-image.ts';
import { UploadPanelImage } from '#lib/features/panels/client/upload-panel-image.ts';
import { m } from '#lib/paraglide/messages.js';
import { OfferRestore, withRestoreToast } from '../restore-toast/restore-toast';
import cardStyles from '../activity-card/activity-card.module.css';
import { PanelImageDef, PanelImageMessage, type PanelImageModel } from './panel-image/model';
import { briefUpdates } from './panel-image/brief-updates';
import { questionUpdates } from './panel-image/question-updates';
import { reviewUpdates } from './panel-image/review-updates';
import { kidsUpdates } from './panel-image/kids-updates';
import { requestUpdates } from './panel-image/request-updates';
import { changeUpdates } from './panel-image/change-updates';
import { kidsStage } from './panel-image/kids-stage';
import { pictureHeading, stage } from './panel-image/stage';
import { statusBar } from './panel-image/request-card';

/** What a screen reader hears of a panel whose picture is checked or ready. */
const heard = ({ checked, ready }: typeof PanelImageModel.Type) => {
	if (checked !== null) {
		return m.panelChecked({ number: checked });
	}
	return ready === null ? '' : m.panelReady({ number: ready });
};

export const PanelImageNoDeps = PanelImageDef.make({
	onPropsChange: (props, previous) => {
		if ((props.drawLandscapes ?? 0) > (previous.drawLandscapes ?? 0)) {
			return PanelImageMessage.AskedLandscapes();
		}
		return (props.focusControls ?? 0) > (previous.focusControls ?? 0)
			? PanelImageMessage.AskedFocusControls()
			: undefined;
	},
	init: () => ({
		drawer: null,
		request: null,
		runs: 0,
		tab: 'portrait' as const,
		partial: null,
		removing: null,
		restoring: null,
		offered: null,
		changeFailed: null,
		uploading: null,
		uploadError: null,
		talk: {},
		asked: {},
		keeping: null,
		wide: false,
		ready: null,
		checked: null,
		landscapes: null,
		waiting: [],
	}),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery('(min-width: 48em)', (wide) =>
			PanelImageMessage.ChangedWide({ wide }),
		),
	],
	update: {
		...briefUpdates,
		...questionUpdates,
		...reviewUpdates,
		...kidsUpdates,
		...requestUpdates,
		...changeUpdates,
		ChangedWide: ($, { wide }) => $.evolve({ wide: () => wide }),
	},
	view: (h, model) =>
		withRestoreToast(h, {
			body: h.props.comic.kids
				? kidsStage(h, model, h.props, h.reads.preferences.provider, h.reads.preferences.ai)
				: [
						pictureHeading(h, model, h.props, h.reads.preferences.ai),
						stage(h, model, h.props, h.queries.loop, h.reads.preferences.ai),
						statusBar(h, model, h.props.comic, h.reads.preferences.provider),
						// Always drawn, so a panel that is ready while focus is elsewhere is heard.
						h.p.class(cardStyles.visuallyHidden).attr('role', 'status').children(heard(model)),
					],
			onRestore: PanelImageMessage.PressedRestore({ panelId: model.offered ?? '' }),
			onDismissed: () => PanelImageMessage.DismissedOffer(),
		}),
});

export const PanelImage = PanelImageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreatePanelImage.layer,
			RemovePanelImage.layer,
			RestorePanelImage.layer,
			KeepPanelImage.layer,
			AskPanelQuestions.layer,
			ReviewPanelImage.layer,
			ApprovePanelImage.layer,
			GetAiLoop.layer,
			OfferRestore.layer.pipe(Layer.provideMerge(Toaster.layer)),
			UploadPanelImage.layer,
			PreparePhoto.layer,
		),
	),
);
