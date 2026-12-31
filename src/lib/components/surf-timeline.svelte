<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { Slider } from '$lib/components/ui/slider';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { fmtTime } from '$lib/weather/format';
	import SurfDays from './surf-days.svelte';

	const view = getSurfView();
	const hours = $derived(view.day.hours);
	const index = $derived(hours.indexOf(view.ms));
	/** The width of one hour, in percent. */
	const cell = $derived(100 / hours.length);
	/** The badge covers this number of hours next to it. The last badge moves to the left, into the page. */
	const covered = $derived(index === hours.length - 1 ? 2 : 1);
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);
</script>

<section
	class="grid gap-2 select-none sm:grid-cols-[19rem_minmax(0,1fr)] sm:items-center sm:gap-5 lg:grid-cols-[25rem_minmax(0,1fr)] lg:gap-10"
	aria-label="Day and time"
>
	<SurfDays />
	<div class="relative">
		<!-- The slider starts and ends in the middle of an hour, so its thumb stands above the text. -->
		<div style:padding-inline={`${cell / 2}%`}>
			<!-- The track has the colours of the sky from sunrise to sunset. -->
			<Slider
				type="single"
				aria-label="Time"
				aria-valuetext={view.timeText}
				class="h-7 cursor-pointer [&_[data-slot=slider-range]]:bg-transparent [&_[data-slot=slider-thumb]]:size-6 [&_[data-slot=slider-track]]:h-3 [&_[data-slot=slider-track]]:bg-(image:--ribbon)"
				style={`--ribbon:linear-gradient(90deg, ${view.ribbon})`}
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
				<span class={['flex w-0 flex-1', i ? 'justify-center' : 'sm:justify-center']}>
					{Number(time(hour).slice(0, 2)) % 3 === 0 && Math.abs(i - index) > covered ? time(hour) : ''}
				</span>
			{/each}
		</div>
		<Badge
			class="pointer-events-none absolute bottom-0 w-12.5 -translate-x-1/2 px-0 bg-(--time) text-sm font-bold text-white tabular-nums"
			style={`left: clamp(1.5625rem, ${(index + 0.5) * cell}%, 100% - 1.5625rem)`}
			aria-hidden="true"
		>
			{view.timeText}
		</Badge>
	</div>
</section>
