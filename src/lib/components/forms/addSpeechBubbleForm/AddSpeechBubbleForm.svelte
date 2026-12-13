<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { invalidateAll } from '$app/navigation';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { addSpeechBubble } from '#lib/features/panels/client/add-speech-bubble.ts';
	import {
		getAddSpeechBubbleValues,
		SPEECH_CHARACTER_VALUE_KEY,
		SPEECH_TEXT_VALUE_KEY,
	} from '#lib/features/panels/contracts/addSpeechBubble.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { type AddSpeechBubbleFormProps } from './addSpeechBubbleFormTypes';

	let { comicId, panelId, characters }: AddSpeechBubbleFormProps = $props();
	const uid = $props.id();

	let open = $state(false);
	// The message of the text check; it sits next to the field and keeps what was typed.
	let textError = $state<string>();

	// Stored in the submit handler (no server round trip). The page reads the store when it
	// loads, so `invalidateAll` shows the new line.
	const commit = enhanceLocalCommand(getAddSpeechBubbleValues, addSpeechBubble, {
		onSuccess: () => void invalidateAll(),
	});

	// The check runs here, before the command, so an empty line leaves the popup open. The
	// popup closes as the command starts, so its fields are empty the next time it opens.
	const submit: SubmitFunction = (input) => {
		const described = getAddSpeechBubbleValues(input.formData);
		if (!described.success) {
			textError = described.error.issues[0]?.message;
			input.cancel();
			return;
		}

		textError = undefined;
		open = false;
		return commit(input);
	};
</script>

<!-- Closing by Escape, Cancel or a submit returns focus to the button that opened it. -->
<Dialog.Root bind:open>
	<Dialog.Trigger class={buttonVariants({ variant: 'outline' })}>
		{m.addSpeechBubble()}
	</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto"
	>
		<Dialog.Header>
			<Dialog.Title>{m.addSpeechBubble()}</Dialog.Title>
		</Dialog.Header>
		<form method="POST" class="grid gap-4" use:enhance={submit}>
			<input type="hidden" name="comicId" value={comicId} />
			<input type="hidden" name="panelId" value={panelId} />
			<Field.Field>
				<Field.Label for="{uid}-character">{m.speechBubbleCharacter()}</Field.Label>
				<NativeSelect.Root id="{uid}-character" class="w-full" name={SPEECH_CHARACTER_VALUE_KEY}>
					{#each characters as character (character.id)}
						<NativeSelect.Option value={character.id}>{character.name}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
			</Field.Field>
			<Field.Field data-invalid={textError ? true : undefined}>
				<Field.Label for="{uid}-text">{m.speechBubbleText()}</Field.Label>
				<Textarea
					id="{uid}-text"
					name={SPEECH_TEXT_VALUE_KEY}
					rows={3}
					required
					oninput={() => (textError = undefined)}
					aria-invalid={textError ? 'true' : undefined}
					aria-describedby={describedBy([], `${uid}-text-error`, textError)}
				/>
				<Field.Error id="{uid}-text-error" errors={[{ message: textError }]} />
			</Field.Field>
			<Dialog.Footer>
				<Dialog.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Dialog.Close>
				<Button type="submit">{m.addSpeechBubble()}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
