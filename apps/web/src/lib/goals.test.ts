import { describe, expect, test } from "bun:test";
import { addDays, startOfWeek } from "./dates.ts";
import { blendedColor } from "./goals.ts";

describe("blendedColor", () => {
	test("keeps solid inks and averages mixes", () => {
		expect(blendedColor("red")).toBe("#bf0000");
		expect(blendedColor("orange")).toBe("#e2b129");
	});
});

describe("dates", () => {
	test("crosses months, years and DST", () => {
		expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDays("2026-03-30", -1)).toBe("2026-03-29");
	});

	test("weeks start on Monday", () => {
		expect(startOfWeek("2026-12-16")).toBe("2026-12-14");
		expect(startOfWeek("2026-12-20")).toBe("2026-12-14");
		expect(startOfWeek("2026-12-14")).toBe("2026-12-14");
	});
});
