<script lang="ts" module>
	export const createComicFormTestId = 'createcomicform-test-id';
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import * as RadioGroup from '#lib/components/ui/radio-group/index.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import ProgressDialog from '#lib/components/progressDialog/ProgressDialog.svelte';
	import { createProgressDialog } from '#lib/components/progressDialog/progress-dialog.svelte.ts';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { commitGeneratedComic } from '#lib/features/comics/client/workflows/commit-generated-comic.ts';
	import {
		CREATE_COMIC_ACTION,
		explainComicInstructionsError,
		explainCustomStyleError,
		PANEL_COUNT_DEFAULT,
		PANEL_COUNT_MAX,
		PANEL_COUNT_MIN,
		STORY_MAX_LENGTH,
		type CreateComicResult,
	} from '#lib/features/comics/contracts/createComic.ts';
	import { COMIC_INSTRUCTIONS_VALUE_KEY } from '#lib/features/comics/contracts/comicInstructions.ts';
	import { IMAGE_FORMAT_LABELS } from '#lib/components/forms/imageFormatForm/imageFormatLabels.ts';
	import { withGlobalInstructions } from '#lib/features/settings/client/global-instructions.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import type { FieldMessages } from '#lib/forms/form-failure.ts';
	import { variantFailedMessage } from '#lib/forms/variant-failure.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		COMIC_INSTRUCTIONS_MAX_LENGTH,
		ComicStyleEnum,
		CUSTOM_STYLE_MAX_LENGTH,
		ImageFormatEnum,
		type ComicStyle,
		type ImageFormat,
		type PresetComicStyle,
	} from '#lib/types/index.ts';
	import { IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';

	/** Card copy by style id: a new style fails to compile until it has copy. */
	const STYLE_COPY: Record<ComicStyle, { name: () => string; description: () => string }> = {
		[ComicStyleEnum.enum.anime]: {
			name: () => m.styleAnime(),
			description: () => m.styleAnimeDescription(),
		},
		[ComicStyleEnum.enum['classic-marvel']]: {
			name: () => m.styleClassicMarvel(),
			description: () => m.styleClassicMarvelDescription(),
		},
		[ComicStyleEnum.enum['franco-belgian']]: {
			name: () => m.styleFrancoBelgian(),
			description: () => m.styleFrancoBelgianDescription(),
		},
		[ComicStyleEnum.enum.manga]: {
			name: () => m.styleManga(),
			description: () => m.styleMangaDescription(),
		},
		[ComicStyleEnum.enum.noir]: {
			name: () => m.styleNoir(),
			description: () => m.styleNoirDescription(),
		},
		[ComicStyleEnum.enum['newspaper-strip']]: {
			name: () => m.styleNewspaperStrip(),
			description: () => m.styleNewspaperStripDescription(),
		},
		[ComicStyleEnum.enum.watercolour]: {
			name: () => m.styleWatercolour(),
			description: () => m.styleWatercolourDescription(),
		},
		[ComicStyleEnum.enum.webtoon]: {
			name: () => m.styleWebtoon(),
			description: () => m.styleWebtoonDescription(),
		},
		[ComicStyleEnum.enum['pop-art']]: {
			name: () => m.stylePopArt(),
			description: () => m.stylePopArtDescription(),
		},
		[ComicStyleEnum.enum['ukiyo-e']]: {
			name: () => m.styleUkiyoE(),
			description: () => m.styleUkiyoEDescription(),
		},
		[ComicStyleEnum.enum.custom]: {
			name: () => m.styleCustom(),
			description: () => m.styleCustomDescription(),
		},
	};

	/** Swatch image by preset id: a new preset fails to compile until it has one (Custom has none). */
	const SWATCH_SRC: Record<PresetComicStyle, string> = {
		anime: '/styles/anime.webp',
		'classic-marvel': '/styles/classic-marvel.webp',
		'franco-belgian': '/styles/franco-belgian.webp',
		manga: '/styles/manga.webp',
		noir: '/styles/noir.webp',
		'newspaper-strip': '/styles/newspaper-strip.webp',
		watercolour: '/styles/watercolour.webp',
		webtoon: '/styles/webtoon.webp',
		'pop-art': '/styles/pop-art.webp',
		'ukiyo-e': '/styles/ukiyo-e.webp',
	};

	// Counts UTF-16 code units, as the contract's `max` does, so the counter and the
	// rejection agree. Grouped by locale ("10 000" in sv-se, "10,000" in en).
	let story = $state('');
	const numbers = new Intl.NumberFormat(getLocale());
	const storyOver = $derived(story.length > STORY_MAX_LENGTH);

	// Portrait only by default (REQ-416-1): a new comic makes one image per panel and cover.
	let imageFormat = $state<ImageFormat>(ImageFormatEnum.enum.portrait);
	let style = $state<ComicStyle>(ComicStyleEnum.enum.anime);
	let customStyle = $state('');
	const customStyleOver = $derived(customStyle.length > CUSTOM_STYLE_MAX_LENGTH);
	let customStyleError = $state<string | undefined>();
	let instructions = $state('');
	const instructionsOver = $derived(instructions.length > COMIC_INSTRUCTIONS_MAX_LENGTH);
	let instructionsError = $state<string | undefined>();
	// The messages of the fields the server rejected; each one is shown next to its field.
	let fieldErrors = $state<FieldMessages>({});
	let submitButton: HTMLElement | null = $state(null);
	// Shown in place of the global loader while the comic is made (REQ-375-1). Focus returns to
	// the submit button when it closes; leaving the page does not cancel the request.
	const dialog = createProgressDialog({ starter: () => submitButton ?? undefined });

	const submit = withGlobalInstructions(
		enhanceAction<CreateComicResult>(
			m.loadingCreateComic(),
			async ({ data, showError }) => {
				expectWorkflow(await commitGeneratedComic(workflowDeps, data.comic));
				// The comic is saved with the cover variant that was made (REQ-011).
				if (data.failedVariant) {
					showError(variantFailedMessage(data.failedVariant));
				}
				await goto(resolve(localizedHref(`/comic/${data.comic.id}`)));
			},
			{
				onFieldErrors: (messages) => {
					fieldErrors = messages;
				},
				progress: dialog.progress,
				notify: {
					kind: AiNotificationKindEnum.enum.comic,
					target: (data) => ({ comicId: data?.comic.id }),
				},
			},
		),
	);

	// The description is checked here, before the request, so an invalid one posts nothing (REQ-97-2).
	const handleSubmit: SubmitFunction<CreateComicResult> = (input) => {
		customStyleError = explainCustomStyleError(input.formData);
		instructionsError = explainComicInstructionsError(input.formData);
		if (customStyleError || instructionsError) {
			input.cancel();
			return;
		}

		return submit(input);
	};
</script>

<Section data-testId={createComicFormTestId}>
	<p class="intro">
		{m.createComicIntro()}
		<span class="intro-more">{m.createComicIntroMore()}</span>
	</p>
	<form class="card" method="post" action={`?/${CREATE_COMIC_ACTION}`} use:enhance={handleSubmit}>
		<Field.Group>
			<Field.Field>
				<Field.Label for="create-comic-url">
					{m.urlToSource()}
					<span class="optional">{m.optional()}</span>
				</Field.Label>
				<Input
					id="create-comic-url"
					type="text"
					name="url"
					aria-invalid={fieldErrors.url ? 'true' : undefined}
					aria-describedby={describedBy(
						['create-comic-url-hint'],
						'create-comic-url-error',
						fieldErrors.url,
					)}
					placeholder="https://sv.wikipedia.org/wiki/%C3%85dalsh%C3%A4ndelserna"
				/>
				<Field.Description id="create-comic-url-hint">{m.createComicUrlHint()}</Field.Description>
				<Field.Error id="create-comic-url-error" errors={[{ message: fieldErrors.url }]} />
			</Field.Field>
			<Field.Separator>{m.createComicOr()}</Field.Separator>
			<Field.Field>
				<div class="story-label">
					<Field.Label for="create-comic-story">
						{m.yourStory()}
						<span class="optional">{m.optional()}</span>
					</Field.Label>
					<!-- Not a live region: it follows typing, and the field's label is what gets announced. -->
					<Field.Description
						id="create-comic-story-count"
						class={storyOver ? 'text-destructive' : undefined}
					>
						{m.createComicStoryCount({
							count: numbers.format(story.length),
							max: numbers.format(STORY_MAX_LENGTH),
						})}
					</Field.Description>
				</div>
				<Textarea
					id="create-comic-story"
					name="story"
					rows={6}
					bind:value={story}
					aria-invalid={fieldErrors.story ? 'true' : undefined}
					aria-describedby={describedBy(
						['create-comic-story-hint', 'create-comic-story-count'],
						'create-comic-story-error',
						fieldErrors.story,
					)}
				/>
				<Field.Description id="create-comic-story-hint">
					{m.createComicStoryHint()}
				</Field.Description>
				<Field.Error id="create-comic-story-error" errors={[{ message: fieldErrors.story }]} />
			</Field.Field>
			<Field.Field>
				<div class="story-label">
					<Field.Label for="create-comic-instructions">
						{m.createComicInstructionsLabel()}
					</Field.Label>
					<!-- Counts like the story's counter (REQ-372-1); the field's label is what gets announced. -->
					<Field.Description
						id="create-comic-instructions-count"
						class={instructionsOver ? 'text-destructive' : undefined}
					>
						{m.createComicStoryCount({
							count: numbers.format(instructions.length),
							max: numbers.format(COMIC_INSTRUCTIONS_MAX_LENGTH),
						})}
					</Field.Description>
				</div>
				<Textarea
					id="create-comic-instructions"
					name={COMIC_INSTRUCTIONS_VALUE_KEY}
					rows={3}
					bind:value={instructions}
					oninput={() => (instructionsError = undefined)}
					aria-invalid={instructionsError ? 'true' : undefined}
					aria-describedby={describedBy(
						['create-comic-instructions-count'],
						'create-comic-instructions-error',
						instructionsError,
					)}
				/>
				<Field.Error
					id="create-comic-instructions-error"
					errors={[{ message: instructionsError }]}
				/>
			</Field.Field>
			<Field.Field>
				<Field.Label for="create-comic-panel-count">{m.createComicPanelCount()}</Field.Label>
				<Input
					id="create-comic-panel-count"
					type="number"
					name="panelCount"
					min={PANEL_COUNT_MIN}
					max={PANEL_COUNT_MAX}
					step="1"
					required
					value={PANEL_COUNT_DEFAULT}
					aria-invalid={fieldErrors.panelCount ? 'true' : undefined}
					aria-describedby={describedBy(
						['create-comic-panel-count-hint'],
						'create-comic-panel-count-error',
						fieldErrors.panelCount,
					)}
				/>
				<Field.Description id="create-comic-panel-count-hint">
					{m.createComicPanelCountHint()}
				</Field.Description>
				<Field.Error
					id="create-comic-panel-count-error"
					errors={[{ message: fieldErrors.panelCount }]}
				/>
			</Field.Field>
			<Field.Field>
				<Field.Label for="create-comic-image-format">{m.imageFormat()}</Field.Label>
				<NativeSelect.Root
					id="create-comic-image-format"
					class="w-full"
					name={IMAGE_FORMAT_VALUE_KEY}
					bind:value={imageFormat}
					aria-invalid={fieldErrors[IMAGE_FORMAT_VALUE_KEY] ? 'true' : undefined}
					aria-describedby={describedBy(
						['create-comic-image-format-hint'],
						'create-comic-image-format-error',
						fieldErrors[IMAGE_FORMAT_VALUE_KEY],
					)}
				>
					{#each ImageFormatEnum.options as format (format)}
						<NativeSelect.Option value={format}>
							{IMAGE_FORMAT_LABELS[format]()}
						</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
				<Field.Description id="create-comic-image-format-hint">
					{m.createComicImageFormatHint()}
				</Field.Description>
				<Field.Error
					id="create-comic-image-format-error"
					errors={[{ message: fieldErrors[IMAGE_FORMAT_VALUE_KEY] }]}
				/>
			</Field.Field>
			<Field.Set>
				<Field.Legend>{m.comicStyles()}</Field.Legend>
				<!-- Choice cards (shadcn-svelte Field + RadioGroup): the whole card selects the style. -->
				<RadioGroup.Root name="style" required bind:value={style} class="grid grid-cols-3 gap-2">
					{#each ComicStyleEnum.options as id (id)}
						<Field.Label for={`style-${id}`} class="w-full flex-col items-stretch overflow-hidden">
							<!-- Decorative and outside the radio's name, so the name stays the style's name. -->
							{#if id === ComicStyleEnum.enum.custom}
								<span class="aspect-4/3 w-full border bg-muted" aria-hidden="true"></span>
							{:else}
								<!-- 640 × 480 is the size of every swatch file; the 4:3 ratio reserves the box before it loads. -->
								<img
									class="aspect-4/3 h-auto w-full max-w-none object-cover"
									src={SWATCH_SRC[id]}
									alt=""
									width="640"
									height="480"
									loading="lazy"
								/>
							{/if}
							<Field.Field orientation="horizontal">
								<RadioGroup.Item
									value={id}
									id={`style-${id}`}
									aria-labelledby={`style-name-${id}`}
									aria-describedby={`style-description-${id}`}
								/>
								<Field.Content>
									<Field.Title id={`style-name-${id}`}>{STYLE_COPY[id].name()}</Field.Title>
									<Field.Description id={`style-description-${id}`}>
										{STYLE_COPY[id].description()}
									</Field.Description>
								</Field.Content>
							</Field.Field>
						</Field.Label>
					{/each}
				</RadioGroup.Root>
			</Field.Set>
			<!-- Only while Custom is checked, so a preset comic sends no description (REQ-97-1). -->
			{#if style === ComicStyleEnum.enum.custom}
				<Field.Field>
					<div class="story-label">
						<Field.Label for="create-comic-custom-style">{m.customStyleLabel()}</Field.Label>
						<!-- Counts like the story's counter (REQ-307-1); the field's label is what gets announced. -->
						<Field.Description
							id="create-comic-custom-style-count"
							class={customStyleOver ? 'text-destructive' : undefined}
						>
							{m.createComicStoryCount({
								count: numbers.format(customStyle.length),
								max: numbers.format(CUSTOM_STYLE_MAX_LENGTH),
							})}
						</Field.Description>
					</div>
					<Textarea
						id="create-comic-custom-style"
						name="customStyle"
						rows={4}
						required
						bind:value={customStyle}
						oninput={() => (customStyleError = undefined)}
						aria-invalid={customStyleError ? 'true' : undefined}
						aria-describedby={customStyleError
							? 'create-comic-custom-style-count create-comic-custom-style-error'
							: 'create-comic-custom-style-count'}
					/>
					{#if customStyleError}
						<Field.Error id="create-comic-custom-style-error">{customStyleError}</Field.Error>
					{/if}
				</Field.Field>
			{/if}
		</Field.Group>
		<p class="needs-key">
			<span>{m.createComicNeedsKey()}</span> ·
			<a href={resolve(localizedHref('/settings'))}>{m.settings()}</a>
		</p>
		<div class="actions">
			<Button href={resolve(localizedHref('/'))} variant="ghost">{m.cancel()}</Button>
			<Button type="submit" bind:ref={submitButton}>{m.createComicSubmit()}</Button>
		</div>
	</form>
	<!-- Outside the form: its Cancel button must not submit it. -->
	<ProgressDialog
		open={dialog.generation !== undefined}
		startedAt={dialog.generation?.startedAt ?? 0}
		title={m.creatingComicTitle()}
		progressLabel={m.creatingComicProgress()}
		note={m.creatingComicNote()}
		announcement={m.creatingComicAnnouncement()}
		onCancel={() => dialog.cancel()}
	/>
</Section>

<style>
	.intro {
		color: var(--color-muted);
	}

	/* The longer intro line only fits beside the wide layout's heading width (48em and up). */
	.intro-more {
		display: none;
	}

	.card {
		padding: var(--space-3);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--card-radius);
		background: var(--color-surface);
	}

	.optional {
		font-weight: normal;
		color: var(--color-muted);
	}

	/* The counter sits on the label's row, at the right edge of the field. */
	.story-label {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.needs-key {
		margin-block: var(--space-4) 0;
		font-size: var(--font-size-small);
		color: var(--color-muted);
	}

	/* The footer row stays in reach on a phone: it sticks to the bottom of the viewport. */
	.actions {
		position: sticky;
		inset-block-end: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-block-start: var(--space-4);
		padding-block: var(--space-3);
		border-block-start: var(--border-width) solid var(--color-border);
		background: var(--color-surface);
	}

	/* Room below a focused field, so the sticky footer doesn't cover it. */
	form :global(:is(input, textarea)) {
		scroll-margin-block-end: var(--form-actions-clearance);
	}

	@media (min-width: 48em) {
		.intro-more {
			display: inline;
		}

		.actions {
			position: static;
		}

		.card {
			padding: var(--space-4);
		}
	}
</style>
