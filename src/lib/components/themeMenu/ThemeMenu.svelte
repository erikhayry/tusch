<script lang="ts">
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { ThemeSchema, type Theme } from '#lib/types/theme.ts';
	import SunMoonIcon from '@lucide/svelte/icons/sun-moon';
	import { setMode, userPrefersMode } from 'mode-watcher';

	const LABELS: Record<Theme, () => string> = {
		system: () => m.themeSystem(),
		light: () => m.themeLight(),
		dark: () => m.themeDark(),
	};

	// mode-watcher stores the choice and sets the `dark` class before first paint (REQ-419-3).
	function choose(value: string) {
		const theme = ThemeSchema.safeParse(value);
		if (theme.success) {
			setMode(theme.data);
		}
	}
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		class={buttonVariants({ variant: 'outline', size: 'icon' })}
		aria-label={m.theme()}
	>
		<SunMoonIcon aria-hidden="true" />
	</DropdownMenu.Trigger>
	<!-- Not portalled: inside the header, the open menu stays in the banner landmark (axe `region`). -->
	<DropdownMenu.Content align="end" portalProps={{ disabled: true }} strategy="fixed">
		<DropdownMenu.RadioGroup
			aria-label={m.theme()}
			value={userPrefersMode.current}
			onValueChange={choose}
		>
			{#each ThemeSchema.options as theme (theme)}
				<DropdownMenu.RadioItem value={theme} closeOnSelect>
					{LABELS[theme]()}
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
