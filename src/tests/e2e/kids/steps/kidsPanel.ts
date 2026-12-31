// A kids comic's panel screen: write first, then draw (#755).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, typeInto } from '../../keyboard';
import { KIDS_COMIC, startKidsComic } from '../../kidsComic';
import { setUpAi } from '../../createdComic';
import { control } from '../../requests';
import { storedComic } from '../../storage';
import { KidsPanelPage } from '../pages/kidsPanelPage';

Given(
	'I started a kids comic titled {string} with {string} and {string}',
	async ({ page, ctx }, title: string, first: string, second: string) => {
		const [mira, cat] = KIDS_COMIC.characters;
		ctx.comicUrl = await startKidsComic(page, {
			title,
			characters: [
				{ name: first, look: mira.look },
				{ name: second, look: cat.look },
			],
		});
		await expect(new KidsPanelPage(page).scene).toBeVisible();
	},
);

// The grown-up sets up the key beforehand, so the child is never asked (#754).
Given('a grown-up set up the OpenAI key and models in Settings', async ({ page }) => {
	await setUpAi(page);
});

Then(
	'the screen is titled {string} and shows {string}, {string} and {string}',
	async ({ page }, heading: string, scene: string, cast: string, speech: string) => {
		const kids = new KidsPanelPage(page);
		await expect(kids.heading).toHaveText(heading);
		const main = page.getByRole('main');
		for (const title of [scene, cast, speech]) {
			await expect(main.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
		}
		await expect(kids.scene).toBeVisible();
		await expect(kids.scene).toHaveAccessibleDescription(m.kidsSceneQuestions());
	},
);

Then(
	'it has {string} and {string} links, and no pages, upload, crop, details or export controls',
	async ({ page }, library: string, read: string) => {
		const main = page.getByRole('main');
		await expect(main.getByRole('link', { name: library, exact: true })).toBeVisible();
		await expect(main.getByRole('link', { name: read, exact: true })).toBeVisible();
		for (const name of [m.uploadImage(), m.coverAndSettings(), m.addCaption()]) {
			await expect(main.getByRole('button', { name, exact: true })).toHaveCount(0);
		}
		await expect(main.getByRole('tab')).toHaveCount(0);
		await expect(main.getByText(m.pagesTab(), { exact: true })).toHaveCount(0);
	},
);

/** Replaces what happens with `scene`, then waits until it is kept. */
async function writeScene(page: import('@playwright/test').Page, url: string, scene: string) {
	const kids = new KidsPanelPage(page);
	await typeInto(page, kids.scene, scene);
	await expect
		.poll(async () => (await storedComic(page, url)).panels.map((p) => p.visualDescription))
		.toContain(scene);
}

When('I write {string} as what happens', async ({ page, ctx }, scene: string) => {
	await writeScene(page, ctx.comicUrl!, scene);
});

Then(
	"{string} can't be pressed, and says {string}",
	async ({ page }, button: string, hint: string) => {
		const kids = new KidsPanelPage(page);
		expect(button).toBe(m.kidsDrawPicture());
		await expect(kids.draw).toBeDisabled();
		await expect(kids.draw).toHaveAccessibleDescription(`${hint} ${m.usesAi()}`);
	},
);

Then('{string} can be pressed', async ({ page }, button: string) => {
	expect(button).toBe(m.kidsDrawPicture());
	await expect(new KidsPanelPage(page).draw).toBeEnabled();
});

When(
	'I write {string} as what happens, put {string} in the panel and press {string}',
	async ({ page, ctx }, scene: string, name: string, button: string) => {
		expect(button).toBe(m.kidsDrawPicture());
		ctx.requests = await control(page, 'panelImage');
		// Saving the key may have left the panel, so it opens again.
		await new KidsPanelPage(page).goto(ctx.comicUrl!);
		await writeScene(page, ctx.comicUrl!, scene);
		const kids = new KidsPanelPage(page);
		await activate(page, kids.castToggle(name));
		await expect(kids.castToggle(name)).toHaveAttribute('aria-pressed', 'true');
		await expect
			.poll(async () => (await storedComic(page, ctx.comicUrl!)).panels[0]?.characterIds)
			.toHaveLength(1);
		await activate(page, kids.draw);
	},
);

Then('the panel shows its picture', async ({ page, ctx }) => {
	await expect
		.poll(async () => (await storedComic(page, ctx.comicUrl!)).panels[0]?.image?.portrait)
		.toBeDefined();
	await expect(page.getByRole('main').getByRole('img')).toBeVisible();
	await expect(new KidsPanelPage(page).draw).toHaveCount(0);
});

Then(
	'the picture was asked for with my scene and only {string}, and no instructions',
	async ({ ctx }, name: string) => {
		const [body] = ctx.requests!.bodies;
		const sent = JSON.parse(body!) as {
			panel: { visualDescription: string };
			characters: { name: string }[];
			instructions: string;
			globalInstructions?: string;
			imageFormat: string;
		};
		expect(sent.panel.visualDescription).toBe('The cat climbs the tall tree to save the kite');
		expect(sent.characters.map((character) => character.name)).toEqual([name]);
		expect(sent.instructions).toBe('');
		expect(sent.globalInstructions).toBeUndefined();
		expect(sent.imageFormat).toBe('portrait');
	},
);

When(
	'I put {string} in the panel and add a new character {string} who looks like {string}',
	async ({ page }, name: string, newName: string, look: string) => {
		const kids = new KidsPanelPage(page);
		await activate(page, kids.castToggle(name));
		await expect(kids.castToggle(name)).toHaveAttribute('aria-pressed', 'true');
		await activate(
			page,
			kids.cast.getByRole('button', { name: m.kidsNewCharacter(), exact: true }),
		);
		const main = page.getByRole('main');
		await expect(main.getByLabel(m.characterName(), { exact: true })).toBeFocused();
		await page.keyboard.type(newName);
		await typeInto(page, main.getByLabel(m.kidsCharacterLook(), { exact: true }), look);
		await activate(page, main.getByRole('button', { name: m.kidsAddCharacterHere(), exact: true }));
		await expect(kids.castToggle(newName)).toBeFocused();
	},
);

Then(
	"{string} and {string} are in the panel, and {string} isn't",
	async ({ page }, first: string, second: string, out: string) => {
		const kids = new KidsPanelPage(page);
		await expect(kids.castToggle(first)).toHaveAttribute('aria-pressed', 'true');
		await expect(kids.castToggle(second)).toHaveAttribute('aria-pressed', 'true');
		await expect(kids.castToggle(out)).toHaveAttribute('aria-pressed', 'false');
	},
);

Then(
	'the stored comic has {string} who looks like {string}',
	async ({ page, ctx }, name: string, look: string) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		const character = comic.characters.find((each) => each.name === name);
		expect(character?.look).toBe(look);
		expect(comic.panels[0]?.characterIds).toContain(character?.id);
	},
);

/** The child's speech, kept with its Add button. */
async function addSpeech(page: Page, speech: string, name: string) {
	const kids = new KidsPanelPage(page);
	await activate(page, kids.speech.getByRole('button', { name: m.kidsAddSpeech(), exact: true }));
	const speaker = kids.speech
		.getByRole('radiogroup', { name: m.kidsWhoSays() })
		.getByRole('radio', { name, exact: true });
	await expect(kids.speech.getByLabel(m.kidsWhatSay(), { exact: true })).toBeFocused();
	if ((await speaker.getAttribute('aria-checked')) !== 'true') {
		await page.keyboard.press('Shift+Tab');
		for (
			let step = 0;
			step < 4 && (await speaker.getAttribute('aria-checked')) !== 'true';
			step++
		) {
			await page.keyboard.press('ArrowRight');
		}
	}
	await expect(speaker).toHaveAttribute('aria-checked', 'true');
	await typeInto(page, kids.speech.getByLabel(m.kidsWhatSay(), { exact: true }), speech);
	await activate(page, kids.speech.getByRole('button', { name: m.kidsAdd(), exact: true }));
}

/** The child's speech and then a box of words, each kept with its Add button. */
async function addSpeechAndBox(page: Page, speech: string, name: string, box: string) {
	const kids = new KidsPanelPage(page);
	await addSpeech(page, speech, name);
	const addBox = kids.speech.getByRole('button', { name: m.kidsAddBox(), exact: true });
	await expect(
		kids.speech.getByRole('button', { name: m.kidsAddSpeech(), exact: true }),
	).toBeFocused();
	await activate(page, addBox);
	await expect(kids.speech.getByLabel(m.kidsBoxText(), { exact: true })).toBeFocused();
	await page.keyboard.type(box);
	await activate(page, kids.speech.getByRole('button', { name: m.kidsAdd(), exact: true }));
	await expect(addBox).toBeFocused();
}

When(
	'I add speech {string} for {string} and a box of words {string}',
	async ({ page }, speech: string, name: string, box: string) => {
		await addSpeechAndBox(page, speech, name, box);
	},
);

Given(
	'I added speech {string} for {string} and a box of words {string}',
	async ({ page }, speech: string, name: string, box: string) => {
		await addSpeechAndBox(page, speech, name, box);
	},
);

Then('the panel keeps the speech and the box of words', async ({ page, ctx }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.speech.getByLabel(m.kidsSpeechOf({ name: 'Cat' }))).toHaveValue(
		"Hold on, I'm coming!",
	);
	await expect(kids.speech.getByLabel(m.kidsBoxNumber({ number: 1 }))).toHaveValue(
		'Meanwhile in the park',
	);
	const [panel] = (await storedComic(page, ctx.comicUrl!)).panels;
	expect(panel?.captions).toEqual(['Meanwhile in the park']);
	expect(panel?.dialogue.map(({ text }) => text)).toEqual(["Hold on, I'm coming!"]);
});

// Also the editor's Export menu, which says where the comic lives while it is open (REQ-795-1).
Then('it says {string}', async ({ page }, words: string) => {
	const menu = page.getByRole('menu');
	if (await menu.isVisible()) {
		await expect(menu.getByText(words, { exact: true })).toBeVisible();
		await page.keyboard.press('Escape');
		return;
	}
	await expect(new KidsPanelPage(page).words).toHaveText(words);
});

// The panel that was open has an address of the same shape, so the step waits for another
// panel's address and for its screen: typing before that lands in the one that closes (#933).
When('I add a new panel', async ({ page, ctx }) => {
	const kids = new KidsPanelPage(page);
	const before = page.url();
	const { title, panels } = await storedComic(page, ctx.comicUrl!);
	const count = panels.length + 1;
	await activate(page, kids.newPanel);
	await expect(page).toHaveURL(
		(url) => url.href !== before && /\/panel\/[0-9a-f-]{36}$/.test(url.pathname),
	);
	await expect(kids.heading).toHaveText(m.kidsPanelHeading({ title, number: count, count }));
	await expect(kids.scene).toHaveValue('');
});

Then(
	'the screen is titled {string} with nothing written yet',
	async ({ page }, heading: string) => {
		const kids = new KidsPanelPage(page);
		await expect(kids.heading).toHaveText(heading);
		await expect(kids.scene).toHaveValue('');
	},
);

When('I go to "Previous panel"', async ({ page }) => {
	await activate(page, new KidsPanelPage(page).previousPanel);
});

Then(
	'the screen is titled {string} and what happens is {string}',
	async ({ page }, heading: string, scene: string) => {
		const kids = new KidsPanelPage(page);
		await expect(kids.heading).toHaveText(heading);
		await expect(kids.scene).toHaveValue(scene);
	},
);

// REQ-907-1: a long name has no spaces to wrap at, so the chip must break it itself.
When('I look at its first panel on a 320 px wide phone', async ({ page, ctx }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(new KidsPanelPage(page).scene).toBeVisible();
});

Then('nothing on the panel is wider than the phone', async ({ page }) => {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

// REQ-1106-1: the row's Remove button keeps its label on one line unless it may wrap.
When(
	'I add speech {string} for {string} on a {int} px wide screen',
	async ({ page, ctx }, speech: string, name: string, width: number) => {
		// The shared "doesn't scroll sideways" step checks the widths in ctx.
		ctx.widths = [width];
		await page.setViewportSize({ width, height: 800 });
		await addSpeech(page, speech, name);
	},
);

Then('I can read the whole of the button that removes what they say', async ({ page }) => {
	const button = new KidsPanelPage(page).speech.getByRole('button', {
		name: m.kidsRemoveSpeech({ name: 'Bartholomewthemagnificentflyingdragonkitten' }),
		exact: true,
	});
	await expect(button).toBeVisible();
	const fit = await button.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const words = element.parentElement?.querySelector('input');
		return {
			textCut: element.scrollWidth - element.clientWidth,
			left: box.left,
			right: box.right,
			screen: document.documentElement.clientWidth,
			// The words beside it must stay readable too, not give the button all their room.
			wordsCut: words ? words.scrollWidth - words.clientWidth : Infinity,
		};
	});
	expect(fit.wordsCut).toBeLessThanOrEqual(0);
	expect(fit.textCut).toBeLessThanOrEqual(0);
	expect(fit.left).toBeGreaterThanOrEqual(0);
	expect(fit.right).toBeLessThanOrEqual(fit.screen);
});

// REQ-1078-6

When('I change the speech to {string}', async ({ page, ctx }, text: string) => {
	const kids = new KidsPanelPage(page);
	await typeInto(page, kids.speech.getByLabel(m.kidsSpeechOf({ name: 'Cat' })), text);
	await expect(kids.speech.getByLabel(m.kidsSpeechOf({ name: 'Cat' }))).toHaveValue(text);
	// The field keeps its words when its change is committed.
	await page.keyboard.press('Enter');
	await expect
		.poll(async () => (await storedComic(page, ctx.comicUrl!)).panels[0]?.dialogue[0]?.text)
		.toBe(text);
});

Then(
	'the panel keeps {string}, said by {string}',
	async ({ page, ctx }, text: string, name: string) => {
		const kids = new KidsPanelPage(page);
		await expect(kids.speech.getByLabel(m.kidsSpeechOf({ name }))).toHaveValue(text);
		const comic = await storedComic(page, ctx.comicUrl!);
		const [line] = comic.panels[0]?.dialogue ?? [];
		expect(line?.text).toBe(text);
		expect(comic.characters.find(({ id }) => id === line?.characterId)?.name).toBe(name);
	},
);

Then("only the box of words is left, with focus on the step's heading", async ({ page, ctx }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.speech.getByLabel(m.kidsSpeechOf({ name: 'Cat' }))).toHaveCount(0);
	await expect(kids.speech.getByLabel(m.kidsBoxNumber({ number: 1 }))).toHaveValue(
		'Meanwhile in the park',
	);
	await expect(
		kids.speech.getByRole('heading', { level: 2, name: m.kidsStepSpeech(), exact: true }),
	).toBeFocused();
	const [panel] = (await storedComic(page, ctx.comicUrl!)).panels;
	expect(panel?.dialogue).toEqual([]);
	expect(panel?.captions).toEqual(['Meanwhile in the park']);
});

Then('the panel has no speech and no box of words, also after a reload', async ({ page, ctx }) => {
	const check = async () => {
		const kids = new KidsPanelPage(page);
		await expect(kids.speech.getByLabel(m.kidsBoxNumber({ number: 1 }))).toHaveCount(0);
		await expect(kids.speech.getByLabel(m.kidsSpeechOf({ name: 'Cat' }))).toHaveCount(0);
		const [panel] = (await storedComic(page, ctx.comicUrl!)).panels;
		expect([panel?.dialogue, panel?.captions]).toEqual([[], []]);
	};
	await check();
	await new KidsPanelPage(page).goto(ctx.comicUrl!);
	await check();
});
