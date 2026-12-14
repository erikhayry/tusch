<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import LibraryBigIcon from '@lucide/svelte/icons/library-big';
	import MenuIcon from '@lucide/svelte/icons/menu';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { currentPath, localizedHref } from './header-navigation';
	import Breadcrumb from '#lib/components/breadcrumb/Breadcrumb.svelte';
	import LanguageMenu from '#lib/components/languageMenu/LanguageMenu.svelte';
	import ThemeMenu from '#lib/components/themeMenu/ThemeMenu.svelte';
	import { breadcrumbProps } from '#lib/components/breadcrumb/breadcrumb-props.ts';

	const path = $derived(currentPath(page.url));
	const onHome = $derived(path === '/');
	const onSettings = $derived(path === '/settings');
	const crumbs = $derived(breadcrumbProps(page.route.id, page.data));

	let menuOpen = $state(false);

	const links = $derived([
		{ href: localizedHref('/'), label: m.comics(), current: onHome, Icon: LibraryBigIcon },
		{
			href: localizedHref('/settings'),
			label: m.settings(),
			current: onSettings,
			Icon: SettingsIcon,
		},
	]);
	// The header is sticky, so the page under it needs its height: the panel bar's `top` and the
	// scroll padding for anchors read --header-height. The height varies (the breadcrumb wraps),
	// so it is measured, and measured again when it changes.
	let header: HTMLElement | undefined = $state();

	$effect(() => {
		const el = header;
		if (!el) {
			return;
		}
		const measure = () => {
			document.documentElement.style.setProperty(
				'--header-height',
				`${el.getBoundingClientRect().height}px`,
			);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => {
			observer.disconnect();
		};
	});
</script>

<!-- The current page is the secondary variant, the others ghost, at every width. -->
{#snippet navLink(link: (typeof links)[number], extraClass = '', onclick?: () => void)}
	<Button
		href={resolve(link.href)}
		variant={link.current ? 'secondary' : 'ghost'}
		aria-current={link.current ? 'page' : undefined}
		class={extraClass}
		{onclick}
	>
		<link.Icon aria-hidden="true" />
		{link.label}
	</Button>
{/snippet}

<!-- Sticky at every width: the bar's colour fills the notch area above it, and its content is padded
     clear of the notch (REQ-479-6). The page scrolls under it, so it stays on top. -->
<header
	bind:this={header}
	class="header sticky top-0 z-20 border-b bg-card pt-[env(safe-area-inset-top)] ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)]"
>
	<div class="mx-auto flex max-w-[118.75rem] flex-wrap items-center gap-2 px-4 py-2 md:px-6">
		<a
			class="me-2 font-heading text-3xl tracking-wide text-foreground no-underline"
			href={resolve(localizedHref('/'))}
		>
			{m.tusch()}
		</a>

		<!-- Wide screens: the links inline. Narrow screens: the same links in a Sheet. -->
		<nav aria-label={m.mainNavigation()} class="hidden items-center gap-1 md:flex">
			{#each links as link (link.href)}
				{@render navLink(link)}
			{/each}
		</nav>

		<div class="ms-auto flex items-center gap-2">
			{#if onHome}
				<Button href={resolve(localizedHref('/comic/create'))} class="hidden md:inline-flex">
					{m.createNewComic()}
				</Button>
			{/if}
			<LanguageMenu />
			<Sheet.Root bind:open={menuOpen}>
				<Sheet.Trigger
					class={buttonVariants({ variant: 'outline', size: 'icon', class: 'md:hidden' })}
				>
					<MenuIcon aria-hidden="true" />
					<span class="sr-only">{m.menu()}</span>
				</Sheet.Trigger>
				<!-- The menu is full height: its content stays clear of the notch and the home bar (REQ-479-8). -->
				<Sheet.Content
					side="right"
					showCloseButton={false}
					class="pt-[env(safe-area-inset-top)] pe-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]"
				>
					<Sheet.Header>
						<Sheet.Title class="font-heading text-2xl tracking-wide">{m.menu()}</Sheet.Title>
					</Sheet.Header>
					<nav aria-label={m.mainNavigation()} class="grid gap-1 px-4">
						{#each links as link (link.href)}
							{@render navLink(link, 'justify-start', () => (menuOpen = false))}
						{/each}
						<Button
							href={resolve(localizedHref('/comic/create'))}
							class="justify-start"
							onclick={() => (menuOpen = false)}
						>
							{m.createNewComic()}
						</Button>
					</nav>
					<Sheet.Footer>
						<Sheet.Close class={buttonVariants({ variant: 'outline' })}>{m.close()}</Sheet.Close>
					</Sheet.Footer>
				</Sheet.Content>
			</Sheet.Root>
			<ThemeMenu />
		</div>

		{#if crumbs}
			<div class="min-w-0 basis-full">
				<Breadcrumb {...crumbs} />
			</div>
		{/if}
	</div>
</header>
