<script lang="ts">
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { type PanelInsertTriggerProps } from './panelInsertTriggerTypes';

	let { label, iconOnly }: PanelInsertTriggerProps = $props();
</script>

<!-- The button of an add-panel popup. It must sit inside the form's Dialog.Root. -->
{#if iconOnly}
	<!-- The sign is decoration: the name (and the tooltip) says which insertion point this is. -->
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<Dialog.Trigger
					{...props}
					class={buttonVariants({ variant: 'outline', size: 'icon' })}
					aria-label={label}
				>
					<PlusIcon aria-hidden="true" />
				</Dialog.Trigger>
			{/snippet}
		</Tooltip.Trigger>
		<!-- Narrower than a 320 px screen, so a long name wraps, and fixed, so it never widens the page
		     when its button scrolls out of the panel strip (REQ-040). -->
		<Tooltip.Content class="max-w-[calc(100vw-2rem)]" collisionPadding={8} strategy="fixed">
			{label}
		</Tooltip.Content>
	</Tooltip.Root>
{:else}
	<Dialog.Trigger class={buttonVariants({ variant: 'outline' })}>{label}</Dialog.Trigger>
{/if}
