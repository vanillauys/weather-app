<script lang="ts">
	// A Karoo-style farm: rolling fields, a farmhouse, a fence line, and a
	// windpump whose rotor spins with the wind (the .spin behavior class).
	let { night = false }: { night?: boolean } = $props();

	const windowOpacity = $derived(night ? 0.9 : 0.14);
</script>

<!-- rolling back hills -->
<path
	d="M0 420 L0 260 C 180 240, 320 268, 520 258 C 760 246, 900 270, 1100 262 C 1260 256, 1360 268, 1440 264 L1440 420 Z"
	fill="var(--hill-back)"
/>

<!-- the field plane -->
<path
	d="M0 420 L0 318 C 220 300, 420 316, 680 308 C 940 300, 1160 318, 1440 306 L1440 420 Z"
	fill="var(--hill-mid)"
/>

<!-- crop rows on the field -->
<g fill="none" stroke="var(--hill-front)" stroke-width="2" opacity="0.35">
	<path d="M30 334 C 420 322, 900 326, 1410 318" />
	<path d="M20 348 C 420 336, 920 340, 1420 331" />
	<path d="M12 362 C 430 350, 940 354, 1428 345" />
</g>

<!-- farmhouse -->
<g transform="translate(700 322)">
	<path d="M-46 0 L-46 -34 L46 -34 L46 0 Z" fill="var(--tree)" />
	<path d="M-54 -34 L0 -62 L54 -34 Z" fill="var(--tree)" />
	<path d="M22 -46 L22 -68 L32 -68 L32 -52 Z" fill="var(--tree)" />
	<rect x="-32" y="-26" width="12" height="13" fill="var(--halo)" class="twinkle" opacity={windowOpacity} />
	<rect x="18" y="-26" width="12" height="13" fill="var(--halo)" class="twinkle" opacity={windowOpacity} />
</g>

<!-- yard trees -->
<g class="tree" transform="translate(612 328)">
	<path d="M-2.5 0 L-1.5 -20 L1.5 -20 L2.5 0 Z" fill="var(--tree)" />
	<circle cx="0" cy="-30" r="15" fill="var(--tree)" />
	<circle cx="-11" cy="-24" r="9" fill="var(--tree)" />
	<circle cx="11" cy="-25" r="10" fill="var(--tree)" />
</g>
<g class="tree" transform="translate(838 332) scale(0.85)">
	<path d="M-2.5 0 L-1.5 -20 L1.5 -20 L2.5 0 Z" fill="var(--tree)" />
	<circle cx="0" cy="-30" r="15" fill="var(--tree)" />
	<circle cx="-11" cy="-24" r="9" fill="var(--tree)" />
	<circle cx="11" cy="-25" r="10" fill="var(--tree)" />
</g>

<!-- windpump -->
<g transform="translate(1080 352)" stroke="var(--tree)" fill="none">
	<path d="M-17 0 L-3 -78 M17 0 L3 -78" stroke-width="3.5" stroke-linecap="round" />
	<path d="M-12 -24 L12 -24 M-9 -48 L9 -48 M-12 -24 L9 -48 M12 -24 L-9 -48" stroke-width="2" />
	<path d="M2 -86 L30 -80 L30 -92 Z" fill="var(--tree)" stroke="none" />
	<g class="spin" transform="translate(0 -86)" stroke-width="3" stroke-linecap="round">
		<line x1="0" y1="-7" x2="0" y2="-27" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(36)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(72)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(108)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(144)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(180)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(216)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(252)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(288)" />
		<line x1="0" y1="-7" x2="0" y2="-27" transform="rotate(324)" />
		<circle cx="0" cy="0" r="4" fill="var(--tree)" stroke="none" />
	</g>
</g>

<!-- foreground field with a fence -->
<path
	d="M0 420 L0 372 C 300 360, 700 372, 1050 366 C 1240 362, 1360 368, 1440 366 L1440 420 Z"
	fill="var(--hill-front)"
/>
<g stroke="var(--tree)" stroke-linecap="round">
	<path d="M1168 380 v-17 M1232 379 v-17 M1296 378 v-17 M1360 379 v-17 M1424 380 v-17" stroke-width="3.5" />
	<path d="M1160 370 L1432 369" stroke-width="2" opacity="0.85" />
</g>
