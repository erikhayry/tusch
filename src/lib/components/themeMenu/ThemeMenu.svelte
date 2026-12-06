<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { readStoredTheme, saveTheme } from '#lib/features/theme/client/theme-store.ts';
	import { ThemeSchema, type Theme } from '#lib/types/theme.ts';

	const LABELS: Record<Theme, () => string> = {
		system: () => m.themeSystem(),
		light: () => m.themeLight(),
		dark: () => m.themeDark(),
	};

	let open = $state(false);
	let chosen = $state<Theme>('system');
	let button = $state<HTMLButtonElement>();

	// Read when the menu opens, not at mount: the server doesn't know the stored choice,
	// and the radios only exist once the menu is open.
	function openMenu() {
		chosen = readStoredTheme();
		open = true;
	}

	function toggle() {
		if (open) {
			open = false;
		} else {
			openMenu();
		}
	}

	// Picking a choice or pressing Escape returns focus to the button, so a keyboard user
	// stays where they were. Focus leaving the menu some other way just closes it.
	function close() {
		open = false;
		button?.focus();
	}

	function choose(theme: Theme) {
		saveTheme(theme);
		close();
	}

	function onKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') {
			event.preventDefault();
			close();
		}
	}

	function onFocusOut(event: FocusEvent) {
		const wrapper = event.currentTarget;
		const next = event.relatedTarget;
		if (open && wrapper instanceof Node && !(next instanceof Node && wrapper.contains(next))) {
			open = false;
		}
	}
</script>

<div class="theme-menu" onfocusout={onFocusOut}>
	<button
		bind:this={button}
		type="button"
		class="icon-button"
		aria-label={m.theme()}
		aria-expanded={open}
		onclick={toggle}
		onkeydown={onKeydown}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
			<circle cx="12" cy="12" r="8" />
			<path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none" />
		</svg>
	</button>
	{#if open}
		<fieldset class="menu">
			<legend class="visually-hidden">{m.theme()}</legend>
			{#each ThemeSchema.options as theme (theme)}
				<label class="choice">
					<input
						type="radio"
						name="theme"
						value={theme}
						checked={chosen === theme}
						onchange={() => choose(theme)}
						onkeydown={onKeydown}
					/>
					{LABELS[theme]()}
				</label>
			{/each}
		</fieldset>
	{/if}
</div>

<style>
	.theme-menu {
		position: relative;
	}

	.icon-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-inline-size: var(--control-min-size);
		min-block-size: var(--control-min-size);
		padding: 0;
		/* The global button is filled with the text colour; that hides the icon's stroke (same colour). */
		background: var(--color-background);
		color: var(--color-text);
	}

	.icon-button svg {
		inline-size: var(--icon-size);
		block-size: var(--icon-size);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}

	/* Opens under the button, on top of the page below the header. */
	/* A fieldset's own border and padding are reset: the menu draws its own box. */
	.menu {
		min-inline-size: 0;
		margin: 0;
		position: absolute;
		z-index: 2;
		inset-block-start: calc(100% + var(--space-2));
		inset-inline-end: 0;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		background: var(--color-background);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-dialog);
	}

	.choice {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-weight: normal;
		white-space: nowrap;
	}
</style>
