#!/usr/bin/env node
// ci.yml still runs `pnpm exec svelte-kit sync` before its E2E steps, and only a
// human may change ci.yml (#620). v2 has no SvelteKit, so there is nothing to sync.
// Delete this package once #620 drops that call.
console.log('svelte-kit sync: nothing to do in v2 (#620 removes this call)');
