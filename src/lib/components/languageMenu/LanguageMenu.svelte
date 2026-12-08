<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { languageLinks } from '#lib/components/header/header-navigation.ts';
	import { m } from '#lib/paraglide/messages.js';

	const languages = $derived(languageLinks(page.url));
	const current = $derived(languages.find((language) => language.current));

	/**
	 * A full load, not a client navigation: the messages read the locale from the URL once per
	 * document, so client navigation would keep the old language.
	 */
	function choose(locale: string) {
		const language = languages.find((candidate) => candidate.locale === locale);
		if (language && !language.current) {
			window.location.assign(resolve(language.href));
		}
	}
</script>

<!-- At every width (#444). The visible abbreviation is part of the name (WCAG 2.5.3): "EN Language". -->
<DropdownMenu.Root>
	<DropdownMenu.Trigger class={buttonVariants({ variant: 'outline' })}>
		{#if current}
			<abbr lang={current.lang} class="no-underline">{current.abbreviation}</abbr>
		{/if}
		<span class="sr-only">{m.languageNavigation()}</span>
		<ChevronDownIcon aria-hidden="true" />
	</DropdownMenu.Trigger>
	<!-- Not portalled: the open menu stays in the banner landmark (axe `region`). -->
	<DropdownMenu.Content
		align="end"
		portalProps={{ disabled: true }}
		class="w-auto"
		strategy="fixed"
	>
		<DropdownMenu.RadioGroup
			aria-label={m.languageNavigation()}
			value={current?.locale}
			onValueChange={choose}
		>
			{#each languages as language (language.locale)}
				<DropdownMenu.RadioItem value={language.locale}>
					<abbr lang={language.lang} class="no-underline">{language.abbreviation}</abbr>
					<span>{language.name()}</span>
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
