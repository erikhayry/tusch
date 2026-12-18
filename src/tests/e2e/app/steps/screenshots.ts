import { expect } from '@playwright/test';
import { Then, When } from '../../bdd';
import { eachView, settled } from '../../everyView';
import { VIEW_NAMES, type ViewName } from '../../views';

When(
	/^I open each view of "([^"]*)" in the (light|dark) colour scheme$/,
	async ({ page, ctx, $test }, list: string, scheme: string) => {
		$test.skip(
			process.env.PLAYWRIGHT_SCREENSHOTS !== '1',
			'Screenshots run in CI (Linux container); see pnpm screenshots:update',
		);
		const names =
			list === 'every view' ? VIEW_NAMES : list.split(',').map((name) => name.trim() as ViewName);
		await eachView(
			page,
			ctx,
			async (view, name) => {
				await settled(view);
				await view.evaluate(() => document.fonts.ready);
				const file = scheme === 'dark' ? `${name}-dark.png` : `${name}.png`;
				await expect(view, name).toHaveScreenshot(file, { fullPage: true });
				return [];
			},
			{
				names,
				before: () => page.emulateMedia({ colorScheme: scheme === 'dark' ? 'dark' : 'light' }),
			},
		);
	},
);

Then('each looks as its baseline screenshot', ({ ctx }) => {
	// toHaveScreenshot already compared each view as it was opened; this only checks that
	// views were opened at all.
	expect(Object.keys(ctx.findings ?? {})).not.toHaveLength(0);
});
