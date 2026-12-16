// Days are "YYYY-MM-DD" strings handled as UTC, so no time zone or DST ever shifts them
const DAY_MS = 24 * 60 * 60 * 1000;

const utc = (day: string) => new Date(`${day}T00:00:00Z`);

export const addDays = (day: string, count: number) => new Date(utc(day).getTime() + count * DAY_MS).toISOString().slice(0, 10);

export const startOfWeek = (day: string) => addDays(day, -((utc(day).getUTCDay() + 6) % 7));

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions, locale = "en-GB") => utc(day).toLocaleDateString(locale, { ...options, timeZone: "UTC" });

/** Today in the browser's or server's own time zone. */
export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
