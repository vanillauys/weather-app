<script lang="ts">
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { surfLabel, windState } from '$lib/surf/waves';
	import type { SurfSpot } from '$lib/surf/spots';
	import { fmtTime } from '$lib/weather/format';

	interface Props {
		spot: SurfSpot;
		at: (ms: number) => Record<'heightM' | 'windKmh' | 'windDeg', number>;
		class?: string;
	}
	let { spot, at, class: className }: Props = $props();

	const view = getSurfView();
	const hours = $derived(view.day.hours.map((ms) => ({ ms, ...at(ms) })));
	const most = $derived(Math.max(1.3, ...hours.map((hour) => hour.heightM)));
	const good = (hour: (typeof hours)[number]) =>
		['clean', 'fairly clean'].includes(windState(hour.windDeg, hour.windKmh, spot.facingDeg));
</script>

<!-- The waves of the day. The hours with messy wind are pale. The text next to it says the same. -->
<div class={['grid grid-rows-[minmax(0,1fr)_auto] text-xs tabular-nums', className]} aria-hidden="true">
	<div class="flex items-end gap-0.5">
		{#each hours as hour (hour.ms)}
			<i
				class={[
					'flex-1 rounded-t-[4px] bg-(--bar) transition-[height] duration-300 motion-reduce:transition-none',
					!good(hour) && 'opacity-30'
				]}
				data-label={surfLabel(hour.heightM, spot.minLabel)}
				style:height={`${(hour.heightM / most) * 100}%`}
			></i>
		{/each}
	</div>
	<div class="flex h-5 items-end gap-0.5 text-muted-foreground">
		{#each hours as { ms } (ms)}
			{@const time = fmtTime(ms, SAST_SECONDS)}
			<span class="flex w-0 flex-1 justify-center">
				{#if ms === view.ms}
					<b class="rounded-full bg-(--time) px-1.5 leading-4.5 text-white">{time.slice(0, 2)}</b>
				{:else if Number(time.slice(0, 2)) % 3 === 0 && Math.abs(ms - view.ms) > 3_600_000}
					{time.slice(0, 2)}
				{/if}
			</span>
		{/each}
	</div>
</div>
