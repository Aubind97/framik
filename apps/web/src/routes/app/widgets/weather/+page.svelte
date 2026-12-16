<script lang="ts">
import { createQuery } from "@tanstack/svelte-query";
import { mode as theme } from "mode-watcher";
import { getFrameScheduleQueryOptions } from "#lib/api/fetch/frame.ts";
import { getWeatherPreviewQueryOptions } from "#lib/api/fetch/weather.ts";
import Label from "#lib/components/ui/label/label.svelte";
import * as Select from "#lib/components/ui/select/index.ts";
import FrameControls from "#lib/components/utils/frame-controls.svelte";
import LocationPicker from "#lib/components/utils/location-picker.svelte";
import Widget from "#lib/components/widgets/core/widget.svelte";
import { WIDGETS } from "#lib/constants.ts";
import type { Frame } from "#lib/server/db/types.ts";
import { locationOf, TEMPERATURE_UNITS, WEATHER_FORECASTS, type WeatherConfig, type WeatherLocation } from "#lib/weather.ts";

const WIDGET = WIDGETS.weather;
const id = $props.id();

let location = $state<WeatherLocation | undefined>(undefined);
let unit = $state<WeatherConfig["unit"]>("celsius");
let forecast = $state<WeatherConfig["forecast"]>("hours");
let selectedFrame = $state<Frame | undefined>(undefined);

const config = $derived<WeatherConfig | undefined>(location && { ...location, unit, forecast });
const previewQuery = createQuery(() => ({
	// biome-ignore lint/style/noNonNullAssertion: can't be null since the query will be disabled
	...getWeatherPreviewQueryOptions(config!),
	enabled: !!config,
	retry: false,
}));
const scheduleQuery = createQuery(() => ({
	...getFrameScheduleQueryOptions({ frameId: selectedFrame?.id ?? "" }),
	enabled: !!selectedFrame,
}));

// The schedule row does not tie its config type to its widget
const schedule = $derived(scheduleQuery.data?.widget === "weather" ? { ...scheduleQuery.data, config: scheduleQuery.data.config as WeatherConfig } : undefined);
// Serialised so a background refetch of the same schedule does not reset the fields
const scheduledConfig = $derived(schedule && JSON.stringify(schedule.config));
const preview = $derived(!config || previewQuery.isError ? null : previewQuery.data);

$effect(() => {
	if (!scheduledConfig) return;
	const { unit: scheduledUnit, forecast: scheduledForecast }: WeatherConfig = JSON.parse(scheduledConfig);
	unit = scheduledUnit;
	forecast = scheduledForecast;
});
</script>

<svelte:head>
    <title>{WIDGET.name} · Framik</title>
</svelte:head>

<div class="h-full flex flex-col gap-4">
    <div class="flex flex-col lg:flex-row gap-4 justify-between items-center">
        <div class="flex items-center gap-4">
            <img alt="{WIDGET.name} Logo" src={theme.current === 'dark'? WIDGET.logoDark : WIDGET.logoLight} class="size-8"/>
            <div>
                <h1 class="text-xl font-bold">{WIDGET.name}</h1>
                <p class="text-muted-foreground">{WIDGET.description}</p>
            </div>
        </div>

        <FrameControls schedule={preview && config ? { widget: "weather", config } : undefined} onSelectedFrame={(frame) => (selectedFrame = frame)} />
    </div>
    <div class="flex-1 flex items-start lg:items-center justify-center">
        <div class="w-full grid lg:grid-cols-[1fr_auto] gap-4">
            <!-- Not stretched to a taller settings panel, so the frame keeps its aspect ratio -->
            <div class="min-w-0 self-start">
                <Widget
                    image={preview}
                    showProcessedPreview={false}
                    emptyLabel={previewQuery.isError ? previewQuery.error.message : config ? "Loading the forecast…" : "Search for a location to load a preview"}
                />
            </div>

            <aside class="p-4 border rounded min-w-64 lg:w-72 flex flex-col gap-4 text-sm">
                <h1 class="font-bold text-base">Settings</h1>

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

                <div class="flex flex-col gap-2">
                    <Label for="{id}-forecast">Forecast</Label>
                    <Select.Root type="single" bind:value={forecast}>
                        <Select.Trigger id="{id}-forecast" class="w-full">{WEATHER_FORECASTS[forecast].label}</Select.Trigger>
                        <Select.Content>
                            {#each Object.entries(WEATHER_FORECASTS) as [value, option] (value)}
                                <Select.Item {value} label={option.label}>{option.label}</Select.Item>
                            {/each}
                        </Select.Content>
                    </Select.Root>
                    <p class="text-muted-foreground">{WEATHER_FORECASTS[forecast].description}</p>
                </div>

                <a class="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>

                {#if schedule}
                    <p class="text-muted-foreground">
                        This frame shows the weather in {schedule.config.name}, refreshed hourly
                        {#if schedule.lastPushedAt}(last pushed {new Date(schedule.lastPushedAt).toLocaleString()}){/if}
                    </p>
                {/if}
            </aside>
        </div>
    </div>
</div>
