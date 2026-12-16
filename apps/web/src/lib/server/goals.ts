import { randomUUID } from "node:crypto";
import { and, asc, between, eq, inArray } from "drizzle-orm";
import { type Goal, type GoalColor, MAX_GOALS } from "#lib/goals.ts";
import { goal, goalDay } from "#lib/server/db/goal.schema.ts";
import { db } from "#lib/server/db/index.ts";

/** The user's goals with the days answered between `from` and `to`, both included. */
export async function listGoals(userId: string, from: string, to: string): Promise<Goal[]> {
	const goals = await db.select({ id: goal.id, name: goal.name, color: goal.color }).from(goal).where(eq(goal.userId, userId)).orderBy(asc(goal.position));
	if (goals.length === 0) return [];

	const ids = goals.map(({ id }) => id);
	const answers = await db
		.select()
		.from(goalDay)
		.where(and(inArray(goalDay.goalId, ids), between(goalDay.day, from, to)));
	return goals.map((row) => ({ ...row, days: Object.fromEntries(answers.filter(({ goalId }) => goalId === row.id).map(({ day, done }) => [day, done])) }));
}

export async function ownsGoal(userId: string, goalId: string) {
	const [row] = await db
		.select({ id: goal.id })
		.from(goal)
		.where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
	return !!row;
}

/** False when the user already has the maximum number of goals. */
export async function createGoal(userId: string, values: { name: string; color: GoalColor }) {
	const goals = await db.select({ position: goal.position }).from(goal).where(eq(goal.userId, userId));
	if (goals.length >= MAX_GOALS) return false;

	await db.insert(goal).values({ id: randomUUID(), userId, ...values, position: Math.max(-1, ...goals.map(({ position }) => position)) + 1 });
	return true;
}

export async function updateGoal(goalId: string, values: { name: string; color: GoalColor }) {
	await db
		.update(goal)
		.set({ ...values, updatedAt: new Date() })
		.where(eq(goal.id, goalId));
}

export async function deleteGoal(goalId: string) {
	await db.batch([db.delete(goalDay).where(eq(goalDay.goalId, goalId)), db.delete(goal).where(eq(goal.id, goalId))]);
}

/** `null` forgets the answer: the day is unknown again. */
export async function markGoal(goalId: string, day: string, done: boolean | null) {
	if (done === null) await db.delete(goalDay).where(and(eq(goalDay.goalId, goalId), eq(goalDay.day, day)));
	else
		await db
			.insert(goalDay)
			.values({ goalId, day, done })
			.onConflictDoUpdate({ target: [goalDay.goalId, goalDay.day], set: { done } });
}

/** Marks every goal still unknown that day as not reached. */
export async function closeDay(userId: string, day: string) {
	const goals = await db.select({ goalId: goal.id }).from(goal).where(eq(goal.userId, userId));
	if (goals.length === 0) return;
	await db
		.insert(goalDay)
		.values(goals.map(({ goalId }) => ({ goalId, day, done: false })))
		.onConflictDoNothing();
}
