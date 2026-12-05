<script lang="ts">
	import { enhance } from '$app/forms';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectCommitted } from '#lib/features/comics/client/comic-commands.ts';
	import { insertGeneratedPanel } from '#lib/features/panels/client/workflows/insert-generated-panel.ts';
	import {
		CREATE_PANEL_ACTION,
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
</script>

<form method="POST" action={`?/${CREATE_PANEL_ACTION}`} use:enhance={handleSubmit}>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
	{/each}

	{#if iconOnly}
		<!-- The sign is decoration: the name (and the tooltip) says which insertion point this is. -->
		<button type="submit" class="icon-only" aria-label={label} title={label}>
			<span aria-hidden="true">+</span>
		</button>
	{:else}
		<button type="submit">{label}</button>
	{/if}
</form>

<style>
	form {
		display: flex;
	}

	.icon-only {
		margin: 0;
		inline-size: var(--control-min-size);
		padding: 0;
		font-size: var(--font-size-h2);
		line-height: 1;
	}
</style>
