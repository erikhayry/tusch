import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { getComic } from '#lib/features/comics/client/comic-selectors.ts';
import { comicStore } from '#lib/features/comics/client/comic-store.svelte.ts';
import { localizedHref } from '#lib/components/header/header-navigation.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { z } from 'zod';

export const AiNotificationKindEnum = z.enum(['comic', 'cover', 'panelImage', 'panel', 'crop']);
export type AiNotificationKind = z.infer<typeof AiNotificationKindEnum>;

/**
 * Where a finished action's result belongs. Panel actions name the panel by id, or by its
 * 1-based number for insert panel (the panel the new one goes after, which the user acted on).
 */
export const AiNotificationTargetSchema = z.object({
	comicId: z.string().optional(),
	panelId: z.string().optional(),
	panelNumber: z.number().optional(),
});
export type AiNotificationTarget = z.infer<typeof AiNotificationTargetSchema>;

export const NotificationPermissionEnum = z.enum(['unsupported', 'default', 'granted', 'denied']);
export type NotificationPermissionState = z.infer<typeof NotificationPermissionEnum>;

function readPermission(): NotificationPermissionState {
	if (typeof Notification === 'undefined') {
		return NotificationPermissionEnum.enum.unsupported;
	}
	return Notification.permission;
}

class NotificationPermissionStore {
	/** Read once at load, then updated by the button; the page never asks on its own. */
	state = $state<NotificationPermissionState>(
		typeof window === 'undefined' ? NotificationPermissionEnum.enum.unsupported : readPermission(),
	);

	async request() {
		const answer = await Notification.requestPermission();
		this.state = answer;
	}
}

export const notificationPermission = new NotificationPermissionStore();

const TITLES: Record<AiNotificationKind, { ready: () => string; failed: () => string }> = {
	comic: { ready: () => m.notifyComicReady(), failed: () => m.notifyComicFailed() },
	cover: { ready: () => m.notifyCoverReady(), failed: () => m.notifyCoverFailed() },
	panelImage: {
		ready: () => m.notifyPanelImageReady(),
		failed: () => m.notifyPanelImageFailed(),
	},
	panel: { ready: () => m.notifyPanelReady(), failed: () => m.notifyPanelFailed() },
	crop: { ready: () => m.notifyCropReady(), failed: () => m.notifyCropFailed() },
};

/** The panel's 1-based number and id, or undefined when the comic or panel isn't stored. */
function locatePanel(comic: Comic | undefined, target: AiNotificationTarget) {
	if (!comic) {
		return undefined;
	}
	const index =
		target.panelId !== undefined
			? comic.panels.findIndex((panel) => panel.id === target.panelId)
			: (target.panelNumber ?? 0) - 1;
	const panel = comic.panels[index];
	return panel ? { number: index + 1, id: panel.id } : undefined;
}

/**
 * Shows the notification for a finished AI action, but only when the tab is hidden and the
 * user has granted permission. Call it after the result is saved, so the comic is in the store.
 */
export function notifyAiFinished(
	kind: AiNotificationKind,
	succeeded: boolean,
	target: AiNotificationTarget,
) {
	if (document.visibilityState !== 'hidden') {
		return;
	}
	if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
		return;
	}

	const comic = target.comicId ? getComic(comicStore.comics, target.comicId) : undefined;
	const panel = locatePanel(comic, target);
	const parts = [comic?.title, panel ? m.notifyPanelNumber({ n: panel.number }) : undefined];
	const title = TITLES[kind][succeeded ? 'ready' : 'failed']();
	const notification = new Notification(title, {
		body: parts.filter((part) => part !== undefined && part !== '').join(', '),
	});

	notification.onclick = () => {
		window.focus();
		if (!comic) {
			return;
		}
		void goto(
			panel
				? resolve(localizedHref(`/comic/${comic.id}/${panel.id}`))
				: resolve(localizedHref(`/comic/${comic.id}`)),
		);
	};
}
