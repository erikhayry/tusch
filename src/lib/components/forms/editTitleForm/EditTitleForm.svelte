<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import { invalidateAll } from '$app/navigation';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { editComicTitle } from '#lib/features/comics/client/edit-comic-title.ts';
	import {
		COMIC_TITLE_VALUE_KEY,
		getEditComicTitleValues,
	} from '#lib/features/comics/contracts/editComicTitle.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { EditTitleFormProps } from './editTitleFormTypes';

	let { comicId, title }: EditTitleFormProps = $props();
	const uid = $props.id();

	const ERROR_ID = 'edit-title-error';

	// The Popover moves focus into the form when it opens and back to its trigger when it closes.
	let open = $state(false);
	let refused = $state(false);
	const error = $derived(refused ? m.titleRequired() : undefined);

	// A new opening starts without the last refusal.
	$effect(() => {
		if (!open) {
			refused = false;
		}
	});

	// The page's load reads the store, so it has to run again to show the saved title.
	async function saved() {
		await invalidateAll();
		open = false;
	}

	// Commits in the submit handler itself (no server round trip), so a reload right after
	// Save keeps the title. The one check that can refuse is done here, not by the enhancer,
	// whose error would go to the page-wide message: this one sits beside the field and
	// keeps the typed text.
	const commit = enhanceLocalCommand(getEditComicTitleValues, editComicTitle, {
		onSuccess: () => void saved(),
	});

	const handleSubmit: SubmitFunction = (input) => {
		if (!getEditComicTitleValues(input.formData).success) {
			refused = true;
			input.cancel();
			return;
		}

		refused = false;
		return commit(input);
	};
</script>

<Popover.Root bind:open>
	<Popover.Trigger class={buttonVariants({ variant: 'outline' })}>{m.editTitle()}</Popover.Trigger>
	<!-- Fixed: a floating layer never widens the page at 320 px (REQ-040). -->
	<Popover.Content class="w-80 max-w-[calc(100vw-2rem)]" strategy="fixed" collisionPadding={8}>
		<form method="POST" class="grid gap-4" use:enhance={handleSubmit}>
			<input type="hidden" name="comicId" value={comicId} />
			<Field.Field data-invalid={error ? true : undefined}>
				<Field.Label for="{uid}-title">{m.titleLabel()}</Field.Label>
				<Input
					id="{uid}-title"
					type="text"
					name={COMIC_TITLE_VALUE_KEY}
					value={title}
					aria-invalid={error ? true : undefined}
					aria-describedby={describedBy([], ERROR_ID, error) || undefined}
				/>
				<Field.Error id={ERROR_ID} errors={[{ message: error }]} />
			</Field.Field>
			<div class="flex flex-wrap gap-2">
				<Button type="submit">{m.saveTitle()}</Button>
				<Popover.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Popover.Close>
			</div>
		</form>
	</Popover.Content>
</Popover.Root>
