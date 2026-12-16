import { addDays, formatDay, startOfWeek } from "#lib/dates.ts";
import { GOAL_COLOR_NAMES, GOAL_COLORS, type Goal, type GoalColor } from "#lib/goals.ts";
import type { MyDayConfig } from "#lib/my-day.ts";
import { escapeXml, INK, MONO_FONT, stripEmoji, svgDocument, WIDTH } from "#lib/server/svg.ts";
import { type Forecast, ICON_SIZES, iconDefs, nextHours, wallTime, weatherIcon } from "#lib/server/weather.ts";

const SANS = "DejaVu Sans";
const MARGIN = 20;
const HOURS = 12;
// Below this the number is noise
const MIN_RAIN_LABEL = 10;
const WEEKS = 24;
const PITCH = 30;
const CORNER = 12;
// Two corners and the pixel between them
const TILE = CORNER * 2 + 1;
const GRID = { left: WIDTH - MARGIN - WEEKS * PITCH + PITCH - TILE, top: 206 };
const LEGEND_TOP = 430;

const CRISP = `shape-rendering="crispEdges"`;

type TextOptions = { bold?: boolean; anchor?: "middle" | "end"; color?: string };
const text = (x: number, y: number, size: number, content: string, { bold, anchor, color }: TextOptions = {}) =>
	`<text x="${x}" y="${y}" font-family="${SANS}" font-size="${size}"${bold ? ` font-weight="bold"` : ""}${anchor ? ` text-anchor="${anchor}"` : ""}${color ? ` fill="${color}"` : ""}>${content}</text>`;
const rect = (x: number, y: number, width: number, height: number, fill: string) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" ${CRISP}/>`;
const degrees = (value: number) => `${Math.round(value) || 0}°`;

const pixel = (x: number, y: number, ink: string) => rect(x, y, 1, 1, ink);
const PATTERNS = [
	"<defs>",
	...GOAL_COLOR_NAMES.map((name) => {
		const [first, second] = GOAL_COLORS[name].inks;
		return `<pattern id="goal-${name}" width="2" height="2" patternUnits="userSpaceOnUse">${pixel(0, 0, first)}${pixel(1, 1, first)}${pixel(1, 0, second)}${pixel(0, 1, second)}</pattern>`;
	}),
	`<pattern id="empty-day" width="4" height="4" patternUnits="userSpaceOnUse">${pixel(0, 0, INK.black)}${pixel(2, 2, INK.black)}</pattern>`,
	`<pattern id="outline" width="2" height="2" patternUnits="userSpaceOnUse">${pixel(0, 0, INK.black)}${pixel(1, 1, INK.black)}</pattern>`,
	"</defs>",
].join("");

const goalFill = (color: GoalColor) => {
	const [first, second] = GOAL_COLORS[color].inks;
	return first === second ? first : `url(#goal-${color})`;
};

function dateAndTemperature(config: MyDayConfig, { current }: Forecast) {
	const locale = config.unit === "fahrenheit" ? "en-US" : "en-GB";
	const day = current.time.slice(0, 10);
	const weekday = formatDay(day, { weekday: "long" }, locale).toUpperCase();
	// 12px DejaVu Sans Mono advances 7.2px, plus 2px of letter spacing
	const pillWidth = Math.round(weekday.length * 9.2 + 39);
	const temperature = degrees(current.temperature_2m);
	return [
		`<rect x="${MARGIN}" y="16" width="${pillWidth}" height="26" rx="13" fill="${INK.yellow}" stroke="${INK.black}" stroke-width="2"/>`,
		`<text x="${MARGIN + 20}" y="34" font-family="${MONO_FONT}" font-size="12" font-weight="bold" letter-spacing="2">${weekday}</text>`,
		text(MARGIN, 70, 25, formatDay(day, { day: "numeric", month: "long" }, locale), { bold: true }),
		text(MARGIN - 3, 146, temperature.length > 3 ? 60 : 76, temperature, { bold: true }),
		weatherIcon(current.weather_code, current.is_day === 1, 196, 46, ICON_SIZES.current),
	].join("");
}

function hourLabel(config: MyDayConfig, time: string, index: number) {
	if (index === 0) return "Now";
	return config.unit === "fahrenheit" ? wallTime(time).toLocaleTimeString("en-US", { hour: "numeric", timeZone: "UTC" }) : `${time.slice(11, 13)}h`;
}

function forecastChart(config: MyDayConfig, forecast: Forecast) {
	const { times, temperatures, rain } = nextHours(forecast, HOURS);
	const chart = { left: 356, right: WIDTH - 36, top: 44, bottom: 92 };
	const axis = { top: 114, bottom: 134 };
	const low = Math.min(...temperatures);
	const high = Math.max(...temperatures);
	const x = (index: number) => Math.round(chart.left + (index * (chart.right - chart.left)) / HOURS);
	// At least 4° tall, so a steady day stays a calm line
	const y = (value: number) => Math.round(chart.bottom - ((value - low) / Math.max(4, high - low)) * (chart.bottom - chart.top));
	const highIndex = temperatures.indexOf(high);
	// Of equal lows, the one farthest from the high keeps their labels apart
	const lowIndex = [temperatures.indexOf(low), temperatures.lastIndexOf(low)].sort((a, b) => Math.abs(b - highIndex) - Math.abs(a - highIndex))[0];
	const mark = (index: number, color: string) => {
		const value = temperatures[index];
		return `<circle cx="${x(index)}" cy="${y(value)}" r="5" fill="${color}"/>${text(x(index), y(value) - 11, 16, degrees(value), { bold: true, anchor: "middle", color })}`;
	};

	const rainHeight = (probability: number | null) => Math.round(((probability ?? 0) / 100) * (axis.bottom - axis.top));
	const bars = rain.map((probability, index) => (rainHeight(probability) ? rect(x(index) - 6, axis.bottom - rainHeight(probability), 12, rainHeight(probability), INK.blue) : ""));
	const peak = Math.max(...rain.map((probability) => probability ?? 0));
	const peakIndex = rain.indexOf(peak);

	return [
		`<path d="${temperatures.map((value, index) => `${index ? "L" : "M"}${x(index)} ${y(value)}`).join(" ")}" fill="none" stroke="${INK.black}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
		mark(highIndex, INK.red),
		Math.round(low) === Math.round(high) ? "" : mark(lowIndex, INK.blue),
		...bars,
		peak >= MIN_RAIN_LABEL ? text(x(peakIndex), axis.bottom - rainHeight(peak) - 5, 13, `${peak}%`, { bold: true, anchor: "middle", color: INK.blue }) : "",
		rect(chart.left - 6, axis.bottom, chart.right - chart.left + 12, 1, INK.black),
		...times.map((time, index) => (index % 3 ? "" : text(x(index), axis.bottom + 17, 13, hourLabel(config, time, index), { bold: true, anchor: "middle" }))),
	].join("");
}

/** Where each goal sits in a day tile: the whole tile, halves, or corners. */
function goalArea(index: number, count: number) {
	const offset = CORNER + 1;
	if (count === 1) return { x: 0, y: 0, width: TILE, height: TILE };
	if (count === 2) return { x: index * offset, y: 0, width: CORNER, height: TILE };
	return { x: (index % 2) * offset, y: Math.floor(index / 2) * offset, width: CORNER, height: CORNER };
}

/**
 * A rounded tile: the goal's colour when reached, white when explicitly not, dots while unknown.
 * Once every goal is answered, a faint outline keeps a white day visible on the white screen.
 * Its corners are cut pixel by pixel because antialiased ones dither into speckles.
 */
function dayTile(x: number, y: number, goals: Goal[], answer: (goal: Goal) => boolean | undefined) {
	const answers = goals.map(answer);
	const known = answers.length > 0 && !answers.includes(undefined);
	const areas = answers.map((done, index) => {
		const area = goalArea(index, goals.length);
		if (done) return rect(x + area.x, y + area.y, area.width, area.height, goalFill(goals[index].color));
		return done === false && !known ? rect(x + area.x, y + area.y, area.width, area.height, INK.white) : "";
	});
	const corners = [3, 1, 1].flatMap((width, row) =>
		[y + row, y + TILE - 1 - row].flatMap((line) => [rect(x, line, width, 1, INK.white), rect(x + TILE - width, line, width, 1, INK.white)]),
	);
	const background = known ? rect(x, y, TILE, TILE, "url(#outline)") + rect(x + 1, y + 1, TILE - 2, TILE - 2, INK.white) : rect(x, y, TILE, TILE, "url(#empty-day)");
	return [background, ...areas, ...corners].join("");
}

export const calendarStart = (today: string) => addDays(startOfWeek(today), -(WEEKS - 1) * 7);

function calendar(goals: Goal[], today: string) {
	const start = calendarStart(today);
	const weekdays = ["M", "T", "W", "T", "F", "S", "S"].map((name, row) => text(MARGIN, GRID.top + row * PITCH + 17, 13, name, { bold: true }));
	const weeks = Array.from({ length: WEEKS }, (_, week) => {
		const monday = addDays(start, week * 7);
		const x = GRID.left + week * PITCH;
		const days = Array.from({ length: 7 }, (_, row) => {
			const day = addDays(monday, row);
			if (day > today) return "";
			const y = GRID.top + row * PITCH;
			const outline =
				day === today ? `<rect x="${x - 2}" y="${y - 2}" width="${TILE + 4}" height="${TILE + 4}" rx="6" fill="none" stroke="${INK.black}" stroke-width="2" ${CRISP}/>` : "";
			return dayTile(x, y, goals, (goal) => goal.days[day]) + outline;
		});
		// A column is labelled when a month starts in it, so labels never collide
		const label = Number(monday.slice(8)) <= 7 ? text(x, GRID.top - 9, 14, formatDay(monday, { month: "short" }, "en-US"), { bold: true }) : "";
		return label + days.join("");
	});
	return [...weekdays, ...weeks].join("");
}

// DejaVu Sans Bold advances, close enough to fit a short name
const advance = (char: string) => (/[iljtfrI .,'!-]/.test(char) ? 0.42 : /[mwMW@]/.test(char) ? 1.05 : 0.71);

/** Shrinks a name to fit, then cuts it. */
function fitName(name: string, maxWidth: number) {
	const chars = [...stripEmoji(name)];
	const width = (size: number) => chars.reduce((sum, char) => sum + advance(char) * size, 0);
	const size = [16, 15, 14, 13].find((candidate) => width(candidate) <= maxWidth) ?? 13;
	if (width(size) <= maxWidth) return { size, name: escapeXml(chars.join("")) };
	while (width(size) > maxWidth - size) chars.pop();
	return { size, name: `${escapeXml(chars.join("").trim())}…` };
}

function legend(goals: Goal[], today: string) {
	if (goals.length === 0) return text(GRID.left, LEGEND_TOP + 18, 16, "Add your goals in Framik to track them here", { bold: true });

	const monday = startOfWeek(today);
	const width = (WEEKS * PITCH) / Math.max(3, goals.length);
	return goals
		.map((goal, index) => {
			const x = GRID.left + index * width;
			const { size, name } = fitName(goal.name, width - TILE - 18);
			const count = Object.entries(goal.days).filter(([day, done]) => done && day >= monday && day <= today).length;
			return [
				dayTile(x, LEGEND_TOP, goals, ({ id }) => (id === goal.id ? true : undefined)),
				text(x + TILE + 9, LEGEND_TOP + 11, size, name, { bold: true }),
				text(x + TILE + 9, LEGEND_TOP + 27, 13, `${count}/7 this week`),
			].join("");
		})
		.join("");
}

export const forecastDay = (forecast: Forecast) => forecast.current.time.slice(0, 10);

export function renderMyDaySvg(config: MyDayConfig, forecast: Forecast, goals: Goal[]): string {
	const today = forecastDay(forecast);
	return svgDocument([iconDefs(), PATTERNS, dateAndTemperature(config, forecast), forecastChart(config, forecast), calendar(goals, today), legend(goals, today)].join(""));
}
