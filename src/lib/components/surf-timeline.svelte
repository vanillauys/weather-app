<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { Slider } from '$lib/components/ui/slider';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { surfLabel, type SurfLabel } from '$lib/surf/waves';
	import { fmtTime } from '$lib/weather/format';
	import { HOUR_MS } from '$lib/weather/timeline';

	interface Props {
		/** The wave height at a moment. Without it, the timeline has no bars. */
		heightAt?: (ms: number) => number;
		minLabel?: SurfLabel;
		/** The hours with clean wind on the open day. */
		best?: { startMs: number; endMs: number } | null;
	}
	let { heightAt, minLabel, best = null }: Props = $props();

	const view = getSurfView();
	const hours = $derived(view.day.hours);
	const index = $derived(hours.indexOf(view.ms));
	/** The width of one hour, in percent. */
	const cell = $derived(100 / hours.length);
	const most = $derived(
		heightAt ? Math.max(2, ...view.days.flatMap((day) => day.hours.map(heightAt))) : 1
	);
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);
	const band = $derived.by(() => {
		if (!best) return null;
		const [start, end] = [best.startMs, best.endMs].map((ms) => (ms - hours[0]) / HOUR_MS);
		const from = Math.max(0, start);
		return end < from ? null : { left: from * cell, width: (end - from + 1) * cell };
	});
</script>

<section
	class="grid gap-2 select-none lg:grid-cols-[28rem_minmax(0,1fr)] lg:items-center lg:gap-8"
	aria-label="Day and time"
>
	<ToggleGroup.Root
		type="single"
		aria-label="Day"
		spacing={1}
		class="w-full"
		bind:value={
			() => view.day.longLabel,
			(label) => {
				const day = view.days.find((day) => day.longLabel === label);
				if (day) view.openDay(day);
			}
		}
	>
		{#each view.days as day (day.longLabel)}
			<ToggleGroup.Item
				value={day.longLabel}
				aria-label={day.longLabel}
				class="h-11 min-w-0 flex-1 flex-col gap-0 px-1 text-base leading-tight font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
			>
				{day.label}
				{#if heightAt}
					{@const height = Math.max(...day.hours.map(heightAt))}
					<span class="flex items-center gap-1 text-xs font-normal tabular-nums">
						<i class="size-2 rounded-full bg-(--label)" data-label={surfLabel(height, minLabel)}></i>
						{height.toFixed(1)} m
					</span>
				{/if}
			</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>

	<div class="relative">
		{#if heightAt}
			<div class="relative h-4 text-xs text-muted-foreground">
				{#if band}
					<div
						class="absolute inset-y-0 flex justify-center border-b-2 border-foreground leading-none whitespace-nowrap"
						style:left={`${band.left}%`}
						style:width={`${band.width}%`}
					>
						Clean wind
					</div>
				{/if}
			</div>
			<div class="mt-1 flex h-11 items-end" aria-hidden="true">
				{#each hours as hour, i (hour)}
					{@const height = heightAt(hour)}
					<div
						class={['mx-px flex-1 rounded-t-sm bg-(--label)', i !== index && 'opacity-50']}
						data-label={surfLabel(height, minLabel)}
						style:height={`${(height / most) * 100}%`}
					></div>
				{/each}
			</div>
		{/if}
		<!-- The slider starts and ends in the middle of an hour, so its thumb stands below the bar. -->
		<div style:padding-inline={`${cell / 2}%`}>
			<Slider
				type="single"
				aria-label="Time"
				aria-valuetext={view.timeText}
				class="h-7 cursor-pointer"
				thumbPositioning="exact"
				min={0}
				max={hours.length - 1}
				step={1}
				bind:value={() => index, (i) => view.look(hours[i])}
				onValueCommit={() => view.settle()}
			/>
		</div>
		<div class="flex h-5 text-xs text-muted-foreground tabular-nums" aria-hidden="true">
			{#each hours as hour, i (hour)}
				<span class="flex w-0 flex-1 justify-center">
					{Number(time(hour).slice(0, 2)) % 3 === 0 && Math.abs(i - index) > 1 ? time(hour) : ''}
				</span>
			{/each}
		</div>
		<Badge
			class="pointer-events-none absolute bottom-0 w-14 -translate-x-1/2 bg-(--time) text-sm font-bold text-white tabular-nums"
			style={`left: clamp(1.75rem, ${(index + 0.5) * cell}%, 100% - 1.75rem)`}
			aria-hidden="true"
		>
			{view.timeText}
		</Badge>
	</div>
</section>
