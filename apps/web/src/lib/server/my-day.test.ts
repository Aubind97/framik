import { describe, expect, test } from "bun:test";
import type { Goal } from "#lib/goals.ts";
import type { MyDayConfig } from "#lib/my-day.ts";
import type { Forecast } from "#lib/server/weather.ts";
import { calendarStart, renderMyDaySvg } from "./my-day.ts";

const hours = Array.from({ length: 48 }, (_, hour) => `2026-12-${16 + Math.floor(hour / 24)}T${String(hour % 24).padStart(2, "0")}:00`);
const FORECAST: Forecast = {
	current: { time: "2026-12-16T16:45", temperature_2m: -0.3, apparent_temperature: -3, weather_code: 2, is_day: 1 },
	hourly: {
		time: hours,
		temperature_2m: hours.map((_, hour) => (hour === 20 ? 9 : hour === 28 ? -2 : 4)),
		precipitation_probability: hours.map((_, hour) => (hour === 22 ? 70 : hour === 10 || hour === 30 ? 95 : hour < 18 ? null : 0)),
	},
	daily: { time: ["2026-12-16"], weather_code: [2], temperature_2m_max: [9.4], temperature_2m_min: [-2.2] },
};
const CONFIG: MyDayConfig = { name: "Paris", region: "", country: "France", latitude: 48.85, longitude: 2.35, unit: "celsius" };
const goal = (id: string, values: Partial<Goal> = {}): Goal => ({ id, name: id, color: "red", days: {}, ...values });

describe("renderMyDaySvg", () => {
	test("shows the place's date, the temperature with its range, and the chance of rain left today", () => {
		const svg = renderMyDaySvg(CONFIG, FORECAST, []);
		for (const label of ["WEDNESDAY", "16 December", "0°", "-2°", "9°", "70%"]) expect(svg).toContain(`>${label}<`);
		expect(svg).not.toContain("-0°");
		expect(svg).toContain("Add your goals in Framik");
	});

	test("hides the rain badge on a dry day", () => {
		const hourly = { ...FORECAST.hourly, precipitation_probability: hours.map(() => 5) };
		expect(renderMyDaySvg(CONFIG, { ...FORECAST, hourly }, [])).not.toContain("%<");
	});

	test("writes the date the American way with Fahrenheit", () => {
		expect(renderMyDaySvg({ ...CONFIG, unit: "fahrenheit" }, FORECAST, [])).toContain(">December 16<");
	});

	test("counts the days done since Monday and ignores future ones", () => {
		const svg = renderMyDaySvg(CONFIG, FORECAST, [
			goal("sport", { days: { "2026-12-13": true, "2026-12-14": true, "2026-12-15": false, "2026-12-16": true, "2026-12-17": true } }),
		]);
		expect(svg).toContain(">2/7 this week<");
	});

	test("draws unknown days with dots and days explicitly not done in white", () => {
		const dotted = (pattern: string, days: Goal["days"]) => renderMyDaySvg(CONFIG, FORECAST, [goal("sport", { days })]).split(`fill="url(#${pattern})"`).length - 1;
		expect(dotted("empty-day", {}) - dotted("empty-day", { "2026-12-15": false })).toBe(1);
		expect(dotted("empty-square", {})).toBe(7);
		expect(dotted("empty-square", { "2026-12-15": false, "2026-12-16": true, "2026-12-17": true })).toBe(5);
	});

	test("fits long names and escapes them", () => {
		const svg = renderMyDaySvg(CONFIG, FORECAST, [goal("a", { name: "Personal projects" }), goal("b", { name: "<b>&" }), goal("c", { name: "WWWWWWWWWWWWWWWWWWWW" }), goal("d")]);
		expect(svg).toContain(">Personal projects<");
		expect(svg).toContain("&#60;b&#62;&#38;");
		expect(svg).toMatch(/>W+…</);
	});

	test("starts the calendar on a Monday, 24 weeks long", () => {
		expect(calendarStart("2026-12-16")).toBe("2026-07-06");
	});
});
