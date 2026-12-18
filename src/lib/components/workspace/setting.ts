// A panel's setting as the inspector's chips show it (REQ-495): year, place, time of day and
// season, each with its name, in the language shown. Pure, so it is tested on its own.
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';

type Season = NonNullable<Panel['season']>;
type TimeOfDay = NonNullable<Panel['timeOfDay']>;

export const SEASONS: Record<Season, () => string> = {
	spring: m.seasonSpring,
	summer: m.seasonSummer,
	autumn: m.seasonAutumn,
	winter: m.seasonWinter,
};

export const TIMES: Record<TimeOfDay, () => string> = {
	dawn: m.timeOfDayDawn,
	morning: m.timeOfDayMorning,
	noon: m.timeOfDayNoon,
	afternoon: m.timeOfDayAfternoon,
	dusk: m.timeOfDayDusk,
	night: m.timeOfDayNight,
};

type Chip = { readonly key: string; readonly label: () => string; readonly value: () => string };

/** The chips a panel has: each only when the AI gave that part of the setting. */
export const settingOf = (panel: Panel): ReadonlyArray<Chip> => {
	const { year, place, timeOfDay, season } = panel;
	const chips: Chip[] = [];
	if (year !== undefined) {
		chips.push({ key: 'year', label: () => m.year(), value: () => String(year) });
	}
	if (place !== undefined && place !== '') {
		chips.push({ key: 'place', label: () => m.place(), value: () => place });
	}
	if (timeOfDay !== undefined) {
		chips.push({ key: 'time', label: () => m.timeOfDay(), value: () => TIMES[timeOfDay]() });
	}
	if (season !== undefined) {
		chips.push({ key: 'season', label: () => m.season(), value: () => SEASONS[season]() });
	}
	return chips;
};
