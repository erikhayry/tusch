import { createBdd, test } from 'playwright-bdd';

// Steps import these, never playwright-bdd itself, so fixtures added here (the `ctx`
// that passes data between steps, from #622) reach every step.
export const { When, Then } = createBdd(test);
