import type { FetchQueryOptions } from "@tanstack/svelte-query";
import type { MyDayConfig } from "#lib/my-day.ts";
import { getErrorMessage, getFetcher } from "./index.ts";

export function getMyDayPreviewQueryOptions(config: MyDayConfig, fetch?: typeof globalThis.fetch) {
	return {
		queryKey: ["my-day", "preview", config],
		queryFn: async () => {
			const { data, error } = await getFetcher(fetch)("/api/my-day/preview", { method: "GET", query: config });
			if (error) throw new Error(getErrorMessage(error));
			return data;
		},
	} satisfies FetchQueryOptions;
}
