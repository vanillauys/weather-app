<script lang="ts" module>
	import { mulberry32 } from '$lib/weather/rng';

	const WIDTH = 1440;
	const HEIGHT = 420;

	// The front ridge the trees stand on.
	function ridgeY(x: number): number {
		return 352 - 20 * Math.sin(x / 210) - 8 * Math.sin(x / 83);
	}

	function buildFrontPath(): string {
		const points: string[] = [`M0 ${HEIGHT}`, `L0 ${ridgeY(0).toFixed(1)}`];
		for (let x = 20; x <= WIDTH; x += 20) {
			points.push(`L${x} ${ridgeY(x).toFixed(1)}`);
		}
		points.push(`L${WIDTH} ${HEIGHT} Z`);
		return points.join(' ');
	}

	const FRONT_PATH = buildFrontPath();

	// Back ridge: the flat-top mountain - a nod to Table Mountain.
	const BACK_PATH = [
		`M0 ${HEIGHT} L0 300`,
		'C 120 285, 210 250, 320 240 C 400 232, 440 205, 520 175',
		'L560 120 L590 96 L640 90 L840 88 L880 94 L910 130 L960 190',
		'C 1040 235, 1130 245, 1230 252 C 1320 258, 1390 272, 1440 282',
		`L1440 ${HEIGHT} Z`
	].join(' ');

	const MID_PATH = [
		`M0 ${HEIGHT} L0 330`,
		'C 160 315, 260 292, 420 296 C 580 300, 660 276, 820 280',
		'C 980 284, 1080 302, 1220 306 C 1330 309, 1400 318, 1440 322',
		`L1440 ${HEIGHT} Z`
	].join(' ');

	type TreeType = 'pine' | 'cypress' | 'bush';

	const rand = mulberry32(29);
	const TREE_XS = [80, 195, 330, 470, 640, 810, 980, 1130, 1265, 1380];
	const TREE_TYPES: TreeType[] = [
		'cypress',
		'pine',
		'bush',
		'pine',
		'cypress',
		'bush',
		'pine',
		'cypress',
		'pine',
		'bush'
	];
	const TREES = TREE_XS.map((x, i) => ({
		x,
		y: ridgeY(x) + 4,
		scale: 0.8 + rand() * 0.5,
		type: TREE_TYPES[i]
	}));
</script>

<path d={BACK_PATH} fill="var(--hill-back)" />
<path d={MID_PATH} fill="var(--hill-mid)" />
{#each TREES as tree, i (i)}
	<g
		class="tree"
		transform={`translate(${tree.x} ${tree.y.toFixed(1)}) scale(${tree.scale.toFixed(2)})`}
	>
		{#if tree.type === 'pine'}
			<path d="M-2.6 0 L-1.2 -30 L1.2 -30 L2.6 0 Z" fill="var(--tree)" />
			<path
				d="M-1.5 -26 C -10 -30, -16 -36, -18 -42 M1.5 -26 C 9 -31, 14 -36, 16 -43"
				fill="none"
				stroke="var(--tree)"
				stroke-width="2"
				stroke-linecap="round"
			/>
			<path
				d="M-30 -38 C -34 -50, -20 -58, -8 -56 C -2 -62, 14 -62, 20 -54 C 32 -52, 34 -42, 24 -38 C 16 -33, -16 -33, -30 -38 Z"
				fill="var(--tree)"
			/>
		{:else if tree.type === 'cypress'}
			<path
				d="M0 -66 C 5.5 -52, 6.5 -36, 5 -20 C 4 -10, 3 -4, 2.4 0 L-2.4 0 C -3 -6, -4 -12, -5 -20 C -6.5 -36, -5.5 -52, 0 -66 Z"
				fill="var(--tree)"
			/>
		{:else}
			<path d="M-13 0 C -16 -8, -10 -15, -3 -14 C 0 -19, 9 -18, 11 -12 C 16 -10, 15 -3, 10 0 Z" fill="var(--tree)" />
		{/if}
	</g>
{/each}
<path d={FRONT_PATH} fill="var(--hill-front)" />
