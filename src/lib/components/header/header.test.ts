import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { m } from '#lib/paraglide/messages.js';
import { Header } from './header';
import { HeaderHeight } from './header-height';

const link = (name: string) => HtmlLocator.role('link', { name });

describe('Header (REQ-294-2)', () => {
	it.effect('marks the current place, and only that one', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Header, { current: 'settings' });
			scene
				.expect(link(m.settings()))
				.toHaveAttribute('aria-current', 'page')
				.expect(link(m.library()))
				.toHaveAttributes({ 'aria-current': false, href: '/' })
				.expect(link(m.tusch()))
				.toHaveAttribute('href', '/')
				// It keeps the page's --header-height for as long as it is drawn (REQ-539-3).
				.expectMount(HeaderHeight());
		}),
	);

	it.effect('marks no place on a screen global navigation does not name', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Header, { current: null });
			scene
				.expect(link(m.library()))
				.toHaveAttributes({ 'aria-current': false })
				.expect(link(m.settings()))
				.toHaveAttributes({ 'aria-current': false })
				.expectMount(HeaderHeight());
		}),
	);
});
