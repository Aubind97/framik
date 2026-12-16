import { Elysia, t } from "elysia";
import { auth } from "#lib/auth.ts";
import { GOAL_COLOR_NAMES, GOAL_NAME_MAX_LENGTH, MAX_GOALS } from "#lib/goals.ts";
import { queueGoalFrames } from "#lib/server/frame-schedule.ts";
import { closeDay, createGoal, deleteGoal, listGoals, markGoal, ownsGoal, updateGoal } from "#lib/server/goals.ts";

const daySchema = t.String({ format: "date" });
const goalSchema = t.Object({
	name: t.String({ minLength: 1, maxLength: GOAL_NAME_MAX_LENGTH, pattern: "\\S" }),
	color: t.UnionEnum(GOAL_COLOR_NAMES),
});

export const goalRoutes = new Elysia({ prefix: "/goals" })
	.resolve(async ({ request, status }) => {
		const session = await auth.api.getSession({ headers: request.headers });
		if (!session) return status("Unauthorized");
		return { userId: session.user.id };
	})
	.get("", ({ userId, query }) => listGoals(userId, query.from, query.to), { query: t.Object({ from: daySchema, to: daySchema }) })
	.post(
		"",
		async ({ userId, body, status }) => {
			if (!(await createGoal(userId, { ...body, name: body.name.trim() }))) return status("Conflict", `You can track ${MAX_GOALS} goals at most`);
			await queueGoalFrames(userId);
		},
		{ body: goalSchema },
	)
	.post(
		"/close-day",
		async ({ userId, body }) => {
			await closeDay(userId, body.day);
			await queueGoalFrames(userId);
		},
		{ body: t.Object({ day: daySchema }) },
	)
	.post(
		"/:id",
		async ({ userId, params, body, status }) => {
			if (!(await ownsGoal(userId, params.id))) return status("Not Found");
			await updateGoal(params.id, { ...body, name: body.name.trim() });
			await queueGoalFrames(userId);
		},
		{ params: t.Object({ id: t.String() }), body: goalSchema },
	)
	.delete(
		"/:id",
		async ({ userId, params, status }) => {
			if (!(await ownsGoal(userId, params.id))) return status("Not Found");
			await deleteGoal(params.id);
			await queueGoalFrames(userId);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.post(
		"/:id/days",
		async ({ userId, params, body, status }) => {
			if (!(await ownsGoal(userId, params.id))) return status("Not Found");
			await markGoal(params.id, body.day, body.done);
			await queueGoalFrames(userId);
		},
		{ params: t.Object({ id: t.String() }), body: t.Object({ day: daySchema, done: t.Nullable(t.Boolean()) }) },
	);
