// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** Set when a quick strip (REQ-583) was saved with some panel images missing. */
			quickStripImagesFailed?: boolean;
		}
		// interface Platform {}
	}
}

export {};
