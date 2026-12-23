// The toast that offers a replaced or removed image back.
import { Command } from 'effect/ui';
import { m } from '#lib/paraglide/messages.js';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import { OfferRestore } from '../../restore-toast/restore-toast';
import { panelPlace } from '../selection';

/** The toast that offers to restore goes: the offer was taken, or no longer holds. */
export const withdrawOffer = OfferRestore.make({ title: null }).pipe(Command.asNoop);

/** Offers to restore the image a new one has just replaced, on this panel or the cover. */
export const offerRestore = (comic: Comic, panelId: string) =>
	OfferRestore.make({
		title:
			panelId === COVER_ID
				? m.coverReplaced()
				: m.imageReplaced({ number: panelPlace(comic, panelId)?.number ?? '' }),
	}).pipe(Command.asNoop);
