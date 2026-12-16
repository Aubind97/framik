<script lang="ts">
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from "@lucide/svelte";
import { createQuery, useQueryClient } from "@tanstack/svelte-query";
import { toast } from "svelte-sonner";
import { closeGoalsDay, createGoal, deleteGoal, getGoalsQueryOptions, markGoal, updateGoal } from "#lib/api/fetch/goals.ts";
import { getErrorMessage } from "#lib/api/fetch/index.ts";
import GoalForm from "#lib/components/goals/goal-form.svelte";
import GoalSwatch from "#lib/components/goals/goal-swatch.svelte";
import { Button } from "#lib/components/ui/button/index.ts";
import * as Dialog from "#lib/components/ui/dialog/index.ts";
import { addDays, formatDay, localDay, startOfWeek } from "#lib/dates.ts";
import { blendedColor, GOAL_COLOR_NAMES, type Goal, type GoalColor, MAX_GOALS } from "#lib/goals.ts";

let { onChange }: { onChange?: () => void } = $props();

const queryClient = useQueryClient();

let today = $state(localDay());
let monday = $state(startOfWeek(localDay()));
// "new", or the id of the goal being edited
let editing = $state<string | undefined>(undefined);
let deleting = $state<Goal | undefined>(undefined);

const days = $derived(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
const weekOptions = $derived(getGoalsQueryOptions({ from: monday, to: addDays(monday, 6) }));
const goalsQuery = createQuery(() => ({
	...weekOptions,
	// Keeps the goals on screen while another week loads
	placeholderData: (previous) => previous,
}));
const goals = $derived(goalsQuery.data ?? []);
const freeColor = $derived(GOAL_COLOR_NAMES.find((color) => !goals.some((goal) => goal.color === color)) ?? GOAL_COLOR_NAMES[0]);

async function refetch() {
	await queryClient.invalidateQueries({ queryKey: ["goals"] });
	onChange?.();
}

function setDay(queryKey: readonly unknown[], goalId: string, day: string, done: boolean | null) {
	queryClient.setQueryData<Goal[]>(queryKey, (current) =>
		current?.map((goal) => {
			if (goal.id !== goalId) return goal;
			const { [day]: _, ...days } = goal.days;
			return { ...goal, days: done === null ? days : { ...days, [day]: done } };
		}),
	);
}

const answerLabel = (done: boolean | undefined) => (done === undefined ? "unknown" : done ? "done" : "not done");

async function closeDay(day: string) {
	const { error } = await closeGoalsDay({ day });
	if (error) {
		toast.error(getErrorMessage(error));
		return;
	}
	await refetch();
}

/** Unknown, then done, then not done, then unknown again. */
async function cycle(goal: Goal, day: string) {
	const previous = goal.days[day] ?? null;
	const done = previous === null ? true : previous ? false : null;
	const { queryKey } = weekOptions;
	setDay(queryKey, goal.id, day, done);
	const { error } = await markGoal(goal.id, { day, done });
	if (error) {
		setDay(queryKey, goal.id, day, previous);
		toast.error(getErrorMessage(error));
		return;
	}
	onChange?.();
}

async function save(values: { name: string; color: GoalColor }) {
	const { error } = editing && editing !== "new" ? await updateGoal(editing, values) : await createGoal(values);
	if (error) {
		toast.error(getErrorMessage(error));
		return;
	}
	editing = undefined;
	await refetch();
}

async function confirmDelete() {
	if (!deleting) return;
	const { error } = await deleteGoal(deleting.id);
	if (error) {
		toast.error(getErrorMessage(error));
		return;
	}
	deleting = undefined;
	await refetch();
}

// A page left open overnight must not mark yesterday as today
function refreshToday() {
	const next = localDay();
	if (next === today) return;
	if (monday === startOfWeek(today)) monday = startOfWeek(next);
	today = next;
}
</script>

<svelte:window onfocus={refreshToday} />

<section class="p-4 border rounded flex flex-col gap-4 text-sm">
    <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-bold text-base">Goals</h2>
        <div class="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="Previous week" onclick={() => (monday = addDays(monday, -7))}><ChevronLeft /></Button>
            <span class="min-w-36 text-center tabular-nums">
                {formatDay(monday, { day: "numeric", month: "short" })} – {formatDay(addDays(monday, 6), { day: "numeric", month: "short" })}
            </span>
            <Button variant="outline" size="icon" aria-label="Next week" disabled={addDays(monday, 7) > today} onclick={() => (monday = addDays(monday, 7))}><ChevronRight /></Button>
        </div>
    </div>

    {#if goalsQuery.isError}
        <p class="text-destructive">{goalsQuery.error.message}</p>
    {:else if goalsQuery.isSuccess && goals.length === 0 && editing !== "new"}
        <p class="text-muted-foreground">Add a goal, then mark the days you reach it.</p>
    {/if}

    {#each goals as goal (goal.id)}
        {#if editing === goal.id}
            <GoalForm initial={goal} handleSave={save} handleCancel={() => (editing = undefined)} />
        {:else}
            <div class="flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                <div class="flex items-center gap-2 flex-1 min-w-0">
                    <GoalSwatch color={goal.color} class="h-5 w-10 shrink-0" />
                    <span class="font-medium truncate">{goal.name}</span>
                    <Button variant="ghost" size="icon" class="ml-auto md:ml-0 size-8" aria-label="Edit {goal.name}" onclick={() => (editing = goal.id)}><Pencil /></Button>
                    <Button variant="ghost" size="icon" class="size-8" aria-label="Delete {goal.name}" onclick={() => (deleting = goal)}><Trash2 /></Button>
                </div>
                <div class="grid grid-cols-7 gap-1">
                    {#each days as day (day)}
                        {@const done = goal.days[day]}
                        <button
                            type="button"
                            class="flex flex-col items-center gap-1 rounded-md p-1 text-xs hover:bg-muted disabled:opacity-40 disabled:pointer-events-none {day === today ? 'font-bold' : 'text-muted-foreground'}"
                            aria-label="{goal.name}, {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}: {answerLabel(done)}"
                            disabled={day > today}
                            onclick={() => cycle(goal, day)}
                        >
                            {formatDay(day, { weekday: "short" })}
                            <span
                                class="size-8 rounded-md border flex items-center justify-center {day === today ? 'ring-2 ring-foreground' : ''} {done === undefined ? 'unknown' : 'bg-white'}"
                                style:background-color={done ? blendedColor(goal.color) : undefined}
                            >
                                {#if done}<Check class="size-4 text-white drop-shadow-[0_0_1px_black]" />{:else if done === false}<X class="size-4 text-black/50" />{/if}
                            </span>
                        </button>
                    {/each}
                </div>
            </div>
        {/if}
    {/each}

    {#if goals.length > 0}
        <div class="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 border-t pt-3">
            <p class="flex-1 text-muted-foreground">Nothing else that day: marks the goals still unknown as not done</p>
            <div class="grid grid-cols-7 gap-1">
                {#each days as day (day)}
                    <div class="p-1 flex justify-center">
                        <Button
                            variant="outline"
                            size="icon"
                            class="size-8"
                            aria-label="Nothing else on {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}"
                            disabled={day > today || goals.every((goal) => goal.days[day] !== undefined)}
                            onclick={() => closeDay(day)}><X /></Button
                        >
                    </div>
                {/each}
            </div>
        </div>
        <p class="text-xs text-muted-foreground">Tap a day to switch between done, not done and unknown.</p>
    {/if}

    {#if editing === "new"}
        <GoalForm initial={{ name: "", color: freeColor }} handleSave={save} handleCancel={() => (editing = undefined)} />
    {:else if goalsQuery.isSuccess && goals.length < MAX_GOALS}
        <Button variant="outline" size="sm" class="self-start" onclick={() => (editing = "new")}><Plus /> Add a goal</Button>
    {/if}
</section>

<Dialog.Root bind:open={() => !!deleting, (open) => { if (!open) deleting = undefined; }}>
    <Dialog.Content>
        <Dialog.Header>
            <Dialog.Title>Delete "{deleting?.name}"?</Dialog.Title>
            <Dialog.Description>Every day marked for this goal is deleted too. This can't be undone.</Dialog.Description>
        </Dialog.Header>
        <Dialog.Footer>
            <Button variant="outline" onclick={() => (deleting = undefined)}>Cancel</Button>
            <Button variant="destructive" onclick={confirmDelete}>Delete</Button>
        </Dialog.Footer>
    </Dialog.Content>
</Dialog.Root>

<style>
/* Same meaning as the dotted tiles on the frame */
.unknown {
	background-image: radial-gradient(currentColor 0.75px, transparent 0.75px);
	background-size: 5px 5px;
}
</style>
