import { assert, describe, it } from '@effect/vitest';
import { usesAi } from './ai-mark';

describe('usesAi (#1027)', () => {
	it('describes the button by "Uses AI", after what else describes it', () => {
		assert.strictEqual(usesAi()['aria-describedby'], 'uses-ai');
		assert.strictEqual(usesAi(null)['aria-describedby'], 'uses-ai');
		assert.strictEqual(usesAi('missing')['aria-describedby'], 'missing uses-ai');
	});
});
