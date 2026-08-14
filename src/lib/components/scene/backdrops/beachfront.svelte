<script lang="ts" module>
	// A beachfront: the sea with drifting swells, a headland, a jetty, a
	// dune with grass tufts, and palms that bend in the wind.
	const GRASS_XS = [120, 330, 560, 760, 1010, 1350];
</script>

<!-- the sea -->
<rect x="0" y="268" width="1440" height="108" fill="var(--hill-back)" />
<path d="M0 268 H1440" fill="none" stroke="var(--cloud)" stroke-width="2" opacity="0.35" />

<!-- headland on the horizon -->
<path d="M1440 268 L1440 230 C 1330 236, 1230 250, 1130 268 Z" fill="var(--hill-mid)" />
<path d="M0 268 L0 244 C 60 250, 130 260, 190 268 Z" fill="var(--hill-mid)" />

<!-- swell lines -->
<g fill="none" stroke="var(--cloud)" stroke-width="2.5" stroke-linecap="round" opacity="0.62">
	<path class="wave" d="M90 296 q 30 -8 60 0 q 30 8 60 0 q 30 -8 60 0" />
	<path class="wave" d="M640 312 q 34 -9 68 0 q 34 9 68 0 q 34 -9 68 0" />
	<path class="wave" d="M300 330 q 32 -8 64 0 q 32 8 64 0 q 32 -8 64 0" />
	<path class="wave" d="M1020 336 q 30 -8 60 0 q 30 8 60 0" />
	<path class="wave" d="M840 282 q 26 -7 52 0 q 26 7 52 0" />
</g>

<!-- jetty -->
<g stroke="var(--tree)" stroke-linecap="round">
	<path d="M760 344 L1010 328" stroke-width="5" />
	<path d="M790 344 v22 M845 341 v23 M900 337 v24 M955 334 v23 M1002 330 v22" stroke-width="3" />
</g>

<!-- the dune -->
<path
	d="M0 420 L0 376 C 240 356, 520 372, 820 364 C 1080 358, 1280 368, 1440 360 L1440 420 Z"
	fill="var(--hill-front)"
/>

<!-- palms -->
<g class="tree" transform="translate(690 374) scale(1.05)">
	<path d="M0 0 C 3 -16, 8 -32, 17 -46" fill="none" stroke="var(--tree)" stroke-width="5" stroke-linecap="round" />
	<g fill="none" stroke="var(--tree)" stroke-width="3.5" stroke-linecap="round">
		<path d="M17 -46 C 28 -55, 41 -57, 52 -52" />
		<path d="M17 -46 C 26 -58, 38 -64, 50 -64" />
		<path d="M17 -46 C 14 -60, 8 -68, -2 -71" />
		<path d="M17 -46 C 6 -56, -6 -59, -16 -55" />
		<path d="M17 -46 C 8 -50, -3 -49, -12 -43" />
	</g>
</g>
<g class="tree" transform="translate(1185 362) scale(-1.45, 1.45)">
	<path d="M0 0 C 3 -16, 8 -32, 17 -46" fill="none" stroke="var(--tree)" stroke-width="5" stroke-linecap="round" />
	<g fill="none" stroke="var(--tree)" stroke-width="3.5" stroke-linecap="round">
		<path d="M17 -46 C 28 -55, 41 -57, 52 -52" />
		<path d="M17 -46 C 26 -58, 38 -64, 50 -64" />
		<path d="M17 -46 C 14 -60, 8 -68, -2 -71" />
		<path d="M17 -46 C 6 -56, -6 -59, -16 -55" />
		<path d="M17 -46 C 8 -50, -3 -49, -12 -43" />
	</g>
</g>

<!-- dune grass -->
{#each GRASS_XS as x, i (i)}
	<g
		class="tree"
		transform={`translate(${x} ${(388 - (i % 3) * 8).toFixed(0)}) scale(${(0.9 + (i % 2) * 0.35).toFixed(2)})`}
		fill="none"
		stroke="var(--tree)"
		stroke-width="2"
		stroke-linecap="round"
	>
		<path d="M0 0 C -1 -8, -4 -12, -8 -15" />
		<path d="M0 0 C 0 -9, 1 -14, 2 -17" />
		<path d="M0 0 C 2 -7, 5 -11, 9 -13" />
		<path d="M0 0 C -2 -6, -5 -8, -4 -12" />
	</g>
{/each}
