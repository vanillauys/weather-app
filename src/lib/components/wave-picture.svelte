<script lang="ts" module>
	import { profileAt } from '$lib/surf/wave-shape';

	/** The foot of the wave, in wave heights in front of the crest. */
	const FOOT = 1.2;
	type Part = 'wave' | 'foam' | 'mist' | 'lines' | 'spray' | 'chop';
	const kept = new Map<number, Record<Part, string>>();

	const line = (points: number[][]) =>
		points.map((point) => point.map((v) => v.toFixed(3)).join(' ')).join('L');

	/** A wave of 1 m. The picture scales it, so a new height needs no new shape. */
	function shapeFor(hollow: number) {
		const ready = kept.get(hollow);
		if (ready) return ready;
		const at = (along: number) => {
			const [x, y] = profileAt(along, 0.55, hollow);
			// The height counts from the trough, at the board of the surfer.
			const height = -(y + 0.18 * Math.min(1, Math.max(0, (x + 3.2) / 1.8)));
			// The front goes down to the water at the foot. The lip above it does not.
			const front = Math.min(1, Math.max(0, (along - 0.58) / 0.2));
			const calm = Math.min(1, Math.max(0, (FOOT - x) / 0.5));
			return [FOOT - x, height * (1 - front * (1 - calm))];
		};
		const points = Array.from({ length: 121 }, (_, i) => at(i / 120)).filter(([x]) => x > 0);
		const top = points.reduce((high, point) => (point[1] < high[1] ? point : high));

		/** A band of foam on the lip, with round lumps on its lower edge. */
		const [from, to] = hollow > 0.45 ? [0.29, 0.5] : [0.27, 0.56];
		const band = (thick: number, lumps: number) => {
			const outer: number[][] = [];
			const inner: number[][] = [];
			for (let i = 0; i <= 60; i++) {
				const u = i / 60;
				const t = from + (to - from) * u;
				const [x, y] = at(t);
				const [[ax, ay], [bx, by]] = [at(t - 0.006), at(t + 0.006)];
				const size = Math.hypot(bx - ax, by - ay) || 1;
				const [nx, ny] = [(by - ay) / size, -(bx - ax) / size];
				const round = Math.abs(Math.sin(u * Math.PI * lumps));
				const deep = thick * Math.sin(Math.PI * u) ** 0.6 * (0.55 + 0.45 * round);
				outer.push([x - nx * 0.012, y - ny * 0.012]);
				inner.push([x + nx * deep, y + ny * deep]);
			}
			return `M${line([...outer, ...inner.reverse()])}Z`;
		};
		const shape = {
			wave: `M${line(points)}L0 0H5.2Z`,
			foam: band(0.11, 7),
			mist: band(0.2, 5),
			// The water draws lines behind the crest.
			lines: [0.3, 0.62, 1]
				.map((behind) => {
					const [x, y] = points.findLast(([x]) => x > top[0] + behind)!;
					return `M${line([[x, y + 0.1]])}Q${(x + 0.16).toFixed(3)},${(y * 0.4).toFixed(3)} ${(x + 0.62).toFixed(3)},-.04`;
				})
				.join(''),
			// Wind from the land lifts the spray over the back of the wave.
			spray: [0, 0.16, 0.34]
				.map((behind, i) => {
					const [x, y] = points.findLast(([x]) => x > top[0] + behind)!;
					return `M${line([[x, y - 0.02]])}q.12,${-0.09 + i * 0.01} ${0.42 - i * 0.05},${-0.1 + i * 0.03}`;
				})
				.join(''),
			// Wind from the sea breaks the back of the wave into small white tops.
			chop: [0.3, 0.52, 0.8, 1.06, 1.45, 1.8]
				.map((behind, i) => {
					const [x, y] = points.findLast(([x]) => x > top[0] + behind)!;
					const wide = 0.13 - (i % 2) * 0.05;
					return `M${line([[x - 0.02, y + 0.03]])}q${wide / 2},-.075 ${wide},${wide * 0.3}q${-wide / 2},-.03 ${-wide},${-wide * 0.3}Z`;
				})
				.join('')
		};
		kept.set(hollow, shape);
		return shape;
	}
</script>

<script lang="ts">
	import type { WindState } from '$lib/surf/waves';

	interface Props {
		heightM: number;
		hollow: number;
		/** Pixels for each metre. */
		scale: number;
		wind: WindState;
	}
	let { heightM, hollow, scale, wind }: Props = $props();

	const id = $props.id();
	const shape = $derived(shapeFor(hollow));
	const size = $derived(heightM * scale);
</script>

<!-- The picture stands on the water. The text next to it says the same, so a screen reader skips it. -->
<svg width="100%" height="100%" overflow="visible" aria-hidden="true">
	<linearGradient {id} x1="0" x2="0" y1="0" y2="1">
		<stop offset="0" stop-color="#9adfce" />
		<stop offset=".5" stop-color="#2f8f96" />
		<stop offset="1" stop-color="#1b6076" />
	</linearGradient>
	<svg y="100%" overflow="visible">
		<g class="wave" style:transform={`translate(${scale * 0.7}px, 1px) scale(${size})`}>
			<path d={shape.wave} fill={`url(#${id})`} />
			<path class="lines" d={shape.lines} />
			<path d={shape.mist} fill="#d8f1ea" opacity=".55" />
			<path d={shape.foam} fill="#fdfcf8" />
			{#if wind === 'messy'}
				<path class="chop" d={shape.chop} />
			{:else if wind !== 'fairly clean'}
				<path class="spray" d={shape.spray} />
			{/if}
		</g>
		<!-- One unit is 1 cm. The surfer sits on the board and looks at the wave. The water hides the legs. -->
		<g transform={`scale(${scale / 100})`}>
			<path d="M-98 26C-50 6 50-6 110-37 76 8-40 28-98 26Z" fill="oklch(.66 .2 40)" />
			<path d="M-8-10 31-8 35 30" class="limb" stroke-width="14" />
			<path
				d="M-4-70C-13-67-17-59-18-47-19-36-18-26-20-14-21-5-15 0-7 0L6-5C4-18 7-29 9-42 11-55 10-64 3-69Z"
				fill="#14202b"
			/>
			<path d="M-1-66 3-76" class="limb skin" stroke-width="7.5" />
			<ellipse cx="4.5" cy="-81.5" rx="8" ry="9.5" class="skin" />
			<path d="M-3-74C-9-84-4-94 6-93.5 13-93 15-88 13-84.5 9-88 5-87.5 3-83 2-79 1-75-3-74Z" fill="#14202b" />
			<path d="M29-18 34-15" class="limb skin" stroke-width="6.5" />
			<path d="M-5-59 5-36" class="limb arm" stroke-width="9.5" />
			<path d="M5-36 28-19" class="limb arm" stroke-width="7.5" />
		</g>
	</svg>
</svg>

<style>
	svg {
		display: block;
	}
	.wave {
		scale: 1;
		transition:
			transform 250ms cubic-bezier(0.22, 1, 0.36, 1),
			scale 900ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	/* A new picture starts with a flat sea. */
	@starting-style {
		.wave {
			scale: 1 0;
		}
	}
	.lines {
		fill: none;
		stroke: #d8f1ea;
		stroke-width: 1.25px;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
		opacity: 0.45;
	}
	.spray {
		fill: none;
		stroke: #fdfcf8;
		stroke-width: 1.5px;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
		opacity: 0.75;
	}
	.chop {
		fill: #fdfcf8;
		opacity: 0.85;
	}
	.limb {
		fill: none;
		stroke: #14202b;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.arm {
		stroke: #22313d;
	}
	.skin {
		fill: #a8694a;
		stroke: #a8694a;
	}
	@media (prefers-reduced-motion: reduce) {
		.wave {
			transition: none;
		}
	}
</style>
