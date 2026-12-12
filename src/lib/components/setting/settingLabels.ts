import { m } from '#lib/paraglide/messages.js';
import { SeasonEnum, TimeOfDayEnum, type Season, type TimeOfDay } from '#lib/types/index.ts';

/** The AI and the stored data keep the codes; users see these words in their language. */
export const SEASON_LABELS: Record<Season, () => string> = {
	[SeasonEnum.enum.spring]: () => m.seasonSpring(),
	[SeasonEnum.enum.summer]: () => m.seasonSummer(),
	[SeasonEnum.enum.autumn]: () => m.seasonAutumn(),
	[SeasonEnum.enum.winter]: () => m.seasonWinter(),
};

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, () => string> = {
	[TimeOfDayEnum.enum.dawn]: () => m.timeOfDayDawn(),
	[TimeOfDayEnum.enum.morning]: () => m.timeOfDayMorning(),
	[TimeOfDayEnum.enum.noon]: () => m.timeOfDayNoon(),
	[TimeOfDayEnum.enum.afternoon]: () => m.timeOfDayAfternoon(),
	[TimeOfDayEnum.enum.dusk]: () => m.timeOfDayDusk(),
	[TimeOfDayEnum.enum.night]: () => m.timeOfDayNight(),
};
