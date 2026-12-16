<script lang="ts">
import { blendedColor, GOAL_COLORS, type GoalColor } from "#lib/goals.ts";
import { cn } from "#lib/utils.js";

let { color, class: className }: { color: GoalColor; class?: string } = $props();

const inks = $derived(GOAL_COLORS[color].inks);
</script>

<!-- Left: the colour seen from afar. Right: the panel's pixels, zoomed in. -->
<span class={cn("inline-grid grid-cols-2 overflow-hidden rounded-sm border border-foreground/30", className)} aria-hidden="true">
    <span style:background-color={blendedColor(color)}></span>
    <span style:background="repeating-conic-gradient({inks[0]} 0 25%, {inks[1]} 0 50%) 0 0 / 8px 8px"></span>
</span>
