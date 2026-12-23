import { assert, describe, it } from '@effect/vitest';
import { buildCoverImageMessages, buildPanelImageMessages } from './image-messages';
import { KIDS_SAFE_RULE, LOOK_UPDATE_RULE } from './message-rules';

const panel = { visualDescription: 'The cat climbs the tall tree', dialogue: [], captions: [] };
const panelMessages = (kids?: boolean) =>
	buildPanelImageMessages({ panel, instructions: '', characters: [], style: 'watercolour', kids });
const cover = { id: 'c1', style: 'watercolour', characters: [], panels: [] } as const;

describe('kid-safe image prompts (#756)', () => {
	it('a kids panel gets the kid-safe rule, and never the rule that rewrites looks', () => {
		const messages = panelMessages(true);
		assert.include(messages, KIDS_SAFE_RULE);
		assert.notInclude(messages, LOOK_UPDATE_RULE);
	});

	it('any other panel keeps the look rule and has no kid-safe rule', () => {
		const messages = panelMessages();
		assert.include(messages, LOOK_UPDATE_RULE);
		assert.notInclude(messages, KIDS_SAFE_RULE);
	});

	it('a kids cover gets the kid-safe rule; another cover does not', () => {
		assert.include(buildCoverImageMessages({ comic: cover, kids: true }), KIDS_SAFE_RULE);
		assert.notInclude(buildCoverImageMessages({ comic: cover }), KIDS_SAFE_RULE);
	});
});
