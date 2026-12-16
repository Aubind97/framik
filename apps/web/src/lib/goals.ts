import { INK, type Ink } from "#lib/ink.ts";

// A day tile has four corners
export const MAX_GOALS = 4;
export const GOAL_NAME_MAX_LENGTH = 20;

/** Solid inks, then 50/50 checkerboards of two inks, which survive dithering untouched. */
export const GOAL_COLORS = {
	red: { label: "Red", inks: [INK.red, INK.red] },
	blue: { label: "Blue", inks: [INK.blue, INK.blue] },
	green: { label: "Green", inks: [INK.green, INK.green] },
	yellow: { label: "Yellow", inks: [INK.yellow, INK.yellow] },
	black: { label: "Black", inks: [INK.black, INK.black] },
	orange: { label: "Orange", inks: [INK.red, INK.yellow] },
	pink: { label: "Pink", inks: [INK.red, INK.white] },
	purple: { label: "Purple", inks: [INK.red, INK.blue] },
	sky: { label: "Sky", inks: [INK.blue, INK.white] },
	lime: { label: "Lime", inks: [INK.green, INK.yellow] },
} as const satisfies Record<string, { label: string; inks: readonly [Ink, Ink] }>;
export type GoalColor = keyof typeof GOAL_COLORS;
export const GOAL_COLOR_NAMES = Object.keys(GOAL_COLORS) as [GoalColor, ...GoalColor[]];

/** `days` only holds the days with an answer: true when the goal was reached, false when it was explicitly not. */
export type Goal = { id: string; name: string; color: GoalColor; days: Record<string, boolean> };

const GAMMA = 2.2;
const channels = (hex: string) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

/** The colour the eye sees from afar: the two inks averaged in linear light. */
export function blendedColor(color: GoalColor) {
	const [first, second] = GOAL_COLORS[color].inks.map(channels);
	return `#${first
		.map((value, index) => {
			const linear = ((value / 255) ** GAMMA + (second[index] / 255) ** GAMMA) / 2;
			return Math.round(linear ** (1 / GAMMA) * 255)
				.toString(16)
				.padStart(2, "0");
		})
		.join("")}`;
}
