// bun scripts/coast/map.ts
// Draws the pictures of the surf map into static/surf/. It needs `cwebp` (libwebp).
// The coastline is from OpenStreetMap. The mountains and the sea floor are from Terrain Tiles.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { PICTURES } from '../../src/lib/surf/coast-map';
import { CACHE, heightsOf, mapX, mapY, type Heights } from './terrain';

type Colour = [number, number, number];
type Point = { lat: number; lon: number };

const OUT = 'static/surf';
const hex = (text: string): Colour =>
	[1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16)) as Colour;
const mix = (a: Colour, b: Colour, t: number): Colour => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];
const step = (from: number, to: number, value: number) => {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
};
/** A colour between the stops of a scale. */
function scale(stops: [number, Colour][], value: number): Colour {
	const next = stops.findIndex(([at]) => at >= value);
	if (next === 0) return stops[0][1];
	if (next === -1) return stops.at(-1)![1];
	const [[a, from], [b, to]] = [stops[next - 1], stops[next]];
	return mix(from, to, (value - a) / (b - a));
}

const LAND: [number, Colour][] = [
	[0, hex('#f3e7cd')],
	[150, hex('#ecdfc0')],
	[450, hex('#e2d3ae')],
	[900, hex('#d6c49c')],
	[1500, hex('#c8b38c')],
	[2200, hex('#b9a380')]
];
/** The sea gets darker in steps, as on a paper sea map. */
const SEA: [number, Colour][] = [
	[0, hex('#4fa3a6')],
	[30, hex('#3a8f98')],
	[60, hex('#2f818e')],
	[110, hex('#277485')],
	[180, hex('#1f667a')],
	[500, hex('#18566c')],
	[1500, hex('#13475d')],
	[3000, hex('#0f3b50')]
];
const FOAM = hex('#d9f0ea');

const coast = await coastline();

/** The coastline as closed shapes: the land, and each island. */
async function coastline(): Promise<Point[][]> {
	const path = join(CACHE, 'coastline.json');
	if (!existsSync(path)) {
		const query = '[out:json][timeout:90];way["natural"="coastline"](-37.5,14.5,-29.0,27.0);out geom;';
		const response = await fetch('https://overpass-api.de/api/interpreter', {
			method: 'POST',
			headers: { 'user-agent': 'coast-map-script' },
			body: new URLSearchParams({ data: query })
		});
		if (!response.ok) throw new Error(`Overpass answered ${response.status}.`);
		await mkdir(CACHE, { recursive: true });
		await writeFile(path, Buffer.from(await response.arrayBuffer()));
	}
	const { elements } = JSON.parse(await readFile(path, 'utf8')) as {
		elements: { nodes: number[]; geometry: Point[] }[];
	};
	// Join the ways at their ends. The land is always on the left side of a way.
	const starts = new Map(elements.map((way) => [way.nodes[0], way]));
	const ends = new Set(elements.map((way) => way.nodes.at(-1)!));
	const used = new Set<object>();
	const chains: { points: Point[]; closed: boolean }[] = [];
	for (const first of [...elements.filter((way) => !ends.has(way.nodes[0])), ...elements]) {
		if (used.has(first)) continue;
		const points: Point[] = [];
		let way: typeof first | undefined = first;
		let last = first.nodes[0];
		while (way && !used.has(way)) {
			used.add(way);
			points.push(...way.geometry);
			last = way.nodes.at(-1)!;
			way = starts.get(last);
		}
		chains.push({ points, closed: last === first.nodes[0] });
	}
	const open = chains.filter((chain) => !chain.closed && chain.points.length > 500);
	for (const { points } of open) {
		// The main land goes on to the north-east, outside of the pictures.
		points.push({ lat: points.at(-1)!.lat, lon: 40 }, { lat: -20, lon: 40 }, { lat: -20, lon: points[0].lon });
	}
	console.log(chains.length, 'shapes,', open.length, 'main land');
	return [...open, ...chains.filter((chain) => chain.closed)].map((chain) => chain.points);
}

/** The part of each pixel that is land, 0 to 1. */
function landOf({ left, top, width, height, zoom }: Heights): Float32Array {
	const FINE = 4;
	const land = new Float32Array(width * height);
	const crossings: number[][] = Array.from({ length: height * FINE }, () => []);
	for (const shape of coast) {
		const at = shape.map(({ lat, lon }) => [mapX(lon, zoom) - left, (mapY(lat, zoom) - top) * FINE]);
		for (let i = 0; i < at.length; i++) {
			const [[ax, ay], [bx, by]] = [at[i], at[(i + 1) % at.length]];
			if (ay === by) continue;
			const [low, high] = ay < by ? [ay, by] : [by, ay];
			for (let y = Math.max(0, Math.ceil(low - 0.5)); y < Math.min(crossings.length, high - 0.5); y++) {
				crossings[y].push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
			}
		}
	}
	crossings.forEach((row, fine) => {
		row.sort((a, b) => a - b);
		const y = Math.floor(fine / FINE) * width;
		for (let i = 0; i + 1 < row.length; i += 2) {
			const [from, to] = [Math.max(0, row[i]), Math.min(width, row[i + 1])];
			for (let x = Math.floor(from); x < to; x++) {
				land[y + x] += (Math.min(to, x + 1) - Math.max(from, x)) / FINE;
			}
		}
	});
	return land;
}

/** Three box blurs are almost a Gauss blur. */
function blur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
	const r = Math.max(1, Math.round(radius));
	let from = values;
	for (let pass = 0; pass < 3; pass++) {
		for (const [count, length, jump, next] of [
			[height, width, 1, width],
			[width, height, width, 1]
		]) {
			const to = new Float32Array(from.length);
			for (let row = 0; row < count; row++) {
				const at = (i: number) => from[row * next + Math.min(length - 1, Math.max(0, i)) * jump];
				let sum = 0;
				for (let i = -r; i <= r; i++) sum += at(i);
				for (let i = 0; i < length; i++) {
					to[row * next + i * jump] = sum / (r * 2 + 1);
					sum += at(i + r + 1) - at(i - r);
				}
			}
			from = to;
		}
	}
	return from;
}

for (const { file, west, east, north, south, zoom } of PICTURES) {
	const heights = await heightsOf({ west, east, north, south }, zoom);
	const { width, height, metres } = heights;
	const land = landOf(heights);
	const metresPerPx = (156_543 * Math.cos((33.8 * Math.PI) / 180)) / 2 ** zoom;

	const ground = blur(metres.map((h) => Math.max(0, h)), width, height, zoom > 9 ? 1 : 0.5);
	// Only the wide tiles have the depth of the sea.
	const sea8 = await heightsOf({ west: west - 0.1, east: east + 0.1, north: north + 0.1, south: south - 0.1 }, 8);
	const deep = blur(sea8.metres.map((h) => Math.max(0, -h)), sea8.width, sea8.height, 5);
	const size8 = 2 ** (8 - zoom);
	const depth = Float32Array.from({ length: width * height }, (_, i) => {
		const x = ((i % width) + 0.5 + heights.left) * size8 - sea8.left - 0.5;
		const y = (Math.floor(i / width) + 0.5 + heights.top) * size8 - sea8.top - 0.5;
		const [a, b] = [Math.floor(x), Math.floor(y)];
		const at = (dx: number, dy: number) => deep[(b + dy) * sea8.width + a + dx];
		return (
			(at(0, 0) * (1 - (x - a)) + at(1, 0) * (x - a)) * (1 - (y - b)) +
			(at(0, 1) * (1 - (x - a)) + at(1, 1) * (x - a)) * (y - b)
		);
	});
	const shore = blur(land, width, height, 1500 / metresPerPx);
	const surf = blur(land, width, height, 260 / metresPerPx);

	const png = new PNG({ width, height });
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const i = y * width + x;
			const at = (dx: number, dy: number) =>
				ground[Math.min(height - 1, Math.max(0, y + dy)) * width + Math.min(width - 1, Math.max(0, x + dx))];
			// The light comes from the north-west.
			const slopeX = (at(1, 0) - at(-1, 0)) / (2 * metresPerPx);
			const slopeY = (at(0, 1) - at(0, -1)) / (2 * metresPerPx);
			const relief = (slopeX + slopeY) * (zoom > 9 ? 2.6 : 4.4);
			const light = relief / Math.sqrt(1 + relief * relief);
			let earth = scale(LAND, ground[i]);
			// Bushes grow on the slopes of the mountains. The plains are dry.
			const steep = Math.hypot(slopeX, slopeY) * (zoom > 9 ? 1 : 2.2);
			earth = mix(earth, hex('#a9ad84'), step(0.03, 0.28, steep) * 0.7);
			earth = light < 0 ? mix(earth, hex('#5d5343'), -light * 0.7) : mix(earth, hex('#fff8e6'), light * 0.55);

			// Steps of depth, with a soft edge between two steps.
			const levels = SEA.map(([metre]) => metre);
			let step_ = 0;
			for (let k = 1; k < levels.length; k++) {
				const edge = Math.max(4, levels[k] * 0.06);
				step_ += step(levels[k] - edge, levels[k] + edge, depth[i]);
			}
			let sea = scale(SEA.map(([, colour], k) => [k, colour]), step_);
			sea = mix(sea, hex('#5fb3b0'), step(0.04, 0.6, shore[i]) * 0.55);
			sea = mix(sea, FOAM, step(0.2, 0.62, surf[i]) * 0.75);

			const colour = mix(sea, earth, Math.min(1, land[i]));
			png.data.set([...colour.map(Math.round), 255], i * 4);
		}
	}
	await mkdir(OUT, { recursive: true });
	const raw = join(CACHE, `${file}.png`);
	await writeFile(raw, PNG.sync.write(png));
	execFileSync('cwebp', ['-quiet', '-q', '72', '-m', '6', '-sharp_yuv', raw, '-o', `${OUT}/${file}.webp`]);
	console.log(file, `${width} x ${height}`);
}
