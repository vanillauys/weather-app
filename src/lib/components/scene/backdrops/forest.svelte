<script lang="ts" module>
	import { mulberry32 } from '$lib/weather/rng';

	// A dense forest: two canopy ridges of small pines, and a front row of
	// big pines that sway.
	function buildCanopy(seed: number, baseY: number, toothW: number, toothH: number): string {
		const rand = mulberry32(seed);
		const parts: string[] = [`M0 420 L0 ${baseY}`];
		let x = 0;
		while (x < 1440) {
			const w = toothW * (0.8 + rand() * 0.5);
			const h = toothH * (0.7 + rand() * 0.6);
			parts.push(`L${(x + w / 2).toFixed(1)} ${(baseY - h).toFixed(1)}`);
			parts.push(`L${(x + w).toFixed(1)} ${baseY}`);
			x += w;
		}
		parts.push(`L1440 420 Z`);
		return parts.join(' ');
	}

	const BACK_CANOPY = buildCanopy(311, 268, 36, 30);
	const MID_CANOPY = buildCanopy(632, 322, 48, 40);

	const rand = mulberry32(940);
	const PINE_XS = [50, 175, 300, 425, 555, 690, 830, 965, 1100, 1230, 1360];
	const PINES = PINE_XS.map((x) => ({
		x,
		y: 376 - 6 * Math.sin(x / 300),
		scale: 0.7 + rand() * 0.55
	}));
</script>

<path d={BACK_CANOPY} fill="var(--hill-back)" />
<path d={MID_CANOPY} fill="var(--hill-mid)" />

{#each PINES as pine, i (i)}
	<g
		class="tree"
		transform={`translate(${pine.x} ${pine.y.toFixed(1)}) scale(${pine.scale.toFixed(2)})`}
	>
		<path d="M-3 0 L-2 -16 L2 -16 L3 0 Z" fill="var(--tree)" />
		<path
			d="M0 -78 L13 -52 L6 -52 L20 -30 L10 -30 L26 -10 L-26 -10 L-10 -30 L-20 -30 L-6 -52 L-13 -52 Z"
			fill="var(--tree)"
		/>
	</g>
{/each}

<path d="M0 420 L0 380 C 320 370, 760 382, 1440 374 L1440 420 Z" fill="var(--hill-front)" />
