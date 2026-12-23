import { STORED_THEMES, THEME_STORAGE_KEY } from '../lib/features/settings/contracts/theme';

/** `--surface` in dark, as hex: tokens.css isn't there yet when the script runs. */
const DARK_SURFACE = '#09090b';

/**
 * Applies a stored theme before first paint, so a dark choice never flashes light, and gives
 * the browser's bar the scheme's colour from the first frame (#834; theme-color.ts takes over).
 * Vite inlines it after the `theme-color` tag, ahead of the stylesheet and the app. When
 * storage is blocked, or holds no choice, the system's scheme applies.
 */
export const THEME_SCRIPT = `var t;try{t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(${JSON.stringify(STORED_THEMES)}.indexOf(t)>=0){document.documentElement.dataset.theme=t}}catch(e){}if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)){document.querySelector('meta[name=theme-color]').content=${JSON.stringify(DARK_SURFACE)}}`;
