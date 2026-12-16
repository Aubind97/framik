import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { WeatherLocation } from "#lib/weather.ts";
import { organization } from "./auth.schema.ts";

export const frame = sqliteTable("frame", {
	id: text("id").primaryKey(),
	organizationId: text("organization_id")
		.notNull()
		.references(() => organization.id, { onDelete: "cascade" }),
	name: text("name").notNull(),
	apiUrl: text("apiUrl").notNull(),
	// Shared by every widget showing the weather on this frame
	location: text("location", { mode: "json" }).$type<WeatherLocation>(),
	createdAt: integer("created_at", { mode: "timestamp" })
		.$defaultFn(() => /* @__PURE__ */ new Date())
		.notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp" })
		.$defaultFn(() => /* @__PURE__ */ new Date())
		.notNull(),
});
