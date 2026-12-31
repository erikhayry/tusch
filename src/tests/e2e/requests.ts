import type { Page, Request } from '@playwright/test';

/** The API requests a scenario holds or fails, by the names its steps use. */
export const API_PATHS = {
	comic: '/api/comics',
	/** What the AI asks about a story before it writes the comic (#884). */
	storyQuestions: '/api/comics/story-questions',
	/** The outline the AI proposes before it writes the comic (#885). */
	storyOutline: '/api/comics/story-outline',
	/** What the AI says of a comic's story once it is written (#886). */
	storyCheck: '/api/comics/story-check',
	panel: '/api/comics/panel',
	panelImage: '/api/comics/panel-image',
	/** What the AI asks before it draws a panel (#880). */
	panelQuestions: '/api/comics/panel-questions',
	panelReview: '/api/comics/panel-review',
	/** Other ways to say a caption, a line or a scene (#887). */
	textSuggestions: '/api/comics/text-suggestions',
	/** One attached photo, sent ahead of the panel image request. */
	photo: '/api/comics/photo',
	coverImage: '/api/comics/cover-image',
	/** The next 20 panels of a long comic, one request each (#1074). */
	morePanels: '/api/comics/more-panels',
	style: '/api/comics/style',
	key: '/api/settings/key',
	models: '/api/settings/models',
} as const;
export type ApiRequest = keyof typeof API_PATHS;

/** How the next sends of a request go: through, failing, or held until the step says. */
export type Plan = {
	/** The first sends that fail as if the connection dropped. */
	readonly failFirst?: number;
	/** Held until `finish()`, so a step can look at what shows meanwhile. */
	readonly hold?: boolean;
	/** With `hold`, whether the held send then fails instead of going through. */
	readonly failOnFinish?: boolean;
	/** The nth send (1 is the first) fails as if the connection dropped; the others go through. */
	readonly failAt?: number;
	/** The nth send is held until `finish()`; the others go through. */
	readonly holdAt?: number;
};

/** What the browser sent, and the handle that lets a held request go on. */
export type Controlled = {
	readonly bodies: string[];
	/** The held sends go on, or fail: as the plan says, unless `fail` says otherwise. */
	finish(fail?: boolean): void;
	/** Sends the browser itself aborted, such as on Cancel. */
	readonly aborted: Request[];
};

/**
 * Takes over one API request with `page.route`, a test-only hook (testing.md): it records
 * what was sent and fails or holds it as the plan says. Other requests are untouched.
 */
export async function control(page: Page, request: ApiRequest, plan: Plan = {}) {
	let release: (fail: boolean) => void = () => undefined;
	const gate = new Promise<boolean>((resolve) => {
		release = resolve;
	});
	const controlled: Controlled = {
		bodies: [],
		finish: (fail = plan.failOnFinish ?? false) => release(fail),
		aborted: [],
	};
	const path = API_PATHS[request];
	page.on('requestfailed', (failed) => {
		if (
			new URL(failed.url()).pathname === path &&
			/abort/i.test(failed.failure()?.errorText ?? '')
		) {
			controlled.aborted.push(failed);
		}
	});
	await page.route(
		(url) => url.pathname === path,
		async (route) => {
			if (route.request().method() !== 'POST') {
				return route.fallback();
			}
			controlled.bodies.push(route.request().postData() ?? '');
			const sent = controlled.bodies.length;
			if (sent <= (plan.failFirst ?? 0) || sent === plan.failAt) {
				return route.abort('connectionfailed');
			}
			const fail = plan.hold || sent === plan.holdAt ? await gate : false;
			// The page may have given up on it meanwhile (Cancel), and then there's nothing to send.
			await (fail ? route.abort('connectionfailed') : route.continue()).catch(() => undefined);
		},
	);
	return controlled;
}
