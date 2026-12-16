import type { WeatherConfig } from "#lib/weather.ts";

export type MyDayConfig = Omit<WeatherConfig, "forecast">;

// Leaves time to mark several goals before the frame updates once
export const GOALS_SETTLE_MS = 10_000;
