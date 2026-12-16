import { randomUUID } from "node:crypto";
import { getLogger } from "@logtape/logtape";
import { and, desc, eq } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { githubConfigSchema } from "#lib/api/routes/github.ts";
import { myDayConfigSchema } from "#lib/api/routes/my-day.ts";
import { presidentialConfigSchema } from "#lib/api/routes/presidential.ts";
import { locationSchema, weatherConfigSchema } from "#lib/api/routes/weather.ts";
import { auth } from "#lib/auth.ts";
import { validateGithubConfig } from "#lib/github.ts";
import { frame } from "#lib/server/db/frame.schema.ts";
import { frameSchedule } from "#lib/server/db/frame-schedule.schema.ts";
import { db } from "#lib/server/db/index.ts";
import { queueFrameSchedule } from "#lib/server/frame-schedule.ts";
import { locationOf } from "#lib/weather.ts";

const logger = getLogger(["@framik", "api", "frames"]);

/** The signed-in user's id and the frame's address when the frame belongs to their active organization. */
async function getOwnedFrame(headers: Headers, frameId: string) {
	const session = await auth.api.getSession({ headers });
	const organizationId = session?.session.activeOrganizationId;
	if (!organizationId) return null;

	const [row] = await db
		.select({ apiUrl: frame.apiUrl })
		.from(frame)
		.where(and(eq(frame.id, frameId), eq(frame.organizationId, organizationId)));
	return row ? { userId: session.user.id, apiUrl: row.apiUrl } : null;
}

export const frameRoutes = new Elysia({ prefix: "/frames" })
	.get(
		"",
		({ query }) => {
			return db.select().from(frame).where(eq(frame.organizationId, query.organizationId)).orderBy(desc(frame.updatedAt));
		},
		{
			query: t.Object({
				organizationId: t.String(),
			}),
		},
	)
	.post(
		"",
		async ({ body }) => {
			const id = randomUUID();
			const frameData = { id, apiUrl: body.apiUrl, name: body.name, organizationId: body.organizationId };
			await db.insert(frame).values(frameData).execute();

			logger.info`Frame created ${frameData}`;
		},
		{
			body: t.Object({
				name: t.String(),
				apiUrl: t.String(),
				organizationId: t.String(),
			}),
		},
	)
	.delete(
		"/:id",
		async ({ params, request, status }) => {
			const session = await auth.api.getSession({ headers: request.headers });
			const organizationId = session?.session.activeOrganizationId;
			if (!organizationId) {
				return status("Unauthorized");
			}

			const deleted = await db
				.delete(frame)
				.where(and(eq(frame.id, params.id), eq(frame.organizationId, organizationId)))
				.returning({ id: frame.id });
			if (deleted.length === 0) {
				return status("Not Found");
			}

			logger.info`Frame deleted ${params.id}`;
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.post(
		"/:id/location",
		async ({ params, body, request, status }) => {
			if (!(await getOwnedFrame(request.headers, params.id))) return status("Not Found");
			await db.update(frame).set({ location: body }).where(eq(frame.id, params.id));
		},
		{ params: t.Object({ id: t.String() }), body: locationSchema },
	)
	.get(
		"/:id/schedule",
		async ({ params, request, status }) => {
			if (!(await getOwnedFrame(request.headers, params.id))) return status("Not Found");

			const [schedule] = await db.select().from(frameSchedule).where(eq(frameSchedule.frameId, params.id));
			return schedule ?? null;
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.post(
		"/:id/schedule",
		async ({ params, body, request, status }) => {
			const owned = await getOwnedFrame(request.headers, params.id);
			if (!owned) return status("Not Found");
			const invalid = body.widget === "github" ? validateGithubConfig(body.config) : null;
			if (invalid) return status("Bad Request", invalid);

			const values = { userId: owned.userId, widget: body.widget, config: body.config, lastPushedAt: null, updatedAt: new Date() };
			await db
				.insert(frameSchedule)
				.values({ frameId: params.id, ...values })
				.onConflictDoUpdate({ target: frameSchedule.frameId, set: values });
			const location = locationOf(body.config);
			if (location) await db.update(frame).set({ location }).where(eq(frame.id, params.id));
			logger.info`Frame ${params.id} scheduled with ${body.widget}`;

			try {
				await queueFrameSchedule(params.id, owned.apiUrl);
			} catch (error) {
				logger.error`First scheduled push to frame ${params.id} failed: ${error}`;
				return status("Bad Gateway", "Schedule saved, but the first push failed. It will be retried shortly.");
			}
		},
		{
			params: t.Object({ id: t.String() }),
			body: t.Union([
				t.Object({ widget: t.Literal("github"), config: githubConfigSchema }),
				t.Object({ widget: t.Literal("presidential_2027"), config: presidentialConfigSchema }),
				t.Object({ widget: t.Literal("weather"), config: weatherConfigSchema }),
				t.Object({ widget: t.Literal("my_day"), config: myDayConfigSchema }),
			]),
		},
	);
