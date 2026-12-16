import { Elysia } from "elysia";
import { daemonRoutes } from "#lib/api/routes/daemon.ts";
import { frameRoutes } from "#lib/api/routes/frame.ts";
import { githubRoutes } from "#lib/api/routes/github.ts";
import { goalRoutes } from "#lib/api/routes/goals.ts";
import { immichRoutes } from "#lib/api/routes/immich.ts";
import { myDayRoutes } from "#lib/api/routes/my-day.ts";
import { presidentialRoutes } from "#lib/api/routes/presidential.ts";
import { weatherRoutes } from "#lib/api/routes/weather.ts";

const app = new Elysia({ prefix: "/api" })
	.use(frameRoutes)
	.use(daemonRoutes)
	.use(immichRoutes)
	.use(githubRoutes)
	.use(presidentialRoutes)
	.use(weatherRoutes)
	.use(goalRoutes)
	.use(myDayRoutes);

type RequestHandler = (v: { request: Request }) => Response | Promise<Response>;

export const GET: RequestHandler = ({ request }) => app.handle(request);
export const POST: RequestHandler = ({ request }) => app.handle(request);
export const DELETE: RequestHandler = ({ request }) => app.handle(request);

export type InternalAPI = typeof app;
