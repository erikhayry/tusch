<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import PanelInsertTrigger from '#lib/components/panelInsertTrigger/PanelInsertTrigger.svelte';
	import { enhance } from '$app/forms';
	import ProgressDialog from '#lib/components/progressDialog/ProgressDialog.svelte';
	import { createProgressDialog } from '#lib/components/progressDialog/progress-dialog.svelte.ts';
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

	let { label, values, iconOnly = true, class: className }: CreatePanelFormProps = $props();
	const uid = $props.id();

	let open = $state(false);
	let instructionField = $state<HTMLTextAreaElement | null>(null);
	let triggerArea = $state<HTMLDivElement>();

	// The popup stays open under the progress dialog, so its form is still there for Try again and
	// Close returns to the instruction the user typed (REQ-449-3). Its fallback is the button that
	// opened it, for when the field is gone after the panel is in.
	const dialog = createProgressDialog({
		starter: () => instructionField ?? undefined,
		fallback: () => triggerArea?.querySelector('button') ?? undefined,
		failureTitle: () => m.generationFailedPanelTitle(),
	});

	const handleSubmit = withGlobalInstructions(
		enhanceAction<CreatePanelResult>(
			m.addingPanelTitle(),
			async ({ data, update }) => {
				expectCommitted(insertGeneratedPanel(workflowDeps.commands, data));
				// The panel is in: the popup closes and `update()` empties its field for the next one.
				open = false;
				await update();
			},
			// The index is the number of the panel the new one goes after (REQ-92-2 names that panel).
			// Index 0 goes before panel 1, so it names panel 1: a comic with no panels has no panel 0.
			{
				progress: dialog.progress,
				notify: {
					kind: AiNotificationKindEnum.enum.panel,
					target: () => ({ comicId: values.comicId, panelNumber: Math.max(values.index, 1) }),
				},
			},
		),
	);
</script>

<!-- Closing by Escape or Cancel returns focus to the button that opened it. -->
<Dialog.Root bind:open>
	<div class={cn('mb-4 flex', className)} bind:this={triggerArea}>
		<PanelInsertTrigger {label} {iconOnly} />
	</div>

	<Dialog.Content
		showCloseButton={false}
		class="max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto"
	>
		<Dialog.Header>
			<Dialog.Title>{label}</Dialog.Title>
		</Dialog.Header>
		<form
			method="POST"
			action={`?/${CREATE_PANEL_ACTION}`}
			use:enhance={handleSubmit}
			class="grid gap-4"
		>
			{#each Object.entries(values) as entry (entry[0])}
				<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
			{/each}

			<Field.Field>
				<Field.Label for="{uid}-instruction">{m.addPanelInstruction()}</Field.Label>
				<Textarea
					id="{uid}-instruction"
					name={INSTRUCTION_VALUE_KEY}
					rows={3}
					bind:ref={instructionField}
				/>
			</Field.Field>

			<Dialog.Footer>
				<Dialog.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Dialog.Close>
				<Button type="submit">{m.addPanel()}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<!-- Outside the popup's form: the dialog's buttons must not submit it. -->
<ProgressDialog
	open={dialog.open}
	startedAt={dialog.generation?.startedAt ?? 0}
	title={m.addingPanelTitle()}
	progressLabel={m.addingPanelProgress()}
	note={m.quickGenerationNote()}
	announcement={m.addingPanelAnnouncement()}
	onCancel={() => dialog.cancel()}
	failure={dialog.failure}
	onRetry={() => dialog.retry()}
	onDismiss={() => dialog.dismiss()}
/>
