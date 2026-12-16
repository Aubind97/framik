import { toMeasuredColorsNode } from "@framik/shared/node";
import { getLogger } from "@logtape/logtape";
import { and, eq, lte } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { clearDaemon, pushImageToDaemon, refreshDaemon } from "#lib/server/daemon.ts";
import { frameSchedule } from "#lib/server/db/frame-schedule.schema.ts";
import { db } from "#lib/server/db/index.ts";
import { frameQueue } from "#lib/server/frame-queue.ts";

const logger = getLogger(["@framik", "api", "daemon"]);

export const daemonRoutes = new Elysia({ prefix: "/daemon" })
	.get(
		"/status",
		async ({ query }) => {
			const formattedUrl = `${query.daemonUrl}/status`;
			const status = await fetch(formattedUrl, { method: "GET" })
				.then((res) => res.json())
				.catch(() => null);
			return status as { online: boolean; version: string } | null;
		},
		{
			query: t.Object({
				daemonUrl: t.String({ format: "uri" }),
			}),
		},
	)
	.get(
		"/frame/current",
		async ({ query }) => {
			const formattedUrl = `${query.daemonUrl}/frame/current`;
			const base64Img = await fetch(formattedUrl, { method: "GET" })
				.then((res) => (res.ok ? res.text() : null))
				.catch(() => null);

			return base64Img ? `data:image/png;base64,${await toMeasuredColorsNode(base64Img)}` : null;
		},
		{
			query: t.Object({
				daemonUrl: t.String({ format: "uri" }),
			}),
		},
	)
	.post(
		"/frame/push",
		async ({ body, status }) => {
			const { daemonUrl, frameId, image } = body;
			const requestedAt = new Date();
			try {
				await frameQueue.push(daemonUrl, async () => {
					await pushImageToDaemon(daemonUrl, image);
					// A manual push replaces whatever widget the frame was scheduled with, unless it was scheduled again since
					if (frameId) await db.delete(frameSchedule).where(and(eq(frameSchedule.frameId, frameId), lte(frameSchedule.updatedAt, requestedAt)));
				});
			} catch (error) {
				logger.error`Image push error: ${error}`;
				return status("Bad Gateway", "Could not update the frame");
			}
		},
		{
			body: t.Object({
				daemonUrl: t.String({ format: "uri" }),
				frameId: t.Optional(t.String()),
				image: t.String(),
				options: t.Optional(
					t.Object({
						gamma: t.Number({ default: 1 }),
						algorithm: t.Enum({ atkinson: "atkinson", "floyd-steinberg": "floyd-steinberg", sierra: "sierra", "sierra-two-row": "sierra-two-row" }, { default: "sierra" }),
					}),
				),
			}),
		},
	)
	.post(
		"/frame/refresh",
		async ({ body, status }) => {
			try {
				await frameQueue.push(body.daemonUrl, () => refreshDaemon(body.daemonUrl), { priority: "redraw" });
			} catch (error) {
				logger.error`Frame refresh error: ${error}`;
				return status("Bad Gateway", "Could not refresh the frame");
			}
		},
		{
			body: t.Object({
				daemonUrl: t.String({ format: "uri" }),
			}),
		},
	)
	.post(
		"/frame/clear",
		async ({ body, status }) => {
			try {
				await frameQueue.push(body.daemonUrl, () => clearDaemon(body.daemonUrl));
			} catch (error) {
				logger.error`Frame clear error: ${error}`;
				return status("Bad Gateway", "Could not clear the frame");
			}
		},
		{
			body: t.Object({
				daemonUrl: t.String({ format: "uri" }),
			}),
		},
	);
