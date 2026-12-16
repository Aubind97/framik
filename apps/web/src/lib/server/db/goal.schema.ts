import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { GOAL_COLOR_NAMES } from "#lib/goals.ts";
import { user } from "./auth.schema.ts";

export const goal = sqliteTable(
	"goal",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		color: text("color", { enum: GOAL_COLOR_NAMES }).notNull(),
		position: integer("position").notNull(),
		createdAt: integer("created_at", { mode: "timestamp" })
			.$defaultFn(() => /* @__PURE__ */ new Date())
			.notNull(),
		updatedAt: integer("updated_at", { mode: "timestamp" })
			.$defaultFn(() => /* @__PURE__ */ new Date())
			.notNull(),
	},
	(table) => [index("goal_user_id_idx").on(table.userId)],
);

// No row means the day is unknown, which is not the same as a goal not reached
export const goalDay = sqliteTable(
	"goal_day",
	{
		goalId: text("goal_id")
			.notNull()
			.references(() => goal.id, { onDelete: "cascade" }),
		day: text("day").notNull(),
		done: integer("done", { mode: "boolean" }).notNull(),
	},
	(table) => [primaryKey({ columns: [table.goalId, table.day] })],
);
