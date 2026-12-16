import { addDays, formatDay, startOfWeek } from "#lib/dates.ts";
import { GOAL_COLOR_NAMES, GOAL_COLORS, type Goal, type GoalColor } from "#lib/goals.ts";
import type { MyDayConfig } from "#lib/my-day.ts";
import { escapeXml, INK, MONO_FONT, stripEmoji, svgDocument } from "#lib/server/svg.ts";
import { type Forecast, ICON_SIZES, iconDefs, nextHours, weatherIcon } from "#lib/server/weather.ts";

const SANS = "DejaVu Sans";
const WEEKS = 24;
const PITCH = 30;
const CORNER = 12;
// Two corners and the pixel between them
const TILE = CORNER * 2 + 1;
// The weekday letters and the grid are centred together; the header follows their edges
const MARGIN = 30;
const GRID = { left: 54, top: 256 };
const RIGHT = GRID.left + (WEEKS - 1) * PITCH + TILE;
// Below this the chance of rain is noise
const MIN_RAIN = 10;

const CRISP = `shape-rendering="crispEdges"`;

type TextOptions = { bold?: boolean; anchor?: "middle" | "end"; color?: string };
const text = (x: number, y: number, size: number, content: string, { bold, anchor, color }: TextOptions = {}) =>
	`<text x="${x}" y="${y}" font-family="${SANS}" font-size="${size}"${bold ? ` font-weight="bold"` : ""}${anchor ? ` text-anchor="${anchor}"` : ""}${color ? ` fill="${color}"` : ""}>${content}</text>`;
const rect = (x: number, y: number, width: number, height: number, fill: string) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" ${CRISP}/>`;
/** Corners are cut pixel by pixel on white, `cuts` wide from the outer row inwards: antialiased ones dither into speckles. */
const roundedRect = (x: number, y: number, width: number, height: number, fill: string, cuts: number[]) => rect(x, y, width, height, fill) + cutCorners(x, y, width, height, cuts);
const cutCorners = (x: number, y: number, width: number, height: number, cuts: number[]) =>
	cuts.flatMap((cut, row) => [y + row, y + height - 1 - row].flatMap((line) => [rect(x, line, cut, 1, INK.white), rect(x + width - cut, line, cut, 1, INK.white)])).join("");
const degrees = (value: number) => `${Math.round(value) || 0}°`;

const pixel = (x: number, y: number, ink: string) => rect(x, y, 1, 1, ink);
const PATTERNS = [
	"<defs>",
	...GOAL_COLOR_NAMES.map((name) => {
		const [first, second] = GOAL_COLORS[name].inks;
		return `<pattern id="goal-${name}" width="2" height="2" patternUnits="userSpaceOnUse">${pixel(0, 0, first)}${pixel(1, 1, first)}${pixel(1, 0, second)}${pixel(0, 1, second)}</pattern>`;
	}),
	`<pattern id="empty-day" width="4" height="4" patternUnits="userSpaceOnUse">${pixel(0, 0, INK.black)}${pixel(2, 2, INK.black)}</pattern>`,
	// Denser, so a square this small keeps its rounded shape
	`<pattern id="empty-square" width="2" height="2" patternUnits="userSpaceOnUse">${pixel(0, 0, INK.black)}</pattern>`,
	`<pattern id="outline" width="2" height="2" patternUnits="userSpaceOnUse">${pixel(0, 0, INK.black)}${pixel(1, 1, INK.black)}</pattern>`,
	"</defs>",
].join("");

const goalFill = (color: GoalColor) => {
	const [first, second] = GOAL_COLORS[color].inks;
	return first === second ? first : `url(#goal-${color})`;
};

// DejaVu Sans Bold advances, close enough to fit short texts
const advance = (char: string) => (char === "°" ? 0.5 : /[iljtfrI .,'!/-]/.test(char) ? 0.42 : /[mwMW@]/.test(char) ? 1.05 : 0.71);
const boldWidth = (content: string, size: number) => [...content].reduce((sum, char) => sum + advance(char) * size, 0);

/** The highest chance of rain from now to midnight. */
function rainChance(forecast: Forecast) {
	const { times, rain } = nextHours(forecast, 23);
	const today = forecastDay(forecast);
	return Math.max(0, ...rain.filter((_, index) => times[index].startsWith(today)).map((probability) => probability ?? 0));
}

function rainBadge(chance: number, x: number, y: number) {
	if (chance < MIN_RAIN) return "";
	const label = `${chance}%`;
	return [
		`<rect x="${x}" y="${y}" width="${Math.round(boldWidth(label, 14) + 38)}" height="26" rx="13" fill="${INK.blue}"/>`,
		`<path d="M${x + 15} ${y + 5} q2 4 4 6 a5.6 5.6 0 1 1 -8 0 q2 -2 4 -6 Z" fill="${INK.white}"/>`,
		text(x + 26, y + 18, 14, label, { bold: true, color: INK.white }),
	].join("");
}

function dateAndWeather(config: MyDayConfig, forecast: Forecast) {
	const { current, daily } = forecast;
	const locale = config.unit === "fahrenheit" ? "en-US" : "en-GB";
	const day = forecastDay(forecast);
	const weekday = formatDay(day, { weekday: "long" }, locale).toUpperCase();
	// 12px DejaVu Sans Mono advances 7.2px, plus 2px of letter spacing
	const weekdayWidth = Math.round(weekday.length * 9.2 + 39);

	const temperature = degrees(current.temperature_2m);
	const size = Math.min(76, Math.floor(125 / boldWidth(temperature, 1)));
	const iconX = MARGIN + boldWidth(temperature, size) + 8;
	const [low, high] = [degrees(daily.temperature_2m_min[0]), degrees(daily.temperature_2m_max[0])];
	const rangeWidth = Math.round(boldWidth(`${low} / ${high}`, 14) + 24);

	return [
		`<rect x="${MARGIN}" y="17" width="${weekdayWidth}" height="26" rx="13" fill="${INK.yellow}" stroke="${INK.black}" stroke-width="2"/>`,
		`<text x="${MARGIN + 20}" y="35" font-family="${MONO_FONT}" font-size="12" font-weight="bold" letter-spacing="2">${weekday}</text>`,
		text(MARGIN, 70, 25, formatDay(day, { day: "numeric", month: "long" }, locale), { bold: true }),
		text(MARGIN - 3, 150, size, temperature, { bold: true }),
		weatherIcon(current.weather_code, current.is_day === 1, iconX, 75, ICON_SIZES.compact),
		`<rect x="${MARGIN}" y="173" width="${rangeWidth}" height="24" rx="12" fill="${INK.white}" stroke="${INK.black}" stroke-width="2"/>`,
		text(MARGIN + rangeWidth / 2, 190, 14, `<tspan fill="${INK.blue}">${low}</tspan> / <tspan fill="${INK.red}">${high}</tspan>`, { bold: true, anchor: "middle" }),
		rainBadge(rainChance(forecast), MARGIN + rangeWidth + 9, 172),
	].join("");
}

type Size = { width: number; height: number };

/** Where each goal sits in a day made of four `corner`s: the whole day, halves, or corners. */
function goalArea(index: number, count: number, corner: Size, gap: number) {
	const whole = { width: corner.width * 2 + gap, height: corner.height * 2 + gap };
	if (count === 1) return { x: 0, y: 0, ...whole };
	if (count === 2) return { x: index * (corner.width + gap), y: 0, width: corner.width, height: whole.height };
	return { x: (index % 2) * (corner.width + gap), y: Math.floor(index / 2) * (corner.height + gap), ...corner };
}

/**
 * A rounded tile: the goal's colour when reached, white when explicitly not, dots while unknown.
 * Once every goal is answered, a faint outline keeps a white day visible on the white screen.
 */
function dayTile(x: number, y: number, goals: Goal[], answer: (goal: Goal) => boolean | undefined) {
	const answers = goals.map(answer);
	const known = answers.length > 0 && !answers.includes(undefined);
	const areas = answers.map((done, index) => {
		const area = goalArea(index, goals.length, { width: CORNER, height: CORNER }, 1);
		if (done) return rect(x + area.x, y + area.y, area.width, area.height, goalFill(goals[index].color));
		return done === false && !known ? rect(x + area.x, y + area.y, area.width, area.height, INK.white) : "";
	});
	const background = known ? rect(x, y, TILE, TILE, "url(#outline)") + rect(x + 1, y + 1, TILE - 2, TILE - 2, INK.white) : rect(x, y, TILE, TILE, "url(#empty-day)");
	return [background, ...areas, cutCorners(x, y, TILE, TILE, [3, 1, 1])].join("");
}

export const calendarStart = (today: string) => addDays(startOfWeek(today), -(WEEKS - 1) * 7);

function calendar(goals: Goal[], today: string) {
	const start = calendarStart(today);
	const weekdays = ["M", "T", "W", "T", "F", "S", "S"].map((name, row) => text(MARGIN + 7, GRID.top + row * PITCH + 17, 13, name, { bold: true, anchor: "middle" }));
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

/** Shrinks a name to fit, then cuts it. */
function fitName(name: string, maxWidth: number) {
	const chars = [...stripEmoji(name)];
	const width = (size: number) => boldWidth(chars.join(""), size);
	const size = [16, 15, 14, 13].find((candidate) => width(candidate) <= maxWidth) ?? 13;
	if (width(size) <= maxWidth) return { size, name: escapeXml(chars.join("")) };
	while (width(size) > maxWidth - size) chars.pop();
	return { size, name: `${escapeXml(chars.join("").trim())}…` };
}

const whiteInside = (x: number, y: number, size: number) =>
	rect(x + 3, y + 1, size - 6, size - 2, INK.white) + rect(x + 1, y + 3, size - 2, size - 6, INK.white) + rect(x + 2, y + 2, size - 4, size - 4, INK.white);

/** Today's tile zoomed in. It names the goals, so it doubles as the calendar's legend. */
function todayTile(goals: Goal[], today: string) {
	const gap = 4;
	const corner = { width: 192, height: 88 };
	const { width, height } = goalArea(0, 1, corner, gap);
	const left = RIGHT - width;
	const top = 18;
	// Half-pixel offsets put both edges of the 3px stroke on whole pixels
	const outline = `<rect x="${left - 1.5}" y="${top - 1.5}" width="${width + 3}" height="${height + 3}" rx="23.5" fill="none" stroke="${INK.black}" stroke-width="3"/>`;
	if (goals.length === 0) {
		return (
			outline +
			text(left + width / 2, top + 84, 16, "Add your goals in Framik", { bold: true, anchor: "middle" }) +
			text(left + width / 2, top + 108, 13, "to track them here", { anchor: "middle" })
		);
	}

	const monday = startOfWeek(today);
	const label = { inset: 14, height: 70 };
	const bar = { inset: 4, top: 9, width: 6, height: 53 };
	// Odd size and even pitch: the dots fall the same way in every square
	const square = { size: 15, pitch: 20 };
	const areas = goals.map((goal, index) => {
		const area = goalArea(index, goals.length, corner, gap);
		const done = goal.days[today];
		const [x, y] = [left + area.x + label.inset, top + area.y + (area.height - label.height) / 2];
		const labelWidth = area.width - 2 * label.inset;
		const { size, name } = fitName(goal.name, labelWidth - 22);
		const week = Array.from({ length: 7 }, (_, weekday) => {
			const day = addDays(monday, weekday);
			return day <= today ? goal.days[day] : undefined;
		});
		const squares = week.map((reached, weekday) => {
			const squareX = x + 15 + weekday * square.pitch;
			const squareY = y + 47;
			const fill = reached === undefined ? "url(#empty-square)" : reached ? goalFill(goal.color) : INK.black;
			const tile = roundedRect(squareX, squareY, square.size, square.size, fill, [3, 1, 1]);
			// Black showing around a smaller white square is the outline of a day not done
			return reached === false ? tile + whiteInside(squareX, squareY, square.size) : tile;
		});
		return [
			rect(left + area.x, top + area.y, area.width, area.height, done ? goalFill(goal.color) : done === false ? INK.white : "url(#empty-day)"),
			`<rect x="${x}" y="${y}" width="${labelWidth}" height="${label.height}" rx="12" fill="${INK.white}"/>`,
			done ? "" : roundedRect(x + bar.inset, y + bar.top, bar.width, bar.height, goalFill(goal.color), [2, 1]),
			text(x + 15, y + 21, size, name, { bold: true }),
			text(x + 15, y + 39, 13, `${week.filter(Boolean).length}/7 this week`),
			...squares,
		].join("");
	});
	return [
		`<clipPath id="today"><rect x="${left}" y="${top}" width="${width}" height="${height}" rx="22"/></clipPath>`,
		`<g clip-path="url(#today)">${goals.length === 3 ? rect(left + corner.width + gap, top + corner.height + gap, corner.width, corner.height, "url(#empty-day)") : ""}${areas.join("")}</g>`,
		outline,
	].join("");
}

export const forecastDay = (forecast: Forecast) => forecast.current.time.slice(0, 10);

export function renderMyDaySvg(config: MyDayConfig, forecast: Forecast, goals: Goal[]): string {
	const today = forecastDay(forecast);
	return svgDocument([iconDefs(), PATTERNS, dateAndWeather(config, forecast), todayTile(goals, today), calendar(goals, today)].join(""));
}
