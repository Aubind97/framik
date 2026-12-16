<script lang="ts">
import { Save, X } from "@lucide/svelte";
import GoalSwatch from "#lib/components/goals/goal-swatch.svelte";
import { Button } from "#lib/components/ui/button/index.ts";
import { Input } from "#lib/components/ui/input/index.ts";
import Label from "#lib/components/ui/label/label.svelte";
import { GOAL_COLOR_NAMES, GOAL_COLORS, GOAL_NAME_MAX_LENGTH, type GoalColor } from "#lib/goals.ts";

let {
	initial,
	handleSave,
	handleCancel,
}: { initial: { name: string; color: GoalColor }; handleSave: (goal: { name: string; color: GoalColor }) => Promise<void>; handleCancel: () => void } = $props();
const id = $props.id();

// svelte-ignore state_referenced_locally
let name = $state(initial.name);
// svelte-ignore state_referenced_locally
let color = $state(initial.color);
let isSubmitting = $state(false);
</script>

<form
    class="flex flex-col gap-4 rounded-md border bg-muted/40 p-3"
    onsubmit={async (event) => {
        event.preventDefault();
        isSubmitting = true;
        await handleSave({ name: name.trim(), color });
        isSubmitting = false;
    }}
>
    <div class="flex flex-col gap-2">
        <Label for="{id}-name">Name</Label>
        <Input id="{id}-name" bind:value={name} maxlength={GOAL_NAME_MAX_LENGTH} placeholder="Sport, music, reading…" autocomplete="off" />
    </div>

    <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-medium mb-2">Color</legend>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {#each GOAL_COLOR_NAMES as value (value)}
                <label class="flex flex-col gap-1 rounded-md border bg-background p-2 text-xs cursor-pointer has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground has-focus-visible:ring-2">
                    <input type="radio" class="sr-only" name="{id}-color" {value} bind:group={color} />
                    <GoalSwatch color={value} class="h-8 w-full" />
                    {GOAL_COLORS[value].label}
                </label>
            {/each}
        </div>
        <p class="text-xs text-muted-foreground">Left: the color from a distance. Right: the frame's pixels, zoomed in.</p>
    </fieldset>

    <div class="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onclick={handleCancel}><X /> Cancel</Button>
        <Button type="submit" size="sm" disabled={isSubmitting || !name.trim()}><Save /> Save</Button>
    </div>
</form>
