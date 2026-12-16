import { applyDitheringNode, toMeasuredColorsNode } from "@framik/shared/node";
import { getLogger } from "@logtape/logtape";
import { Elysia } from "elysia";
import { placeConfigSchema } from "#lib/api/routes/weather.ts";
import { auth } from "#lib/auth.ts";
import { renderMyDayImage } from "#lib/server/frame-schedule.ts";

const logger = getLogger(["@framik", "api", "my-day"]);

export const myDayConfigSchema = placeConfigSchema;

export const myDayRoutes = new Elysia({ prefix: "/my-day" }).get(
	"/preview",
	async ({ request, query, status }) => {
		const session = await auth.api.getSession({ headers: request.headers });
		if (!session) return status("Unauthorized");

		try {
			const dithered = await applyDitheringNode(await renderMyDayImage(query, session.user.id));
			return `data:image/png;base64,${await toMeasuredColorsNode(dithered)}`;
		} catch (error) {
			logger.warn`My day preview failed: ${error}`;
			return status("Bad Gateway", "Could not load the forecast");
		}
	},
	{ query: myDayConfigSchema },
);
