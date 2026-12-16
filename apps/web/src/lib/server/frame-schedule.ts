import { getLogger } from "@logtape/logtape";
import { and, eq } from "drizzle-orm";
import type { GithubConfig } from "#lib/github.ts";
import { GOALS_SETTLE_MS, type MyDayConfig } from "#lib/my-day.ts";
import type { PresidentialConfig } from "#lib/presidential.ts";
import { isScheduleDue, type ScheduledWidget, scheduleRefresh } from "#lib/schedule.ts";
import { pushImageToDaemon } from "#lib/server/daemon.ts";
import { frame } from "#lib/server/db/frame.schema.ts";
import { frameSchedule } from "#lib/server/db/frame-schedule.schema.ts";
import { db } from "#lib/server/db/index.ts";
import { frameQueue, type QueueOptions } from "#lib/server/frame-queue.ts";
import { fetchContributions, fetchUserAvatar, renderContributionsSvg } from "#lib/server/github.ts";
import { getGithubIntegration } from "#lib/server/github-integration.ts";
import { fetchReleases, renderReleasesSvg } from "#lib/server/github-releases.ts";
import { fetchRepositoryActivity, renderRepositorySvg } from "#lib/server/github-repository.ts";
import { listGoals } from "#lib/server/goals.ts";
import { calendarStart, forecastDay, renderMyDaySvg } from "#lib/server/my-day.ts";
import { fetchPollPage, renderRankingSvg, renderTrendSvg, summarizePolls, summarizeTrend, withLeaderPhotos } from "#lib/server/presidential.ts";
import { fetchForecast, renderWeatherSvg } from "#lib/server/weather.ts";
import type { WeatherConfig } from "#lib/weather.ts";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

const logger = getLogger(["@framik", "server", "frame-schedule"]);

async function renderGithubSvg(config: GithubConfig, userId: string): Promise<string> {
	if (config.mode === "contributions") {
		const [days, avatar] = await Promise.all([fetchContributions(config.username), config.icon === "avatar" ? fetchUserAvatar(config.username) : null]);
		return renderContributionsSvg(config.username, days, avatar);
	}

	const integration = await getGithubIntegration(userId);
	if (!integration) throw new Error("Add a GitHub token in your account settings to use this mode");
	if (config.mode === "repository") return renderRepositorySvg(await fetchRepositoryActivity(integration.token, config));
	return renderReleasesSvg(await fetchReleases(integration.token));
}

const toBase64 = (svg: string) => Buffer.from(svg).toString("base64");

export async function renderGithubImage(config: GithubConfig, userId: string): Promise<string> {
	return toBase64(await renderGithubSvg(config, userId));
}

export async function renderPresidentialImage(config: PresidentialConfig): Promise<string> {
	const { candidates, polls } = await fetchPollPage();
	if (config.mode === "trend") return toBase64(renderTrendSvg(summarizeTrend(candidates, polls)));
	return toBase64(renderRankingSvg(await withLeaderPhotos(summarizePolls(candidates, polls))));
}

export async function renderWeatherImage(config: WeatherConfig): Promise<string> {
	return toBase64(renderWeatherSvg(config, await fetchForecast(config)));
}

export async function renderMyDayImage(config: MyDayConfig, userId: string): Promise<string> {
	const forecast = await fetchForecast(config);
	const today = forecastDay(forecast);
	return toBase64(renderMyDaySvg(config, forecast, await listGoals(userId, calendarStart(today), today)));
}

function renderScheduledImage(schedule: ScheduledWidget, userId: string) {
	switch (schedule.widget) {
		case "github":
			return renderGithubImage(schedule.config, userId);
		case "presidential_2027":
			return renderPresidentialImage(schedule.config);
		case "weather":
			return renderWeatherImage(schedule.config);
		case "my_day":
			return renderMyDayImage(schedule.config, userId);
	}
}

async function runFrameSchedule(frameId: string) {
	const [row] = await db
		.select({ apiUrl: frame.apiUrl, widget: frameSchedule.widget, config: frameSchedule.config, userId: frameSchedule.userId })
		.from(frameSchedule)
		.innerJoin(frame, eq(frame.id, frameSchedule.frameId))
		.where(eq(frameSchedule.frameId, frameId));
	if (!row) return;

	await pushImageToDaemon(row.apiUrl, await renderScheduledImage({ widget: row.widget, config: row.config } as ScheduledWidget, row.userId));
	await db.update(frameSchedule).set({ lastPushedAt: new Date() }).where(eq(frameSchedule.frameId, frameId));
	logger.info`Scheduled push to frame ${frameId} done`;
}

/** Queues a push of the frame's widget, rendered when its turn comes so it always shows the latest data. */
export function queueFrameSchedule(frameId: string, frameUrl: string, options?: QueueOptions) {
	return frameQueue.push(frameUrl, () => runFrameSchedule(frameId), options);
}

/** Updates the frames showing the user's goals, once the changes settle. */
export async function queueGoalFrames(userId: string) {
	const showsGoals = and(eq(frameSchedule.userId, userId), eq(frameSchedule.widget, "my_day"));
	const frames = await db.select({ id: frame.id, url: frame.apiUrl }).from(frameSchedule).innerJoin(frame, eq(frame.id, frameSchedule.frameId)).where(showsGoals);
	if (frames.length === 0) return;

	// Due again: if the server stops before the queue runs, the scheduler still sends the change
	await db.update(frameSchedule).set({ lastPushedAt: null }).where(showsGoals);
	for (const { id, url } of frames) {
		queueFrameSchedule(id, url, { priority: "automatic", settleMs: GOALS_SETTLE_MS }).catch((error) => logger.error`Goal update of frame ${id} failed: ${error}`);
	}
}

async function runDueSchedules() {
	const schedules = await db
		.select({ frameId: frameSchedule.frameId, frameUrl: frame.apiUrl, widget: frameSchedule.widget, config: frameSchedule.config, lastPushedAt: frameSchedule.lastPushedAt })
		.from(frameSchedule)
		.innerJoin(frame, eq(frame.id, frameSchedule.frameId));

	for (const { frameId, frameUrl, widget, config, lastPushedAt } of schedules) {
		if (!isScheduleDue(scheduleRefresh({ widget, config } as ScheduledWidget), lastPushedAt)) continue;
		// The update in progress or waiting already brings the latest data
		if (frameQueue.isPending(frameUrl)) continue;
		queueFrameSchedule(frameId, frameUrl, { priority: "automatic" }).catch((error) => logger.error`Scheduled push to frame ${frameId} failed: ${error}`);
	}
}

export function startFrameScheduler() {
	// Dev HMR re-runs the server init; one timer is enough
	const scope = globalThis as { framikScheduler?: ReturnType<typeof setInterval> };
	if (scope.framikScheduler) return;

	scope.framikScheduler = setInterval(() => runDueSchedules().catch((error) => logger.error`Schedule check failed: ${error}`), CHECK_INTERVAL_MS);
	runDueSchedules().catch((error) => logger.error`Schedule check failed: ${error}`);
}
