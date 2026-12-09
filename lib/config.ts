/**
 * الإعدادات اللي بتتغير من غير كود.
 *
 * The only knob left is how long one Analytics answer is reused, so a page view does
 * not spend quota. The targets the dashboard measures against are not env vars and are
 * not read from anywhere: they are the constants in lib/goals.ts.
 */

/** How long one channel's Analytics answer stays cached, in minutes. */
export const HOME_CACHE_MINUTES = Number(process.env.HOME_CACHE_MINUTES || 30);
