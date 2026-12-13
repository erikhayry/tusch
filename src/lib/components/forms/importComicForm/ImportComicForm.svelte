<script lang="ts">
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import { importComicFile } from '#lib/features/comics/client/workflows/import-comic-file.ts';
	import {
		getImportComicValues,
		IMPORT_COMIC_FIELD,
	} from '#lib/features/comics/contracts/importComic.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.ts';
	import { goto } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	// Choosing a file is the submit: no button to press. Browser-only, so there is no
	// route action (REQ-033) and the request is cancelled.
	const handleSubmit = enhanceLocalCommand(getImportComicValues, async ({ file }) => {
		const result = await importComicFile(workflowDeps, file);
		if (!result.ok) {
			throw new Error(result.message);
		}
		await goto(resolve(localizedHref(`/comic/${result.comicId}`)));
	});

	function chooseFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		if (!input.files?.length) {
			return;
		}
		input.form?.requestSubmit();
		// Cleared so that choosing the same file again still fires `change`.
		input.value = '';
	}
</script>

<form method="POST" use:enhance={handleSubmit}>
	<label
		class={cn(
			buttonVariants({ variant: 'outline' }),
			'cursor-pointer has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
		)}
	>
		<input
			type="file"
			accept="application/json,.json"
			name={IMPORT_COMIC_FIELD}
			class="sr-only"
			onchange={chooseFile}
		/>
		{m.importComic()}
	</label>
</form>
