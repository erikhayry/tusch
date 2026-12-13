<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import PanelInsertTrigger from '#lib/components/panelInsertTrigger/PanelInsertTrigger.svelte';
	import { addWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
	import {
		getAddWrittenPanelValues,
		WRITTEN_SCENE_VALUE_KEY,
	} from '#lib/features/panels/contracts/addWrittenPanel.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { encodeFormValue } from '#lib/forms/form-data.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { cn } from '#lib/utils.js';
	import { m } from '#lib/paraglide/messages.js';
	import { invalidateAll } from '$app/navigation';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { type AddWrittenPanelFormProps } from './addWrittenPanelFormTypes';

	let {
		comicId,
		index,
		label,
		iconOnly = true,
		class: className,
	}: AddWrittenPanelFormProps = $props();
	const uid = $props.id();

	let open = $state(false);
	// The message of the scene check; it sits next to the field and keeps what was typed.
	let sceneError = $state<string>();

	// The panel is stored in the submit handler (no server round trip). The page reads the store
	// when it loads, so `invalidateAll` shows the new panel.
	const commit = enhanceLocalCommand(getAddWrittenPanelValues, addWrittenPanel, {
		onSuccess: () => void invalidateAll(),
	});

	// The check runs here, before the command, so an empty scene leaves the popup open.
	// The popup closes as the command starts, so its field is empty the next time it opens.
	const submit: SubmitFunction = (input) => {
		const described = getAddWrittenPanelValues(input.formData);
		if (!described.success) {
			sceneError = described.error.issues[0]?.message;
			input.cancel();
			return;
		}

		sceneError = undefined;
		open = false;
		return commit(input);
	};
</script>

<!-- Closing by Escape, Cancel or a submit returns focus to the button that opened it. -->
<Dialog.Root bind:open>
	<div class={cn('mb-4 flex', className)}>
		<PanelInsertTrigger {label} {iconOnly} />
	</div>

	<Dialog.Content
		showCloseButton={false}
		class="max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto"
	>
		<Dialog.Header>
			<Dialog.Title>{label}</Dialog.Title>
		</Dialog.Header>
		<form method="POST" class="grid gap-4" use:enhance={submit}>
			<input type="hidden" name="comicId" value={comicId} />
			<input type="hidden" name="index" value={encodeFormValue(index)} />
			<Field.Field data-invalid={sceneError ? true : undefined}>
				<Field.Label for="{uid}-scene">{m.writtenPanelSceneLabel()}</Field.Label>
				<Textarea
					id="{uid}-scene"
					name={WRITTEN_SCENE_VALUE_KEY}
					rows={4}
					required
					oninput={() => (sceneError = undefined)}
					aria-invalid={sceneError ? 'true' : undefined}
					aria-describedby={describedBy([], `${uid}-scene-error`, sceneError)}
				/>
				<Field.Error id="{uid}-scene-error" errors={[{ message: sceneError }]} />
			</Field.Field>
			<Dialog.Footer>
				<Dialog.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Dialog.Close>
				<Button type="submit">{m.addPanel()}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
