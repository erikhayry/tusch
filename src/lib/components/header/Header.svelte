<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import MenuIcon from '@lucide/svelte/icons/menu';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as NavigationMenu from '#lib/components/ui/navigation-menu/index.js';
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
		{ href: localizedHref('/'), label: m.comics(), current: onHome },
		{ href: localizedHref('/settings'), label: m.settings(), current: onSettings },
	]);
</script>

<header class="header border-b bg-card">
	<div class="mx-auto flex max-w-[118.75rem] flex-wrap items-center gap-2 px-4 py-2 md:px-6">
		<a
			class="me-2 font-heading text-3xl tracking-wide text-foreground no-underline"
			href={resolve(localizedHref('/'))}
		>
			{m.tusch()}
		</a>

		<!-- Wide screens: the links inline. Narrow screens: the same links in a Sheet. -->
		<NavigationMenu.Root viewport={false} aria-label={m.mainNavigation()} class="hidden md:flex">
			<NavigationMenu.List>
				{#each links as link (link.href)}
					<NavigationMenu.Item>
						<NavigationMenu.Link href={resolve(link.href)} active={link.current}>
							{link.label}
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				{/each}
			</NavigationMenu.List>
		</NavigationMenu.Root>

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
				<Sheet.Content side="right" showCloseButton={false}>
					<Sheet.Header>
						<Sheet.Title class="font-heading text-2xl tracking-wide">{m.menu()}</Sheet.Title>
					</Sheet.Header>
					<nav aria-label={m.mainNavigation()} class="grid gap-1 px-4">
						{#each links as link (link.href)}
							<Button
								href={resolve(link.href)}
								variant={link.current ? 'secondary' : 'ghost'}
								aria-current={link.current ? 'page' : undefined}
								class="justify-start"
								onclick={() => (menuOpen = false)}
							>
								{link.label}
							</Button>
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
