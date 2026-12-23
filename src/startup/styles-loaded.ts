/**
 * Resolves once the stylesheets index.html asked for are there (startup-screen.ts, `loader`):
 * the browser doesn't hold a script back for them. One that fails doesn't stop the app.
 */
export async function stylesLoaded(): Promise<void> {
	const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
	await Promise.all(
		links
			.filter(({ sheet }) => sheet === null)
			.map(
				(link) =>
					new Promise<void>((resolve) => {
						link.addEventListener('load', () => resolve());
						link.addEventListener('error', () => resolve());
					}),
			),
	);
}
