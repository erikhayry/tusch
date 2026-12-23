import { assert, describe, it } from '@effect/vitest';
import { scrubEvent } from './sentry-options';

describe('scrubEvent (REQ-029)', () => {
	it('masks anything that looks like an OpenAI key, wherever it is', () => {
		const event = {
			message: 'failed with sk-proj-abcDEF123_456-xyz',
			exception: { values: [{ value: 'key sk-0123456789abcdef was rejected' }] },
			extra: { nested: ['sk-ABCDEFGHIJKLMNOP'] },
		};
		const text = JSON.stringify(scrubEvent(event));
		assert.notMatch(text, /sk-[A-Za-z0-9]/);
		assert.include(text, '[Filtered]');
	});

	it("masks Google's keys too (#60)", () => {
		const event = {
			message: `failed with AIza${'aB3_-'.repeat(7)}`,
			extra: { nested: [`AQ.${'aB3_-'.repeat(9)}`] },
		};
		assert.deepStrictEqual(scrubEvent(event), {
			message: 'failed with [Filtered]',
			extra: { nested: ['[Filtered]'] },
		});
	});

	it('leaves an event without a key as it was', () => {
		const event = { message: 'AI provider request failed (HTTP 500)', level: 'error' };
		assert.deepStrictEqual(scrubEvent(event), event);
	});
});
