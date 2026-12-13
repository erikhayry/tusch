<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { addCharacter } from '#lib/features/comics/client/add-character.ts';
	import {
		ADD_CHARACTER_ACTION,
		CHARACTER_LOOK_VALUE_KEY,
		CHARACTER_NAME_VALUE_KEY,
		explainAddCharacterErrors,
		getAddCharacterValues,
	} from '#lib/features/comics/contracts/addCharacter.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { type AddCharacterFormProps } from './addCharacterFormTypes';

	let { comicId }: AddCharacterFormProps = $props();
	const uid = $props.id();

	let open = $state(false);
	// The messages of the fields that are empty or too long; each one shows next to its field.
	let fieldErrors = $state<{ name?: string; look?: string }>({});

	// `update()` reloads the page's comic, which the store has just changed (as `AddCaptionForm`).
	const handleCommand = enhanceClientCommand(
		m.loadingAddCharacter(),
		getAddCharacterValues,
		addCharacter,
		({ update }) => update(),
	);

	// The fields are checked here, before the command, so an invalid character leaves the popup open.
	// The popup closes as the command starts: its fields go with it, so the next one opens empty.
	const submit: SubmitFunction = (input) => {
		fieldErrors = explainAddCharacterErrors(input.formData);
		if (fieldErrors.name || fieldErrors.look) {
			input.cancel();
			return;
		}

		open = false;
		return handleCommand(input);
	};
</script>

<!-- Closing by Escape, Cancel or a submit returns focus to the button that opened it. -->
<Dialog.Root bind:open>
	<Dialog.Trigger class={buttonVariants({ variant: 'outline' })}>{m.addCharacter()}</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto"
	>
		<Dialog.Header>
			<Dialog.Title>{m.addCharacter()}</Dialog.Title>
		</Dialog.Header>
		<form
			method="POST"
			action={`?/${ADD_CHARACTER_ACTION}`}
			use:enhance={submit}
			class="grid gap-4"
		>
			<input type="hidden" name="comicId" value={comicId} />
			<Field.Field>
				<Field.Label for="{uid}-name">{m.characterNameLabel()}</Field.Label>
				<Input
					id="{uid}-name"
					name={CHARACTER_NAME_VALUE_KEY}
					required
					oninput={() => (fieldErrors = { ...fieldErrors, name: undefined })}
					aria-invalid={fieldErrors.name ? 'true' : undefined}
					aria-describedby={describedBy([], `${uid}-name-error`, fieldErrors.name)}
				/>
				<Field.Error id="{uid}-name-error" errors={[{ message: fieldErrors.name }]} />
			</Field.Field>
			<Field.Field>
				<Field.Label for="{uid}-look">{m.characterLookLabel()}</Field.Label>
				<Textarea
					id="{uid}-look"
					name={CHARACTER_LOOK_VALUE_KEY}
					rows={4}
					required
					oninput={() => (fieldErrors = { ...fieldErrors, look: undefined })}
					aria-invalid={fieldErrors.look ? 'true' : undefined}
					aria-describedby={describedBy(
						[`${uid}-look-hint`],
						`${uid}-look-error`,
						fieldErrors.look,
					)}
				/>
				<Field.Description id="{uid}-look-hint">{m.characterLookHint()}</Field.Description>
				<Field.Error id="{uid}-look-error" errors={[{ message: fieldErrors.look }]} />
			</Field.Field>
			<Dialog.Footer>
				<Dialog.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Dialog.Close>
				<Button type="submit">{m.addCharacter()}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
