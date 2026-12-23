// Sentry's settings for the browser and the Vercel Function alike (docs/rules/workflow.md,
// "Error monitoring (Sentry)"). It imports neither SDK, so both sides can share it.

/** The one variable that turns Sentry on: set only in Vercel production. */
export const SENTRY_DSN_VARIABLE = 'PUBLIC_SENTRY_DSN';

/**
 * Nothing that could carry the key or a prompt is collected (REQ-029): no cookies, headers,
 * bodies, query params, local variables, user info, or AI input or output.
 */
export const SENTRY_DATA_COLLECTION = {
	userInfo: false,
	cookies: false,
	httpHeaders: false,
	httpBodies: [],
	urlQueryParams: false,
	stackFrameVariables: false,
	frameContextLines: 0,
	genAI: { inputs: false, outputs: false },
	mcp: { inputs: false, outputs: false },
	databaseQueryData: false,
	queues: false,
	graphQL: { document: false, variables: false },
};

// OpenAI keys (`sk-…`, `sk-proj-…`) and Google's (`AIza…`, `AQ.…`). Defence in depth: should anything still carry one,
// such as an error message, it is masked before the event leaves.
const API_KEY = /(?:sk-|AIza|AQ\.)[A-Za-z0-9_-]{8,}/g;

/** The event with every key-like string masked; Sentry's `beforeSend`. */
export const scrubEvent = <E>(event: E): E =>
	JSON.parse(JSON.stringify(event).replace(API_KEY, '[Filtered]')) as E;
