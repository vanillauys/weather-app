<script lang="ts">
	// A Boland wine farm: jagged peaks, a vineyard slope with vine rows,
	// a Cape Dutch gable house, and a cypress lane that sways.
	let { night = false }: { night?: boolean } = $props();

	const windowOpacity = $derived(night ? 0.9 : 0.14);

	const CYPRESS_XS = [960, 1060, 1160, 1260, 1360];
</script>

<!-- the peaks -->
<path
	d="M0 420 L0 300 L120 232 L260 282 L420 190 L560 258 L700 168 L860 246 L1000 200 L1150 262 L1300 226 L1440 274 L1440 420 Z"
	fill="var(--hill-back)"
/>

<!-- the vineyard slope -->
<path
	d="M0 420 L0 340 C 300 322, 700 330, 1000 318 C 1200 310, 1340 322, 1440 316 L1440 420 Z"
	fill="var(--hill-mid)"
/>

<!-- vine rows -->
<g fill="none" stroke="var(--tree)" stroke-width="2.5" opacity="0.4">
	<path d="M18 344 C 400 330, 900 334, 1424 322" />
	<path d="M14 357 C 410 343, 910 347, 1428 335" />
	<path d="M10 370 C 420 356, 920 360, 1432 348" />
	<path d="M8 383 C 430 369, 930 374, 1434 362" />
	<path d="M6 396 C 440 383, 940 388, 1436 376" />
</g>

<!-- Cape Dutch house -->
<g transform="translate(810 356) scale(1.35)">
	<path d="M-70 0 L-70 -40 L70 -40 L70 0 Z" fill="var(--tree)" />
	<path
		d="M-26 -40 C -26 -52, -18 -50, -14 -58 C -8 -70, 8 -70, 14 -58 C 18 -50, 26 -52, 26 -40 Z"
		fill="var(--tree)"
	/>
	<path d="M-66 -40 L-66 -56 L-54 -56 L-54 -40 Z" fill="var(--tree)" />
	<path d="M54 -40 L54 -56 L66 -56 L66 -40 Z" fill="var(--tree)" />
	<rect x="-52" y="-28" width="12" height="14" fill="var(--halo)" class="twinkle" opacity={windowOpacity} />
	<rect x="-6" y="-28" width="12" height="14" fill="var(--halo)" class="twinkle" opacity={windowOpacity} />
	<rect x="40" y="-28" width="12" height="14" fill="var(--halo)" class="twinkle" opacity={windowOpacity} />
</g>

<!-- cypress lane -->
{#each CYPRESS_XS as x, i (i)}
	<g class="tree" transform={`translate(${x} 390) scale(${(0.85 + (i % 3) * 0.12).toFixed(2)})`}>
		<path
			d="M0 -66 C 5.5 -52, 6.5 -36, 5 -20 C 4 -10, 3 -4, 2.4 0 L-2.4 0 C -3 -6, -4 -12, -5 -20 C -6.5 -36, -5.5 -52, 0 -66 Z"
			fill="var(--tree)"
		/>
	</g>
{/each}

<!-- foreground strip -->
<path d="M0 420 L0 408 C 360 400, 900 406, 1440 402 L1440 420 Z" fill="var(--hill-front)" />
