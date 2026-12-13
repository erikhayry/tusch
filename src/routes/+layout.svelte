<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import Header from '#lib/components/header/Header.svelte';
	import Error from '#lib/components/error/Error.svelte';
	import Loader from '#lib/components/loader/Loader.svelte';
	import { page } from '$app/state';
	import { ModeWatcher, mode } from 'mode-watcher';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';

	let { children } = $props();

	// The browser's bar (theme-color) takes the page's paper or ink navy, so it matches the page
	// in both schemes (REQ-479-4, REQ-479-5). The same values as --background in app.css.
	const THEME_COLORS = { light: '#fefaf0', dark: '#0f182b' };

	// app.html has the one theme-color meta, for the first paint. ModeWatcher's themeColors prop
	// would add a second one, so the layout keeps the existing meta in step with the mode instead.
	$effect(() => {
		const bar = document.querySelector('meta[name="theme-color"]');
		bar?.setAttribute('content', mode.current === 'dark' ? THEME_COLORS.dark : THEME_COLORS.light);
	});

	// The viewer is a dark stage with its own header (REQ-299-1), so the shared one stays off it.
	const onReader = $derived(page.route.id === '/(local)/comic/[id]/view');

	// Signals that the app has mounted (and `use:enhance` is attached), so E2E
	// tests don't interact with server-rendered markup before hydration.
	$effect(() => {
		document.documentElement.dataset.hydrated = 'true';
	});
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

<!-- The Theme menu's choice: sets the library's `dark` class before first paint (REQ-419). -->
<ModeWatcher />

<Tooltip.Provider>
	{#if !onReader}
		<Header />
	{/if}
	<Loader />
	<Error />
	{@render children()}
</Tooltip.Provider>
