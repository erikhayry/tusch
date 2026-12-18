/** Characters no file system takes in a name; each becomes "-" (REQ-88-1, REQ-90-1). */
const UNSAFE_IN_NAME = /[\\/:*?"<>|]/g;

/** A saved file's name: the comic's shown title, made safe, with its extension. */
export const fileNameOf = (title: string, extension: 'html' | 'json') =>
	`${title.replace(UNSAFE_IN_NAME, '-')}.${extension}`;
