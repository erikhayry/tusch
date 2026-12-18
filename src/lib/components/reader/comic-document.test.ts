import { assert, describe, it } from '@effect/vitest';
import { fileNameOf } from '#lib/features/comics/client/file-name.ts';
import { comicDocument } from './comic-document';

describe('the downloaded file', () => {
	it('REQ-88-1: is named after the comic, with what file systems refuse made "-"', () => {
		assert.strictEqual(fileNameOf('My comic', 'html'), 'My comic.html');
		assert.strictEqual(fileNameOf('Untitled comic', 'json'), 'Untitled comic.json');
		assert.strictEqual(fileNameOf('Who? A/B: "x" <y> |z|', 'html'), 'Who- A-B- -x- -y- -z-.html');
	});

	it('REQ-88-2: has no script, loads nothing from elsewhere and follows the colour scheme', () => {
		const document = comicDocument({ lang: 'sv-se', title: 'A <b> & "c"', body: '<main></main>' });
		assert.notMatch(document, /<script\b/i);
		assert.notMatch(document, /<link\b/i);
		assert.include(document, '<html lang="sv-se">');
		assert.include(document, '<title>A &#60;b&#62; &#38; &#34;c&#34;</title>');
		assert.include(document, "default-src 'none'");
		assert.include(document, '<meta name="color-scheme" content="light dark">');
		assert.include(document, '<body><main></main></body>');
	});
});
