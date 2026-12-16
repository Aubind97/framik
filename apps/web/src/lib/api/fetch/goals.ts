import type { FetchQueryOptions } from "@tanstack/svelte-query";
import type { GoalColor } from "#lib/goals.ts";
import { getErrorMessage, getFetcher } from "./index.ts";

export function getGoalsQueryOptions(params: { from: string; to: string }, fetch?: typeof globalThis.fetch) {
	return {
		queryKey: ["goals", params.from, params.to],
		queryFn: async () => {
			const { data, error } = await getFetcher(fetch)("/api/goals", { method: "GET", query: params });
			if (error) throw new Error(getErrorMessage(error));
			return data;
		},
	} satisfies FetchQueryOptions;
}

export function createGoal(body: { name: string; color: GoalColor }, fetch?: typeof globalThis.fetch) {
	return getFetcher(fetch)("/api/goals", { method: "POST", body });
}

export function updateGoal(id: string, body: { name: string; color: GoalColor }, fetch?: typeof globalThis.fetch) {
	return getFetcher(fetch)("/api/goals/:id", { method: "POST", params: { id }, body });
}

export function deleteGoal(id: string, fetch?: typeof globalThis.fetch) {
	return getFetcher(fetch)("/api/goals/:id", { method: "DELETE", params: { id } });
}

export function markGoal(id: string, body: { day: string; done: boolean | null }, fetch?: typeof globalThis.fetch) {
	return getFetcher(fetch)("/api/goals/:id/days", { method: "POST", params: { id }, body });
}

export function closeGoalsDay(body: { day: string }, fetch?: typeof globalThis.fetch) {
	return getFetcher(fetch)("/api/goals/close-day", { method: "POST", body });
}
