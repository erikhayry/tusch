<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectCommitted } from '#lib/features/comics/client/comic-commands.ts';
	import { insertGeneratedPanel } from '#lib/features/panels/client/workflows/insert-generated-panel.ts';
	import {
		CREATE_PANEL_ACTION,
		INSTRUCTION_VALUE_KEY,
		type CreatePanelResult,
	} from '#lib/features/panels/contracts/createPanel.ts';
	import { withGlobalInstructions } from '#lib/features/settings/client/global-instructions.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';
	import { encodeFormValue } from '#lib/forms/form-data.ts';
	import { type CreatePanelFormProps } from './createPanelFormTypes';

	const handleSubmit = withGlobalInstructions(
		enhanceAction<CreatePanelResult>(
			m.loadingCreatePanel(),
			async ({ data, update }) => {
				expectCommitted(insertGeneratedPanel(workflowDeps.commands, data));
				await update();
			},
			// The index is the number of the panel the new one goes after (REQ-92-2 names that panel).
			// Index 0 goes before panel 1, so it names panel 1: a comic with no panels has no panel 0.
			{
				notify: {
					kind: AiNotificationKindEnum.enum.panel,
					target: () => ({ comicId: values.comicId, panelNumber: Math.max(values.index, 1) }),
				},
			},
		),
	);

	let { label, values, iconOnly = true, class: className }: CreatePanelFormProps = $props();
	const uid = $props.id();

	let open = $state(false);

	// The popup closes as the request starts, so the loader takes over; the form is reset by
	// `update()` once the panel is in, so the next popup opens empty.
	const submit: SubmitFunction<CreatePanelResult> = (input) => {
		open = false;
		return handleSubmit(input);
	};
</script>

<!-- Closing by Escape, Cancel or a submit returns focus to the button that opened it. -->
<Dialog.Root bind:open>
	<div class={cn('mb-4 flex', className)}>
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
	</div>

	<Dialog.Content
		showCloseButton={false}
		class="max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto"
	>
		<Dialog.Header>
			<Dialog.Title>{label}</Dialog.Title>
		</Dialog.Header>
		<form method="POST" action={`?/${CREATE_PANEL_ACTION}`} use:enhance={submit} class="grid gap-4">
			{#each Object.entries(values) as entry (entry[0])}
				<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
			{/each}

			<Field.Field>
				<Field.Label for="{uid}-instruction">{m.addPanelInstruction()}</Field.Label>
				<Textarea id="{uid}-instruction" name={INSTRUCTION_VALUE_KEY} rows={3} />
			</Field.Field>

			<Dialog.Footer>
				<Dialog.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Dialog.Close>
				<Button type="submit">{m.addPanel()}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
