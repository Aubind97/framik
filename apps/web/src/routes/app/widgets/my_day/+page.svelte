<script lang="ts">
import { createQuery, useQueryClient } from "@tanstack/svelte-query";
import { mode as theme } from "mode-watcher";
import { getFrameScheduleQueryOptions } from "#lib/api/fetch/frame.ts";
import { getMyDayPreviewQueryOptions } from "#lib/api/fetch/my-day.ts";
import GoalTracker from "#lib/components/goals/goal-tracker.svelte";
import Label from "#lib/components/ui/label/label.svelte";
import * as Select from "#lib/components/ui/select/index.ts";
import FrameControls from "#lib/components/utils/frame-controls.svelte";
import LocationPicker from "#lib/components/utils/location-picker.svelte";
import Widget from "#lib/components/widgets/core/widget.svelte";
import { WIDGETS } from "#lib/constants.ts";
import { GOALS_SETTLE_MS, type MyDayConfig } from "#lib/my-day.ts";
import type { Frame } from "#lib/server/db/types.ts";
import { locationOf, TEMPERATURE_UNITS, type WeatherLocation } from "#lib/weather.ts";

const WIDGET = WIDGETS.my_day;
const id = $props.id();
const queryClient = useQueryClient();

let location = $state<WeatherLocation | undefined>(undefined);
let unit = $state<MyDayConfig["unit"]>("celsius");
let selectedFrame = $state<Frame | undefined>(undefined);

const config = $derived<MyDayConfig | undefined>(location && { ...location, unit });
const previewQuery = createQuery(() => ({
	// biome-ignore lint/style/noNonNullAssertion: can't be null since the query will be disabled
	...getMyDayPreviewQueryOptions(config!),
	enabled: !!config,
	retry: false,
}));
const scheduleQuery = createQuery(() => ({
	...getFrameScheduleQueryOptions({ frameId: selectedFrame?.id ?? "" }),
	enabled: !!selectedFrame,
}));

// The schedule row does not tie its config type to its widget
const schedule = $derived(scheduleQuery.data?.widget === "my_day" ? { ...scheduleQuery.data, config: scheduleQuery.data.config as MyDayConfig } : undefined);
// Serialised so a background refetch of the same schedule does not reset the fields
const scheduledConfig = $derived(schedule && JSON.stringify(schedule.config));
const preview = $derived(!config || previewQuery.isError ? null : previewQuery.data);

$effect(() => {
	if (!scheduledConfig) return;
	const { unit: scheduledUnit }: MyDayConfig = JSON.parse(scheduledConfig);
	unit = scheduledUnit;
});
</script>

<svelte:head>
    <title>{WIDGET.name} · Framik</title>
</svelte:head>

<div class="flex flex-col gap-4">
    <div class="flex flex-col lg:flex-row gap-4 justify-between items-center">
        <div class="flex items-center gap-4">
            <img alt="{WIDGET.name} Logo" src={theme.current === 'dark'? WIDGET.logoDark : WIDGET.logoLight} class="size-8"/>
            <div>
                <h1 class="text-xl font-bold">{WIDGET.name}</h1>
                <p class="text-muted-foreground">{WIDGET.description}</p>
            </div>
        </div>

        <FrameControls schedule={preview && config ? { widget: "my_day", config } : undefined} onSelectedFrame={(frame) => (selectedFrame = frame)} />
    </div>
    <div class="w-full grid lg:grid-cols-[1fr_auto] gap-4">
        <div class="min-w-0 self-start flex flex-col gap-4">
            <Widget
                image={preview}
                showProcessedPreview={false}
                emptyLabel={previewQuery.isError ? previewQuery.error.message : config ? "Loading your day…" : "Search for a location to load a preview"}
            />
            <GoalTracker onChange={() => queryClient.invalidateQueries({ queryKey: ["my-day", "preview"] })} />
        </div>

        <aside class="p-4 border rounded min-w-64 lg:w-72 flex flex-col gap-4 text-sm self-start">
            <h2 class="font-bold text-base">Settings</h2>

            <LocationPicker bind:location frame={selectedFrame} scheduledLocation={locationOf(scheduleQuery.data?.config)} />

            <div class="flex flex-col gap-2">
                <Label for="{id}-unit">Unit</Label>
                <Select.Root type="single" bind:value={unit}>
                    <Select.Trigger id="{id}-unit" class="w-full">{TEMPERATURE_UNITS[unit].label}</Select.Trigger>
                    <Select.Content>
                        {#each Object.entries(TEMPERATURE_UNITS) as [value, option] (value)}
                            <Select.Item {value} label={option.label}>{option.label}</Select.Item>
                        {/each}
                    </Select.Content>
                </Select.Root>
            </div>

            <a class="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>

            {#if schedule}
                <p class="text-muted-foreground">
                    This frame shows your day in {schedule.config.name}. It updates every hour, and about {GOALS_SETTLE_MS / 1000} seconds after your last goal change
                    {#if schedule.lastPushedAt}(last pushed {new Date(schedule.lastPushedAt).toLocaleString()}){/if}
                </p>
            {/if}
        </aside>
    </div>
</div>
