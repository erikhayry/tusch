<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import ModelFields from '#lib/components/forms/modelFields/ModelFields.svelte';
	import { enhance } from '$app/forms';

	import {
		CONFIG_ACTION,
		type SaveModelSettingsResult,
	} from '#lib/features/settings/contracts/saveModelSettings.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import { m } from '#lib/paraglide/messages.js';

	import { type ModelsDialogProps } from './modelsDialogTypes';

	let { open = $bindable(false), models, onSaved, onCloseAutoFocus }: ModelsDialogProps = $props();

	// The key was just saved, so the models are offered with a key: the fields are enabled.
	const handleSubmit = enhanceAction<SaveModelSettingsResult>(m.loadingSaveSettings(), async () => {
		await onSaved?.();
		open = false;
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Content {onCloseAutoFocus}>
		<Dialog.Header>
			<Dialog.Title>{m.modelsDialogTitle()}</Dialog.Title>
			<Dialog.Description>{m.modelsDialogText()}</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action={`?/${CONFIG_ACTION}`} use:enhance={handleSubmit}>
			<ModelFields {models} config={{}} hasKey />
			<Dialog.Footer class="mt-4">
				<Dialog.Close class={buttonVariants({ variant: 'outline' })}>{m.later()}</Dialog.Close>
				<Button type="submit">{m.saveConfig()}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
