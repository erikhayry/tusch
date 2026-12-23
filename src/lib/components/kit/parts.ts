/**
 * What a Kit component gives its `view`, such as a dialog's `popup` and `close`, for a part of a
 * view that is a function of its own.
 */
export type PartsOf<C extends (...args: never) => unknown> =
	Extract<Parameters<C>[1], { readonly view?: unknown }> extends {
		readonly view?: (parts: infer P) => unknown;
	}
		? P
		: never;
