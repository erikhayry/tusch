import { assert, describe, it } from '@effect/vitest';
import {
	NO_ERRORS,
	missingOf,
	splitSource,
	storyCountShown,
	toRequest,
	type ComposerFields,
} from './composer-input';

const STORY = 'A small fox finds a lantern in the woods and lights the way home.';
const fields = (changes: Partial<ComposerFields> = {}): ComposerFields => ({
	mode: 'full',
	source: STORY,
	style: 'anime',
	customStyle: '',
	stripStyle: 'newspaper-strip',
	panelCount: null,
	imageFormat: 'portrait',
	instructions: '',
	storyKind: 'continue',
	...changes,
});

describe('missingOf (#789, #790)', () => {
	const missing = (changes: Partial<ComposerFields> & { title?: string } = {}) =>
		missingOf({ ...fields(changes), title: changes.title ?? '' });

	it('asks for a link or a story of 20 characters', () => {
		assert.strictEqual(missing({ source: '' }), 'source');
		assert.strictEqual(missing({ source: 'x'.repeat(19) }), 'source');
		assert.isNull(missing({ source: 'x'.repeat(20) }));
		assert.isNull(missing({ source: 'https://example.com/a' }));
		assert.strictEqual(missing({ mode: 'strip', source: '' }), 'source');
		assert.strictEqual(missing({ mode: 'episode', storyKind: 'new', source: '' }), 'source');
	});

	it('asks a written comic for its title, and a continued episode for nothing', () => {
		assert.strictEqual(missing({ mode: 'written', source: '', title: '  ' }), 'title');
		assert.isNull(missing({ mode: 'written', source: '', title: 'The Lost Map' }));
		assert.isNull(missing({ mode: 'episode', storyKind: 'continue', source: '' }));
	});
});

describe('splitSource', () => {
	it('reads a link, a story, or both from one field', () => {
		assert.deepStrictEqual(splitSource('https://example.com/article'), {
			url: 'https://example.com/article',
		});
		assert.deepStrictEqual(splitSource(`  ${STORY}  `), { story: STORY });
		assert.deepStrictEqual(splitSource(`https://example.com/a\n\n${STORY}`), {
			url: 'https://example.com/a',
			story: STORY,
		});
		assert.deepStrictEqual(splitSource('   '), {});
	});

	it('takes text that only looks like a link as the story', () => {
		assert.deepStrictEqual(splitSource('INVALID_URL'), { story: 'INVALID_URL' });
	});
});

describe('toRequest (REQ-007, REQ-201-1)', () => {
	it('makes a request with only what the user set', () => {
		const request = toRequest(fields({ source: 'https://example.com/article' }));
		assert.deepStrictEqual(request, {
			_tag: 'Valid',
			input: { url: 'https://example.com/article', style: 'anime', imageFormat: 'portrait' },
		});
	});

	it.each<[string, Partial<ComposerFields>, Partial<typeof NO_ERRORS>]>([
		['no source', { source: '' }, { source: 'missing' }],
		['a short story', { source: 'Too short' }, { source: 'tooShort' }],
		['a long story', { source: 'x'.repeat(10_001) }, { source: 'tooLong' }],
		['0 panels', { panelCount: 0 }, { panelCount: true }],
		['101 panels', { panelCount: 101 }, { panelCount: true }],
		['2.5 panels', { panelCount: 2.5 }, { panelCount: true }],
		['501 characters of instructions', { instructions: 'x'.repeat(501) }, { instructions: true }],
	])('marks the field for %s', (_, changes, errors) => {
		assert.deepStrictEqual(toRequest(fields(changes)), {
			_tag: 'Invalid',
			errors: { ...NO_ERRORS, ...errors },
		});
	});

	it('sends no instructions that are only spaces (REQ-372-2)', () => {
		const request = toRequest(fields({ instructions: '   ' }));
		assert.strictEqual(request._tag, 'Valid');
		assert.isFalse(request._tag === 'Valid' && 'comicInstructions' in request.input);
	});
});

describe('storyCountShown (REQ-307-1)', () => {
	it('shows the count only near the limit', () => {
		assert.isFalse(storyCountShown(STORY, 10_000));
		assert.isTrue(storyCountShown('x'.repeat(9_990), 10_000));
	});
});

describe('toRequest for a quick strip (REQ-583-1, REQ-583-3)', () => {
	it('sends the source and the strip style, with portrait images and the strip layout', () => {
		const request = toRequest(
			fields({
				mode: 'strip',
				stripStyle: 'noir',
				panelCount: 12,
				imageFormat: 'both',
				instructions: 'Keep it quiet.',
			}),
		);
		assert.deepStrictEqual(request, {
			_tag: 'Valid',
			input: { story: STORY, style: 'noir', imageFormat: 'portrait', layout: 'strip' },
		});
	});

	it('marks only the source, since a strip has no other field', () => {
		const request = toRequest(fields({ mode: 'strip', source: '', panelCount: 0 }));
		assert.deepStrictEqual(request, {
			_tag: 'Invalid',
			errors: { ...NO_ERRORS, source: 'missing' },
		});
	});

	it('REQ-499-4: a continued episode sends no source and needs none', () => {
		const request = toRequest(fields({ mode: 'episode', source: '' }));
		assert.strictEqual(request._tag, 'Valid');
		if (request._tag === 'Valid') {
			assert.strictEqual(request.input.storyKind, 'continue');
			assert.isUndefined(request.input.story);
			assert.isUndefined(request.input.url);
		}
	});

	it('REQ-499-5: a new story needs a URL or a story', () => {
		const empty = toRequest(fields({ mode: 'episode', storyKind: 'new', source: '' }));
		assert.deepStrictEqual(empty, { _tag: 'Invalid', errors: { ...NO_ERRORS, source: 'missing' } });
		const told = toRequest(fields({ mode: 'episode', storyKind: 'new' }));
		assert.strictEqual(told._tag === 'Valid' && told.input.story, STORY);
	});
});
