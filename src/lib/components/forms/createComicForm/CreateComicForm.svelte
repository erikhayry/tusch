<script lang="ts" module>
	export const createComicFormTestId = 'createcomicform-test-id';
</script>

<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import FieldError from '#lib/components/fieldError/FieldError.svelte';
	import { describedBy } from '#lib/components/fieldError/describedBy.ts';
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
	let submitButton = $state<HTMLButtonElement>();
	// Shown in place of the global loader while the comic is made (REQ-375-1). Focus returns to
	// the submit button when it closes; leaving the page does not cancel the request.
	const dialog = createProgressDialog({
		starter: () => submitButton,
		failureTitle: () => m.generationFailedComicTitle(),
	});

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
		<label>
			{m.urlToSource()}
			<span class="optional">{m.optional()}</span>
			<input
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
		</label>
		<p class="hint" id="create-comic-url-hint">{m.createComicUrlHint()}</p>
		<FieldError id="create-comic-url-error" message={fieldErrors.url} />
		<p class="or">{m.createComicOr()}</p>
		<div class="story-label">
			<label for="create-comic-story">
				{m.yourStory()}
				<span class="optional">{m.optional()}</span>
			</label>
			<!-- Not a live region: it follows typing, and the field's label is what gets announced. -->
			<p id="create-comic-story-count" class="count" class:over={storyOver}>
				{m.createComicStoryCount({
					count: numbers.format(story.length),
					max: numbers.format(STORY_MAX_LENGTH),
				})}
			</p>
		</div>
		<textarea
			id="create-comic-story"
			name="story"
			rows="6"
			bind:value={story}
			aria-invalid={fieldErrors.story ? 'true' : undefined}
			aria-describedby={describedBy(
				['create-comic-story-hint', 'create-comic-story-count'],
				'create-comic-story-error',
				fieldErrors.story,
			)}></textarea>
		<p class="hint" id="create-comic-story-hint">{m.createComicStoryHint()}</p>
		<FieldError id="create-comic-story-error" message={fieldErrors.story} />
		<div class="story-label">
			<label for="create-comic-instructions">{m.createComicInstructionsLabel()}</label>
			<!-- Counts like the story's counter (REQ-372-1); the field's label is what gets announced. -->
			<p id="create-comic-instructions-count" class="count" class:over={instructionsOver}>
				{m.createComicStoryCount({
					count: numbers.format(instructions.length),
					max: numbers.format(COMIC_INSTRUCTIONS_MAX_LENGTH),
				})}
			</p>
		</div>
		<textarea
			id="create-comic-instructions"
			name={COMIC_INSTRUCTIONS_VALUE_KEY}
			rows="3"
			bind:value={instructions}
			oninput={() => (instructionsError = undefined)}
			aria-invalid={instructionsError ? 'true' : undefined}
			aria-describedby={describedBy(
				['create-comic-instructions-count'],
				'create-comic-instructions-error',
				instructionsError,
			)}></textarea>
		<FieldError id="create-comic-instructions-error" message={instructionsError} />
		<label>
			{m.createComicPanelCount()}
			<input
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
		</label>
		<p class="hint" id="create-comic-panel-count-hint">{m.createComicPanelCountHint()}</p>
		<FieldError id="create-comic-panel-count-error" message={fieldErrors.panelCount} />
		<label for="create-comic-image-format">{m.imageFormat()}</label>
		<select
			id="create-comic-image-format"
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
				<option value={format}>{IMAGE_FORMAT_LABELS[format]()}</option>
			{/each}
		</select>
		<p class="hint" id="create-comic-image-format-hint">{m.createComicImageFormatHint()}</p>
		<FieldError
			id="create-comic-image-format-error"
			message={fieldErrors[IMAGE_FORMAT_VALUE_KEY]}
		/>
		<fieldset class="style-choice">
			<legend>{m.comicStyles()}</legend>
			<div class="style-cards">
				{#each ComicStyleEnum.options as id (id)}
					<label class="style-card">
						<input
							class="visually-hidden"
							type="radio"
							name="style"
							value={id}
							required
							bind:group={style}
							aria-labelledby={`style-name-${id}`}
							aria-describedby={`style-description-${id}`}
						/>
						<!-- Decorative and outside the radio's name spans, so the name stays the style's name. -->
						{#if id === ComicStyleEnum.enum.custom}
							<span class="style-frame" aria-hidden="true"></span>
						{:else}
							<!-- 640 × 480 is the size of every swatch file; the CSS 4:3 ratio reserves the box before it loads. -->
							<img
								class="style-swatch"
								src={SWATCH_SRC[id]}
								alt=""
								width="640"
								height="480"
								loading="lazy"
							/>
						{/if}
						<span class="style-text">
							<span class="style-name" id={`style-name-${id}`}>
								{STYLE_COPY[id].name()}
							</span>
							<span class="style-description" id={`style-description-${id}`}>
								{STYLE_COPY[id].description()}
							</span>
						</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<!-- Only while Custom is checked, so a preset comic sends no description (REQ-97-1). -->
		{#if style === ComicStyleEnum.enum.custom}
			<div class="story-label">
				<label for="create-comic-custom-style">{m.customStyleLabel()}</label>
				<!-- Counts like the story's counter (REQ-307-1); the field's label is what gets announced. -->
				<p id="create-comic-custom-style-count" class="count" class:over={customStyleOver}>
					{m.createComicStoryCount({
						count: numbers.format(customStyle.length),
						max: numbers.format(CUSTOM_STYLE_MAX_LENGTH),
					})}
				</p>
			</div>
			<textarea
				id="create-comic-custom-style"
				name="customStyle"
				rows="4"
				required
				bind:value={customStyle}
				oninput={() => (customStyleError = undefined)}
				aria-invalid={customStyleError ? 'true' : undefined}
				aria-describedby={customStyleError
					? 'create-comic-custom-style-count create-comic-custom-style-error'
					: 'create-comic-custom-style-count'}></textarea>
			{#if customStyleError}
				<p id="create-comic-custom-style-error" class="error">{customStyleError}</p>
			{/if}
		{/if}
		<p class="needs-key">
			<span>{m.createComicNeedsKey()}</span> ·
			<a href={resolve(localizedHref('/settings'))}>{m.settings()}</a>
		</p>
		<div class="actions">
			<a href={resolve(localizedHref('/'))}>{m.cancel()}</a>
			<button type="submit" bind:this={submitButton}>{m.createComicSubmit()}</button>
		</div>
	</form>
	<!-- Outside the form: its Cancel button must not submit it. -->
	<ProgressDialog
		open={dialog.open}
		startedAt={dialog.generation?.startedAt ?? 0}
		title={m.creatingComicTitle()}
		progressLabel={m.creatingComicProgress()}
		note={m.creatingComicNote()}
		announcement={m.creatingComicAnnouncement()}
		onCancel={() => dialog.cancel()}
		failure={dialog.failure}
		onRetry={() => dialog.retry()}
		onDismiss={() => dialog.dismiss()}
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

	.hint {
		margin-block: 0;
		font-size: var(--font-size-small);
		color: var(--color-muted);
	}

	.count {
		margin-block: 0;
		font-size: var(--font-size-small);
		color: var(--color-muted);
	}

	.count.over {
		color: var(--color-danger);
	}

	.error {
		margin-block: 0;
		font-size: var(--font-size-small);
		color: var(--color-danger);
	}

	.or {
		margin-block: var(--space-2);
		font-size: var(--font-size-small);
		color: var(--color-muted);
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

	.actions button {
		margin-block-start: 0;
	}

	.actions a {
		color: var(--color-link);
	}

	/* The fieldset's border and legend come from app.css; the cards are the only choice inside it. */
	.style-choice {
		margin-block: var(--space-3) 0;
	}

	/* Three per row at every width; further styles wrap onto new rows of the same grid. */
	.style-cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}

	/* A card is a label, so the whole card selects the style; the radio keeps native keys and semantics. */
	/* The radio is visually hidden (the thicker border shows the choice), so the text starts at the card's edge. */
	/* The swatch cancels the card's padding with negative margins, so it runs edge to edge. */
	.style-card {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--space-1);
		margin-block: 0;
		padding: var(--space-2);
		overflow: hidden;
		overflow-wrap: anywhere;
		border: var(--border-width) solid var(--color-control-border);
		border-radius: var(--card-radius);
		background: var(--color-background);
		cursor: pointer;
	}

	/* The checked card gets a thicker dark border, so the choice reads without colour. */
	.style-card:has(:checked) {
		border: var(--border-width-thick) solid var(--color-text);
	}

	.style-card:has(:focus-visible) {
		outline: var(--focus-width) solid var(--color-focus);
		outline-offset: var(--focus-offset);
	}

	/* Swatch and Custom frame share one 4:3 box; the card's top corners clip them to the radius. */
	.style-swatch,
	.style-frame {
		display: block;
		/* The img's width and height attributes would otherwise fix the box; auto lets the ratio work. */
		block-size: auto;
		/* Explicit width: the card's padding is cancelled on both sides, so the box spans the inside of the border. */
		inline-size: calc(100% + var(--space-2) * 2);
		/* app.css caps every img at 100% of its box, which would cut the bleed off again. */
		max-inline-size: none;
		margin-block-start: calc(var(--space-2) * -1);
		margin-inline: calc(var(--space-2) * -1);
		aspect-ratio: 4 / 3;
		object-fit: cover;
	}

	.style-frame {
		background: var(--color-surface);
		border: var(--border-width) solid var(--color-control-border);
	}

	.style-text {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.style-name {
		font-weight: bold;
	}

	.style-description {
		font-size: var(--font-size-small);
		color: var(--color-muted);
	}

	form :is(input, textarea) {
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

		.style-card {
			padding: var(--space-2) var(--space-3);
		}

		.style-swatch,
		.style-frame {
			inline-size: calc(100% + var(--space-3) * 2);
			margin-inline: calc(var(--space-3) * -1);
		}
	}
</style>
