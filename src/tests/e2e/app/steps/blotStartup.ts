// The animation of a slow start (#835), in a real app window (`installed`, bdd.ts).
import { expect, type Page } from '@playwright/test';
import type { DataTable } from 'playwright-bdd';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { holdAt, picture } from '../pages/startup';

type Played = { on: string; duration: number; at: { x: number; y: number } | null };
type Recorder = { played: Played[]; blot: { x: number; y: number } | null; shown: number };

/** What of the picture can be seen now: its letters in order, and Blot. */
const seen = (page: Page) =>
	page.evaluate(() => {
		const opacity = (selector: string) =>
			Number(getComputedStyle(document.querySelector(selector)!).opacity);
		const letters = [...document.querySelectorAll<SVGElement>('#startup [data-letter]')]
			.filter((letter) => getComputedStyle(letter).opacity === '1')
			.map((letter) => letter.dataset.letter)
			.join('');
		const blot =
			opacity('#startup .go') === 0 ||
			document.querySelector('#startup [data-blot] path')?.getBoundingClientRect().width === 0
				? 'not there'
				: opacity('#startup .face') === 0
					? 'a drop'
					: 'awake';
		return { letters, blot };
	});

/** Notes each animation a script starts, and where Blot was then: they are over in a moment. */
const recordScripted = () => {
	const recorder: Recorder = { played: [], blot: null, shown: 0 };
	Object.assign(window, { startupRecorder: recorder });
	const animate = Element.prototype.animate;
	Element.prototype.animate = function (keyframes, options) {
		const body = document.querySelector('#startup [data-blot] path')?.getBoundingClientRect();
		if (body && (this.id === 'app' || this.id === 'startup')) {
			recorder.blot = { x: body.x + body.width / 2, y: body.y + body.height / 2 };
			const circle = /circle\(0 at ([\d.]+)px ([\d.]+)px\)/.exec(JSON.stringify(keyframes));
			recorder.played.push({
				on: this.id,
				duration: typeof options === 'object' ? Number(options.duration) : (options ?? 0),
				at: circle ? { x: Number(circle[1]), y: Number(circle[2]) } : null,
			});
		}
		return animate.call(this, keyframes, options);
	};
};

const recorded = (page: Page) =>
	page.evaluate(() => (window as unknown as { startupRecorder: Recorder }).startupRecorder);

Given('my phone asks for reduced motion', async ({ installed }) => {
	await installed.emulateMedia({ reducedMotion: 'reduce' });
});

// REQ-835-1

Then('this happens, after so many seconds:', async ({ installed }, table: DataTable) => {
	for (const { seconds, letters, Blot: blot } of table.hashes()) {
		await holdAt(installed, Number(seconds));
		expect(await seen(installed), `after ${seconds} s`).toEqual({ letters, blot });
	}
});

// REQ-835-2, REQ-835-3, REQ-835-4

When(/^the code arrives after ([\d.]+) seconds$/, async ({ installed, ctx }, seconds: string) => {
	await expect(picture(installed)).toBeVisible();
	await holdAt(installed, Number(seconds));
	await installed.evaluate(recordScripted);
	ctx.releaseCode?.();
	await installed.locator('html[data-hydrated]').waitFor({ state: 'attached' });
});

Then(
	'the app opens in a circle from where Blot is, in under half a second',
	async ({ installed }) => {
		await expect.poll(async () => (await recorded(installed)).played).toHaveLength(1);
		const { played, blot } = await recorded(installed);
		expect(played[0]?.on).toBe('app');
		expect(played[0]?.duration).toBeLessThan(500);
		expect(played[0]?.at?.x).toBeCloseTo(blot?.x ?? NaN, 0);
		expect(played[0]?.at?.y).toBeCloseTo(blot?.y ?? NaN, 0);
	},
);

Then('the picture only fades, in under 0.2 seconds', async ({ installed }) => {
	await expect.poll(async () => (await recorded(installed)).played).toHaveLength(1);
	const [fade] = (await recorded(installed)).played;
	expect(fade).toMatchObject({ on: 'startup', at: null });
	expect(fade?.duration).toBeLessThan(200);
});

Then('after 5 seconds I still see only the "T"', async ({ installed }) => {
	await holdAt(installed, 5);
	expect(await seen(installed)).toEqual({ letters: 'T', blot: 'not there' });
});

Then('the app shows at once, with nothing moving', async ({ installed }) => {
	await expect(installed.locator('#startup')).toHaveCount(0);
	expect((await recorded(installed)).played).toEqual([]);
});

// REQ-835-5

When('I go to its Settings and back to my library', async ({ installed }) => {
	await expect(installed.locator('#startup')).toHaveCount(0);
	await installed.evaluate(() => {
		const recorder: Recorder = { played: [], blot: null, shown: 0 };
		Object.assign(window, { startupRecorder: recorder });
		new MutationObserver(() => {
			recorder.shown += document.getElementById('startup') ? 1 : 0;
		}).observe(document, { childList: true, subtree: true });
	});
	await activate(installed, installed.getByRole('link', { name: m.settings(), exact: true }));
	const dialog = installed.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await installed.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
});

Then('the picture never came back', async ({ installed }) => {
	await expect(installed.getByRole('heading', { level: 1, name: m.yourComics() })).toBeVisible();
	expect((await recorded(installed)).shown).toBe(0);
	await expect(installed.locator('#startup')).toHaveCount(0);
});
