/**
 * The English copy issue #398 adds for editing a comic's title. Literals because the
 * messages don't exist until the feature is built; `cancel` is reused. The playwright
 * locale is English.
 */
export const TITLE_COPY = {
	edit: 'Edit title',
	save: 'Save title',
	label: 'Title',
	required: 'Enter a title',
} as const;
