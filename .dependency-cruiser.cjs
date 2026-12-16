// Import rules from docs/rules/architecture.md ("Dependency rules").
// Run: pnpm run lint:deps (also part of CI). A rule change goes in the same PR
// as the architecture.md change it enforces. #623 completes these for v2.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
	forbidden: [
		{
			name: 'server-stays-server',
			comment:
				'Server code (src/lib/server, api/) must not import components or client code (features/*/client, src/lib/client).',
			severity: 'error',
			from: { path: ['^src/lib/server/', '^api/'] },
			to: {
				path: ['^src/lib/components/', '^src/lib/features/[^/]+/client/', '^src/lib/client/'],
			},
		},
		{
			name: 'contracts-are-shared',
			comment:
				'Contracts are imported by both sides, so they must not import server, client or component code.',
			severity: 'error',
			from: { path: '^src/lib/features/[^/]+/contracts/' },
			to: {
				path: [
					'^src/lib/server/',
					'^src/lib/features/[^/]+/client/',
					'^src/lib/client/',
					'^src/lib/components/',
				],
			},
		},
		{
			name: 'openai-only-in-gateway',
			comment: 'Server code reaches the AI provider only through the AiGateway OpenAI Layer.',
			severity: 'error',
			from: { pathNot: ['^src/lib/server/ai/'] },
			to: { path: '(^|/)node_modules/openai/' },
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
		exclude: { path: ['^src/lib/paraglide/', '^repos/'] },
		tsConfig: { fileName: 'tsconfig.json' },
		tsPreCompilationDeps: true,
		enhancedResolveOptions: {
			exportsFields: ['exports'],
			conditionNames: ['import', 'require', 'node', 'default', 'types'],
			extensions: ['.ts', '.js', '.json'],
		},
	},
};
