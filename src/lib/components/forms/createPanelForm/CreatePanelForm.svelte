<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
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

	let { label, values, iconOnly = true }: CreatePanelFormProps = $props();
	const uid = $props.id();

	let opener: HTMLElement | null = $state(null);
	let dialog: HTMLDialogElement | undefined = $state();

	// The popup closes as the request starts, so the loader takes over; the form is reset by
	// `update()` once the panel is in, so the next popup opens empty.
	const submit: SubmitFunction<CreatePanelResult> = (input) => {
		dialog?.close();
		return handleSubmit(input);
	};
</script>

<div class="add-panel">
	<Button
		type="button"
		variant="outline"
		size={iconOnly ? 'icon' : 'default'}
		aria-haspopup="dialog"
		aria-label={iconOnly ? label : undefined}
		title={iconOnly ? label : undefined}
		bind:ref={opener}
		onclick={() => dialog?.showModal()}
	>
		{#if iconOnly}
			<!-- The sign is decoration: the name (and the tooltip) says which insertion point this is. -->
			<PlusIcon aria-hidden="true" />
		{:else}
			{label}
		{/if}
	</Button>

	<!-- Closing by Escape, Cancel or a submit all return focus to the button that opened it. -->
	<dialog bind:this={dialog} aria-label={label} onclose={() => opener?.focus()}>
		<form method="POST" action={`?/${CREATE_PANEL_ACTION}`} use:enhance={submit}>
			{#each Object.entries(values) as entry (entry[0])}
				<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
			{/each}

			<Field.Field>
				<Field.Label for="{uid}-instruction">{m.addPanelInstruction()}</Field.Label>
				<Textarea id="{uid}-instruction" name={INSTRUCTION_VALUE_KEY} rows={3} />
			</Field.Field>

			<div class="actions">
				<Button type="button" variant="ghost" onclick={() => dialog?.close()}>{m.cancel()}</Button>
				<Button type="submit">{m.addPanel()}</Button>
			</div>
		</form>
	</dialog>
</div>

<style>
	/* The same bottom margin the global `form` rule gave this wrapper when it was the form,
	   so the "+" strips keep their height in the panel list. */
	.add-panel {
		display: flex;
		margin-block: 0 var(--space-4);
	}

	dialog {
		inline-size: min(calc(100% - var(--space-3) * 2), var(--width-dialog));
		max-inline-size: none;
		margin: auto;
		padding: var(--space-4);
		border: none;
		border-radius: var(--radius-dialog);
		background: var(--color-surface);
		color: var(--color-text);
		box-shadow: var(--shadow-dialog);
	}

	dialog::backdrop {
		background: var(--color-scrim);
		backdrop-filter: blur(var(--blur-scrim));
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin: 0;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
