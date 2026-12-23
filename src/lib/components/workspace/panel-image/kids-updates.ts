import { Command } from 'effect/ui';
import { KeepPanelImage } from '#lib/features/panels/client/keep-panel-image.ts';
import { countWords, WORDS_TO_DRAW } from '#lib/features/comics/story-words.ts';
import { COVER_ID } from '#lib/types/comic.ts';
import { panelPlace } from '../selection';
import { PanelImageDef, PanelImageEvents, PanelImageMessage } from './model';
import { EMPTY_DRAFT, requestImage, running } from './drawing';
import { kidsReferences, kidsTarget, withStarter } from './kids-stage';
import { focusTalk } from './focus';

/** A kids comic's panel: Talk to the AI, and choosing between two pictures (#757). */
export const kidsUpdates = {
	// Draw my picture: the scene, speech and boxes of words, with the panel's characters
	// and their latest crops, and no instruction (#755).
	RequestedDrawing: PanelImageDef.update('RequestedDrawing', ($) => {
		const { comic, panelId } = $.props;
		// A kids cover: from the title, the characters and every scene, with no word gate (#758).
		if (panelId === COVER_ID) {
			if (running($.model.request)) {
				return $.model;
			}
			const cover = {
				panelId,
				...EMPTY_DRAFT,
				variant: null,
				replaces: comic.cover !== undefined,
				failure: null,
			};
			return $.evolve({ request: () => cover, partial: () => null, runs: (n) => n + 1 })
				.run(requestImage(comic.id, cover))
				.emit(PanelImageEvents.Drawing({ panelId }));
		}
		const place = panelId === null ? null : panelPlace(comic, panelId);
		if (
			place === null ||
			running($.model.request) ||
			countWords(place.panel.visualDescription) < WORDS_TO_DRAW
		) {
			return $.model;
		}
		const request = {
			panelId: place.panel.id,
			...EMPTY_DRAFT,
			references: kidsReferences(comic, place.panel),
			variant: null,
			replaces: place.panel.image !== undefined,
			failure: null,
		};
		return $.evolve({
			request: () => request,
			drawer: () => null,
			partial: () => null,
			runs: (n) => n + 1,
			ready: () => null,
		})
			.run(requestImage(comic.id, request))
			.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
	}),
	ChangedTalk: PanelImageDef.update('ChangedTalk', ($, { text }) => {
		const panelId = $.props.panelId;
		return panelId === null
			? $.model
			: $.evolve({ talk: (talk) => ({ ...talk, [panelId]: text }) });
	}),
	// The chip starts a sentence and the child finishes it, so focus goes back to the field.
	PickedTip: PanelImageDef.update('PickedTip', ($, { starter }) => {
		const panelId = $.props.panelId;
		if (panelId === null) {
			return $.model;
		}
		return $.evolve({
			talk: (talk) => ({ ...talk, [panelId]: withStarter(talk[panelId] ?? '', starter) }),
		}).run(focusTalk);
	}),
	// Redraw my picture: from the current picture, with what the child said (#757).
	RequestedRedraw: PanelImageDef.update('RequestedRedraw', ($) => {
		const { comic, panelId } = $.props;
		const target = kidsTarget(comic, panelId);
		const text = target === null ? '' : ($.model.talk[target.id] ?? '').trim();
		if (target === null || text === '' || running($.model.request) || !target.drawn) {
			return $.model;
		}
		const request = {
			panelId: target.id,
			...EMPTY_DRAFT,
			instructions: text,
			useCurrentImage: true,
			references: target.references,
			variant: null,
			replaces: true,
			failure: null,
		};
		return $.evolve({
			request: () => request,
			talk: (talk) => ({ ...talk, [request.panelId]: '' }),
			asked: (asked) => ({ ...asked, [request.panelId]: text }),
			changeFailed: () => null,
			runs: (n) => n + 1,
			ready: () => null,
		})
			.run(requestImage(comic.id, request))
			.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
	}),
	PressedKeep: PanelImageDef.update('PressedKeep', ($, { panelId }) => {
		if ($.model.keeping !== null || $.model.restoring !== null) {
			return $.model;
		}
		return $.evolve({ keeping: () => panelId, changeFailed: () => null }).run(
			KeepPanelImage.make({ comicId: $.props.comic.id, panelId }).pipe(
				Command.match({
					onSuccess: () => PanelImageMessage.Kept(),
					onFailure: () => PanelImageMessage.FailedKeep(),
				}),
				// The choice is gone before focus moves to the field under the picture.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	Kept: PanelImageDef.update('Kept', ($) => {
		const shown = $.model.keeping === $.props.panelId;
		const done = $.evolve({ keeping: () => null });
		return shown ? done.run(focusTalk) : done;
	}),
	FailedKeep: PanelImageDef.update('FailedKeep', ($) => {
		const panelId = $.model.keeping;
		return $.evolve({
			keeping: () => null,
			changeFailed: () => (panelId === null ? null : { panelId, change: 'keep' as const }),
		});
	}),
};
