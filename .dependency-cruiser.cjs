// Import rules from docs/rules/architecture.md ("Dependency rules").
// Run: pnpm run lint:deps (also part of CI). A rule change goes in the same PR
// as the architecture.md change it enforces.

/** Code that runs in the browser: components, client code and client state. */
const CLIENT = ['^src/lib/components/', '^src/lib/client/', '^src/lib/features/[^/]+/client/'];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
	forbidden: [
		{
			name: 'server-stays-server',
			comment: 'Server code (src/lib/server) never imports components or client code.',
			severity: 'error',
			from: { path: ['^src/lib/server/'] },
			to: { path: CLIENT },
		},
		{
			name: 'client-stays-client',
			comment:
				'The client reaches the server only through the client derived from the shared API definition (src/lib/api), never by importing server code.',
			severity: 'error',
			from: { path: [...CLIENT, '^src/main\\.ts$'] },
			to: { path: ['^src/lib/server/'] },
		},
		{
			name: 'contracts-are-shared',
			comment:
				'Contracts and the API definition are imported by both sides, so they import neither side.',
			severity: 'error',
			from: { path: ['^src/lib/features/[^/]+/contracts/', '^src/lib/api/'] },
			to: { path: [...CLIENT, '^src/lib/server/'] },
		},
		{
			name: 'components-use-commands',
			comment:
				'Components run client commands and workflows through Commands. They never import asset storage, persistence, crop or ID generation.',
			severity: 'error',
			from: { path: '^src/lib/components/' },
			to: {
				path: [
					'^src/lib/client/assets/',
					'^src/lib/features/[^/]+/client/persistence',
					'^src/lib/(client|features/[^/]+/client)/(crop|ids)(/|\\.ts$)',
				],
			},
		},
		{
			name: 'use-cases-skip-the-api',
			comment: 'Server use cases call the generation service directly, never their own API.',
			severity: 'error',
			from: { path: '^src/lib/server/generation/' },
			to: { path: ['^src/lib/server/api/'] },
		},
		{
			name: 'openai-only-in-gateway',
			comment: "Only the AI gateway's OpenAI Layer (src/lib/server/ai/openai-*) imports the SDK.",
			severity: 'error',
			from: { pathNot: '^src/lib/server/ai/openai-' },
			to: { path: '(^|/)node_modules/openai/' },
		},
		{
			name: 'gemini-only-in-gateway',
			comment:
				"Only the AI gateway talks to Gemini: its Gemini modules (src/lib/server/ai/gemini-*) are imported from inside src/lib/server/ai/ alone. Code that doesn't know the provider reaches it through AiGateway.",
			severity: 'error',
			from: { pathNot: '^src/lib/server/ai/' },
			to: { path: '^src/lib/server/ai/gemini-' },
		},
		{
			name: 'no-repos',
			comment: "repos/ holds Effect's source for reading only; import from effect.",
			severity: 'error',
			from: {},
			to: { path: '^repos/' },
		},
		{
			name: 'no-circular',
			severity: 'error',
			from: {},
			to: { circular: true },
		},
		{
			name: 'not-to-unresolvable',
			severity: 'error',
			from: {},
			to: { couldNotResolve: true },
		},
	],
	options: {
		doNotFollow: { path: 'node_modules' },
		exclude: { path: ['^src/lib/paraglide/'] },
		tsConfig: { fileName: 'tsconfig.json' },
		tsPreCompilationDeps: true,
		enhancedResolveOptions: {
			exportsFields: ['exports'],
			conditionNames: ['import', 'require', 'node', 'default', 'types'],
			extensions: ['.ts', '.js', '.json'],
		},
	},
};
