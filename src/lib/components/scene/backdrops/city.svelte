<script lang="ts" module>
	import { mulberry32 } from '$lib/weather/rng';

	interface Building {
		x: number;
		w: number;
		h: number;
	}

	function buildRow(seed: number, minW: number, maxW: number, minH: number, maxH: number): Building[] {
		const rand = mulberry32(seed);
		const row: Building[] = [];
		let x = -20;
		while (x < 1460) {
			const w = minW + rand() * (maxW - minW);
			const h = minH + rand() * (maxH - minH);
			row.push({ x, w, h });
			x += w + 4 + rand() * 26;
		}
		return row;
	}

	const BACK = buildRow(4102, 55, 120, 120, 250);
	const MID = buildRow(918, 80, 150, 80, 180);
	const FRONT = buildRow(77, 120, 210, 50, 120);

	interface Window {
		x: number;
		y: number;
	}

	// Lit windows on the mid row, deterministic so SSR and client agree.
	const WINDOWS: Window[] = (() => {
		const rand = mulberry32(5150);
		const list: Window[] = [];
		for (const building of MID) {
			const cols = Math.floor((building.w - 16) / 24);
			const rows = Math.floor((building.h - 20) / 30);
			for (let c = 0; c < cols; c++) {
				for (let r = 0; r < rows; r++) {
					if (rand() < 0.42) continue;
					list.push({ x: building.x + 12 + c * 24, y: 420 - building.h + 12 + r * 30 });
				}
			}
		}
		return list.slice(0, 90);
	})();

	const ANTENNAS = [MID[1], MID[4], MID[7]].filter(Boolean);
</script>

<script lang="ts">
	// A city skyline: three depths of buildings, windows that flicker at
	// night, antenna beacons, and a few street trees.
	let { night = false }: { night?: boolean } = $props();

	const windowOpacity = $derived(night ? 0.85 : 0.12);
</script>

<!-- distant blocks -->
{#each BACK as building, i (i)}
	<rect
		x={building.x.toFixed(1)}
		y={(420 - building.h - 46).toFixed(1)}
		width={building.w.toFixed(1)}
		height={(building.h + 46).toFixed(1)}
		fill="var(--hill-back)"
	/>
{/each}

<!-- mid row -->
{#each MID as building, i (i)}
	<rect
		x={building.x.toFixed(1)}
		y={(420 - building.h).toFixed(1)}
		width={building.w.toFixed(1)}
		height={building.h.toFixed(1)}
		fill="var(--hill-mid)"
	/>
{/each}
{#each ANTENNAS as building, i (i)}
	<g stroke="var(--hill-mid)" stroke-width="3" stroke-linecap="round">
		<line
			x1={(building.x + building.w / 2).toFixed(1)}
			y1={(420 - building.h).toFixed(1)}
			x2={(building.x + building.w / 2).toFixed(1)}
			y2={(420 - building.h - 26).toFixed(1)}
		/>
	</g>
	<circle
		cx={(building.x + building.w / 2).toFixed(1)}
		cy={(420 - building.h - 28).toFixed(1)}
		r="3"
		fill="var(--halo)"
		class="twinkle"
		opacity={night ? 0.9 : 0.35}
	/>
{/each}

<!-- lit windows -->
{#each WINDOWS as window, i (i)}
	<rect
		x={window.x.toFixed(1)}
		y={window.y.toFixed(1)}
		width="9"
		height="13"
		fill="var(--halo)"
		class="twinkle"
		opacity={windowOpacity}
	/>
{/each}

<!-- street trees in front of the near row -->
<g class="tree" transform="translate(310 420)">
	<path d="M-2.5 0 L-1.5 -18 L1.5 -18 L2.5 0 Z" fill="var(--tree)" />
	<circle cx="0" cy="-27" r="13" fill="var(--tree)" />
	<circle cx="-9" cy="-21" r="8" fill="var(--tree)" />
	<circle cx="9" cy="-22" r="9" fill="var(--tree)" />
</g>
<g class="tree" transform="translate(1075 420) scale(0.9)">
	<path d="M-2.5 0 L-1.5 -18 L1.5 -18 L2.5 0 Z" fill="var(--tree)" />
	<circle cx="0" cy="-27" r="13" fill="var(--tree)" />
	<circle cx="-9" cy="-21" r="8" fill="var(--tree)" />
	<circle cx="9" cy="-22" r="9" fill="var(--tree)" />
</g>

<!-- near row -->
{#each FRONT as building, i (i)}
	<rect
		x={building.x.toFixed(1)}
		y={(420 - building.h).toFixed(1)}
		width={building.w.toFixed(1)}
		height={building.h.toFixed(1)}
		fill="var(--hill-front)"
	/>
{/each}
