// The document head for the route the App shows: the page's title, and the language.
import { Head } from 'effect/ui';
import { HtmlHead } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { AppRoute } from '#lib/routes.ts';
import { OVERLAY_TITLES } from './screens';

export const appHead = (route: AppRoute) => {
	const overlay = OVERLAY_TITLES[route._tag];
	return [
		Head.titleTemplate((title) => `${title} · ${m.tusch()}`),
		HtmlHead.lang(getLocale()),
		// The screen under a dialog sets its title too, and two titles leave it unset, so the
		// dialog's title is the page's (#793).
		...(overlay === undefined
			? []
			: [
					Head.reduce((below) =>
						below.title === undefined ? { title: `${overlay()} · ${m.tusch()}` } : below,
					),
				]),
	];
};
