<script lang="ts">
import { MapPin } from "@lucide/svelte";
import { createQuery, useQueryClient } from "@tanstack/svelte-query";
import { toast } from "svelte-sonner";
import { saveFrameLocation } from "#lib/api/fetch/frame.ts";
import { getErrorMessage } from "#lib/api/fetch/index.ts";
import { getWeatherLocationsQueryOptions } from "#lib/api/fetch/weather.ts";
import { Input } from "#lib/components/ui/input/index.ts";
import Label from "#lib/components/ui/label/label.svelte";
import type { Frame } from "#lib/server/db/types.ts";
import type { WeatherLocation } from "#lib/weather.ts";

let {
	location = $bindable(),
	frame,
	scheduledLocation,
}: {
	location: WeatherLocation | undefined;
	frame: Frame | undefined;
	/** Where the frame's current widget is, for frames without a saved location yet. */
	scheduledLocation: WeatherLocation | undefined;
} = $props();
const id = $props.id();
const queryClient = useQueryClient();

// Serialised so a background refetch of the same location does not reset the field
const savedLocation = $derived(JSON.stringify(frame?.location ?? scheduledLocation));

let search = $state("");
let submittedSearch = $state("");

const locationsQuery = createQuery(() => ({
	...getWeatherLocationsQueryOptions({ q: submittedSearch }),
	enabled: submittedSearch.length >= 2,
	// Keeps the last suggestions on screen while the next ones load
	placeholderData: (previous) => previous,
}));

const describe = (place: WeatherLocation) => [place.region, place.country].filter(Boolean).join(", ");

async function pickLocation(place: WeatherLocation) {
	location = place;
	search = "";
	submittedSearch = "";
	if (!frame) return;

	const { error } = await saveFrameLocation(frame.id, place);
	if (error) toast.error(getErrorMessage(error));
	else await queryClient.invalidateQueries({ queryKey: ["frames"] });
}

$effect(() => {
	if (savedLocation) location = JSON.parse(savedLocation);
});

$effect(() => {
	const next = search.trim();
	const timer = setTimeout(() => (submittedSearch = next), 300);
	return () => clearTimeout(timer);
});
</script>

<div class="flex flex-col gap-2">
    <Label for="{id}-search">Location</Label>
    {#if location}
        <p class="flex items-center gap-2">
            <MapPin class="size-4 shrink-0" />
            <span><span class="font-medium">{location.name}</span> <span class="text-muted-foreground">{describe(location)}</span></span>
        </p>
    {/if}
    <div class="relative">
        <Input id="{id}-search" type="search" bind:value={search} placeholder={location ? "Change location" : "Type a city name"} autocomplete="off" />
        {#if submittedSearch.length >= 2 && locationsQuery.data?.length}
            <ul class="absolute top-full mt-1 z-10 w-full max-h-80 overflow-y-auto flex flex-col rounded-md border bg-popover text-popover-foreground shadow-md">
                {#each locationsQuery.data as place (`${place.latitude},${place.longitude}`)}
                    <li>
                        <button type="button" class="w-full text-left px-3 py-2 hover:bg-muted" onclick={() => pickLocation(place)}>
                            <span class="font-medium">{place.name}</span>
                            <span class="block text-xs text-muted-foreground">{describe(place)}</span>
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
    {#if submittedSearch.length >= 2 && locationsQuery.isError}
        <p class="text-destructive">{locationsQuery.error.message}</p>
    {:else if submittedSearch.length >= 2 && locationsQuery.data?.length === 0}
        <p class="text-muted-foreground">No location found for "{submittedSearch}".</p>
    {/if}
</div>
