<script lang="ts">
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { uploadCover } from '#lib/features/comics/client/workflows/upload-cover.ts';
	import { getUploadCoverValues } from '#lib/features/comics/contracts/uploadCover.ts';
	import { UPLOAD_IMAGE_FIELD } from '#lib/features/comics/contracts/uploadImage.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.ts';
	import { invalidateAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import type { UploadCoverFormProps } from './uploadCoverFormTypes';

	let { comicId, onSuccess }: UploadCoverFormProps = $props();

	// Browser-only: no route action (REQ-033), so the request is cancelled and nothing is sent.
	const handleSubmit = enhanceLocalCommand(
		getUploadCoverValues,
		async (values) => expectWorkflow(await uploadCover(workflowDeps, values)),
		{
			// The page's data is loaded once, so it reloads to show the upload (as EditTitleForm does).
			onSuccess: async () => {
				await invalidateAll();
				onSuccess?.();
			},
		},
	);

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
	<input type="hidden" name="comicId" value={comicId} />
	<label
		class={cn(
			buttonVariants({ variant: 'outline' }),
			'cursor-pointer has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
		)}
	>
		<input
			type="file"
			accept="image/png,image/jpeg,image/webp"
			name={UPLOAD_IMAGE_FIELD}
			class="sr-only"
			onchange={chooseFile}
		/>
		{m.uploadCover()}
	</label>
</form>
