<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import { invalidateAll } from '$app/navigation';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { editScene } from '#lib/features/panels/client/edit-scene.ts';
	import { getEditSceneValues, SCENE_VALUE_KEY } from '#lib/features/panels/contracts/editScene.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { type EditSceneFormProps } from './editSceneFormTypes';

	let { comicId, panelId, scene }: EditSceneFormProps = $props();
	const uid = $props.id();

	const ERROR_ID = 'edit-scene-error';

	// The Popover moves focus into the form when it opens and back to its trigger when it closes.
	let open = $state(false);
	let refused = $state(false);
	const error = $derived(refused ? m.writtenPanelSceneRequired() : undefined);

	// The page's load reads the store, so it has to run again to show the saved scene.
	async function saved() {
		await invalidateAll();
		open = false;
	}

	// Stored in the submit handler itself (no server round trip). The one check that can refuse
	// is done here, so the message sits beside the field and the typed text stays.
	const commit = enhanceLocalCommand(getEditSceneValues, editScene, {
		onSuccess: () => void saved(),
	});

	const handleSubmit: SubmitFunction = (input) => {
		if (!getEditSceneValues(input.formData).success) {
			refused = true;
			input.cancel();
			return;
		}

		refused = false;
		return commit(input);
	};
</script>

<!-- A new opening starts without the last refusal. -->
<Popover.Root
	bind:open
	onOpenChange={(next) => {
		if (!next) {
			refused = false;
		}
	}}
>
	<Popover.Trigger class={buttonVariants({ variant: 'outline' })}>{m.editScene()}</Popover.Trigger>
	<!-- Fixed: a floating layer never widens the page at 320 px (REQ-040). -->
	<Popover.Content class="w-80 max-w-[calc(100vw-2rem)]" strategy="fixed" collisionPadding={8}>
		<form method="POST" class="grid gap-4" use:enhance={handleSubmit}>
			<input type="hidden" name="comicId" value={comicId} />
			<input type="hidden" name="panelId" value={panelId} />
			<Field.Field data-invalid={error ? true : undefined}>
				<Field.Label for="{uid}-scene">{m.editScene()}</Field.Label>
				<!-- One line: Enter submits the form, as it does for the title. -->
				<Input
					id="{uid}-scene"
					name={SCENE_VALUE_KEY}
					required
					value={scene}
					aria-invalid={error ? true : undefined}
					aria-describedby={describedBy([], ERROR_ID, error) || undefined}
				/>
				<Field.Error id={ERROR_ID} errors={[{ message: error }]} />
			</Field.Field>
			<div class="flex flex-wrap gap-2">
				<Button type="submit">{m.saveScene()}</Button>
			</div>
		</form>
	</Popover.Content>
</Popover.Root>
