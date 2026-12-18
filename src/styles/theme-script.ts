import { STORED_THEMES, THEME_STORAGE_KEY } from '../lib/features/settings/contracts/theme';

/**
 * Applies a stored theme before first paint, so a dark choice never flashes light. Vite
 * inlines it at the top of <head>, ahead of the stylesheet and the app. When storage is
 * blocked, or holds no choice, the system's scheme applies.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(${JSON.stringify(STORED_THEMES)}.indexOf(t)>=0){document.documentElement.dataset.theme=t}}catch(e){}`;
