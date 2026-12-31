<script lang="ts">
	import type { SurfSpot } from '$lib/surf/spots';
	import { windState } from '$lib/surf/waves';

	interface Props {
		spot: SurfSpot;
		windKmh: number;
		windDeg: number;
	}
	let { spot, windKmh, windDeg }: Props = $props();
</script>

<p class="flex items-center gap-1.5 tabular-nums">
	<!-- To the right is out to sea, as in the flat picture. -->
	<svg
		viewBox="-10 -6 20 12"
		class="w-5 flex-none"
		style:rotate={`${windDeg + 180 - spot.facingDeg}deg`}
		aria-hidden="true"
	>
		<path d="M-8 0H7M2.5-4.5L7 0 2.5 4.5" />
	</svg>
	{Math.round(windKmh)} km/h, {windState(windDeg, windKmh, spot.facingDeg)}
</p>

<style>
	path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
