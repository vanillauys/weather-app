// bun scripts/coast/rays.ts
// Calculates src/lib/server/rays.json: how much of the waves in open sea gets to each beach.
// It follows the waves back from the beach to the open sea (O'Reilly and Guza, 1993).
// Shallow water bends a wave, and land stops it.
// The coastline is from OpenStreetMap. The depths are from the GEBCO_2025 Grid.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SPOTS, type SurfSpot } from '../../src/lib/surf/spots';
import { coastline } from './coastline';
import { CACHE } from './terrain';

const GEBCO_URL =
	'https://dap.ceda.ac.uk/thredds/dodsC/bodc/gebco/global/gebco_2025/ice_surface_elevation/netcdf/GEBCO_2025.nc.dods';
const OUT = 'src/lib/server/rays.json';
const G = 9.81;
const RAD = Math.PI / 180;
const LAT_M = 111_200;
const lonM = (lat: number) => 111_320 * Math.cos(lat * RAD);

/** The places in open sea where the app reads the wave forecast. */
const SEAS = [
	[-32.5, 17.4],
	[-33.4, 17.6],
	[-34.0, 18.0],
	[-34.6, 18.3],
	[-34.8, 19.1],
	[-34.8, 20.9],
	[-34.6, 22.2],
	[-34.5, 23.2]
];
const PERIODS = [4, 7, 10, 13, 16];
const DIRECTION_STEP = 15;
const DIRECTIONS = Array.from({ length: 360 / DIRECTION_STEP }, (_, i) => i * DIRECTION_STEP);

// ---- the grids: row 0 is the south edge, and column 0 is the west edge ----

/** The part of the GEBCO grid around the beaches. It has 240 cells for each degree. */
const CELL = 1 / 240;
const [ROW, COL, ROWS, COLS] = [13_212, 47_376, 720, 1584];
const [SOUTH, WEST] = [ROW * CELL - 90, COL * CELL - 180];
/** The land and the sea next to a beach have smaller cells. */
const FINE = 4;
const SMALL = CELL / FINE;

const sea = await depths();
const land = await landCells();

async function depths(): Promise<Float32Array> {
	const path = join(CACHE, 'gebco.dods');
	if (!existsSync(path)) {
		const range = `[${ROW}:1:${ROW + ROWS - 1}][${COL}:1:${COL + COLS - 1}]`;
		const response = await fetch(`${GEBCO_URL}?${encodeURIComponent(`elevation.elevation${range}`)}`);
		if (!response.ok) throw new Error(`CEDA answered ${response.status}.`);
		await mkdir(CACHE, { recursive: true });
		await writeFile(path, Buffer.from(await response.arrayBuffer()));
	}
	const file = await readFile(path);
	const start = file.indexOf('Data:\n') + 'Data:\n'.length + 8;
	const raw = Int32Array.from({ length: ROWS * COLS }, (_, i) => -file.readInt32BE(start + i * 4));
	// One wrong sounding makes a false hole, so each cell gets the median of the sea around it.
	return Float32Array.from(raw, (depth, i) => {
		if (depth <= 0) return 0;
		const near = [-1, 0, 1]
			.flatMap((y) => [-1, 0, 1].map((x) => raw[i + y * COLS + x]))
			.filter((other) => other > 0)
			.sort((a, b) => a - b);
		return near[near.length >> 1];
	});
}

/** 1 for each small cell of land. */
async function landCells(): Promise<Uint8Array> {
	const [height, width] = [ROWS * FINE, COLS * FINE];
	const cells = new Uint8Array(height * width);
	const crossings: number[][] = Array.from({ length: height }, () => []);
	for (const shape of await coastline()) {
		const at = shape.map(({ lat, lon }) => [(lon - WEST) / SMALL, (lat - SOUTH) / SMALL - 0.5]);
		at.forEach(([x, y], i) => {
			const [nextX, nextY] = at[(i + 1) % at.length];
			const last = Math.min(height, Math.ceil(Math.max(y, nextY)));
			for (let row = Math.max(0, Math.ceil(Math.min(y, nextY))); row < last; row++) {
				crossings[row].push(x + ((nextX - x) * (row - y)) / (nextY - y));
			}
		});
	}
	crossings.forEach((row, y) => {
		const inside = row.sort((a, b) => a - b).map((x) => Math.min(width, Math.max(0, Math.round(x))));
		for (let i = 0; i + 1 < inside.length; i += 2) cells.fill(1, y * width + inside[i], y * width + inside[i + 1]);
	});
	return cells;
}

type Position = { lat: number; lon: number };
const isLand = ({ lat, lon }: Position) =>
	land[Math.floor((lat - SOUTH) / SMALL) * COLS * FINE + Math.floor((lon - WEST) / SMALL)] === 1;
const move = ({ lat, lon }: Position, deg: number, m: number): Position => ({
	lat: lat + (m * Math.cos(deg * RAD)) / LAT_M,
	lon: lon + (m * Math.sin(deg * RAD)) / lonM(lat)
});

interface Grid {
	/** The first cell, and the size of a cell in degrees. */
	south: number;
	west: number;
	cell: number;
	rows: number;
	cols: number;
	depth: Float32Array;
}
const COARSE: Grid = { south: SOUTH, west: WEST, cell: CELL, rows: ROWS, cols: COLS, depth: sea };

/** The depth, and its change for each metre to the east and to the north. Null outside the grid. */
function depthIn({ south, west, cell, rows, cols, depth }: Grid, { lat, lon }: Position) {
	const [x, y] = [(lon - west) / cell - 0.5, (lat - south) / cell - 0.5];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	if (i < 1 || j < 1 || i > cols - 3 || j > rows - 3) return null;
	const [u, v] = [x - i, y - j];
	const [a, b, c, d] = [0, 1, cols, cols + 1].map((step) => depth[j * cols + i + step]);
	return {
		m: Math.max(0.3, (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v),
		east: ((b - a) * (1 - v) + (d - c) * v) / (cell * lonM(lat)),
		north: ((c - a) * (1 - u) + (d - b) * u) / (cell * LAT_M)
	};
}

/**
 * The sea floor 12 km around a beach. GEBCO has one depth for each 450 m, so it
 * is not correct next to the coast. This grid starts with depth 0 at the real
 * coast, and has the depths of GEBCO from 600 m out. The water between is smooth.
 */
function floorOf(spot: SurfSpot): Grid {
	const SIZE = 221;
	const row = Math.floor((spot.lat - SOUTH) / SMALL) - (SIZE >> 1);
	const col = Math.floor((spot.lon - WEST) / SMALL) - (SIZE >> 1);
	const grid = { south: SOUTH + row * SMALL, west: WEST + col * SMALL, cell: SMALL, rows: SIZE, cols: SIZE };
	const depth = new Float32Array(SIZE * SIZE);
	const fixed = new Uint8Array(SIZE * SIZE);
	const dry = (x: number, y: number) => land[(y + row) * COLS * FINE + x + col] === 1;
	const OPEN = 6;
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE; x++) {
			const i = y * SIZE + x;
			if (dry(x, y)) {
				fixed[i] = 1;
				continue;
			}
			const here = { lat: grid.south + (y + 0.5) * SMALL, lon: grid.west + (x + 0.5) * SMALL };
			depth[i] = depthIn(COARSE, here)!.m;
			const edge = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y) < 2;
			const middle = (x + col) % FINE === 2 && (y + row) % FINE === 2;
			if (!edge && !middle) continue;
			let open = true;
			for (let v = -OPEN; v <= OPEN && open && !edge; v++) {
				for (let u = -OPEN; u <= OPEN; u++) {
					const inside = x + u >= 0 && y + v >= 0 && x + u < SIZE && y + v < SIZE;
					if (inside && u * u + v * v <= OPEN * OPEN && dry(x + u, y + v)) open = false;
				}
			}
			if (open) fixed[i] = 1;
		}
	}
	for (let round = 0; round < 500; round++) {
		for (let i = SIZE; i < SIZE * (SIZE - 1); i++) {
			if (fixed[i]) continue;
			depth[i] += 1.6 * ((depth[i - 1] + depth[i + 1] + depth[i - SIZE] + depth[i + SIZE]) / 4 - depth[i]);
		}
	}
	return { ...grid, depth };
}

// ---- the waves ----

/** The speed of a wave, the speed of its energy, and the wave number (linear theory). */
function speedAt(periodS: number, depthM: number) {
	const w = (2 * Math.PI) / periodS;
	let k = (w * w) / G / Math.sqrt(Math.tanh((w * w * depthM) / G));
	for (let i = 0; i < 8; i++) {
		const t = Math.tanh(k * depthM);
		k -= (G * k * t - w * w) / (G * t + G * k * depthM * (1 - t * t));
	}
	const kd = k * depthM;
	return { c: w / k, energy: (w / k / 2) * (1 + (kd > 30 ? 0 : (2 * kd) / Math.sinh(2 * kd))), k };
}

const DEPTH_STEP = 0.25;
/** For each depth: the change of the speed, and the energy that the sea floor takes for each metre. */
const TABLES = PERIODS.map((periodS) => {
	const w = (2 * Math.PI) / periodS;
	return Array.from({ length: 2000 }, (_, i) => {
		const depthM = Math.max(1, i) * DEPTH_STEP;
		const { c, energy, k } = speedAt(periodS, depthM);
		const deeper = speedAt(periodS, depthM + DEPTH_STEP).c;
		return {
			turn: (deeper - c) / DEPTH_STEP / c,
			// Friction on sand (JONSWAP).
			loss: k * depthM > 15 ? 0 : (0.038 * w * w) / (G * G * Math.sinh(k * depthM) ** 2 * energy)
		};
	});
});

/** Follow a wave back to the edge of the grid. Null when it comes from land. */
function trace(floor: Grid, from: Position, fromDeg: number, table: (typeof TABLES)[number]) {
	let at = from;
	let angle = (90 - fromDeg) * RAD;
	let lost = 0;
	for (let gone = 0; gone < 250_000; ) {
		const depth = depthIn(floor, at) ?? depthIn(COARSE, at);
		if (!depth) return { fromDeg: 90 - angle / RAD, left: Math.exp(-lost) };
		if (isLand(at)) return null;
		const { turn, loss } = table[Math.min(table.length - 1, Math.round(depth.m / DEPTH_STEP))];
		const step = depth.m < 15 ? 40 : depth.m < 40 ? 80 : 150;
		const bend = (a: number) => turn * (Math.sin(a) * depth.east - Math.cos(a) * depth.north) * step;
		const change = bend(angle + bend(angle) / 2);
		at = move(at, 90 - (angle + change / 2) / RAD, step);
		angle += change;
		lost += loss * step;
		gone += step;
	}
	return null;
}

/** Waves come from a range of directions. Long waves have a small range. */
function spreadOf(periodS: number) {
	const power = Math.min(25, Math.max(4, 4 + ((periodS - 5) * 21) / 9));
	const part = (offDeg: number) => Math.abs(Math.cos((offDeg * RAD) / 2)) ** power;
	const sum = Array.from({ length: 360 }, (_, deg) => part(deg)).reduce((a, b) => a + b) * RAD;
	return (offDeg: number) => part(offDeg) / sum;
}

/** The first place in front of the beach with this depth, and its distance from the sand. */
function placeAt(spot: SurfSpot, floor: Grid, depthM: number) {
	let sandM = -500;
	for (let m = -500; m < 700; m += 10) if (isLand(move(spot, spot.facingDeg, m))) sandM = m;
	for (let m = sandM + 10; ; m += 10) {
		const at = move(spot, spot.facingDeg, m);
		if (depthIn(floor, at)!.m >= depthM) return { at, outM: m - sandM };
	}
}

const START_M = 5;
const STEP_DEG = 2;

const spots = SPOTS.map((spot) => {
	const floor = floorOf(spot);
	const { at, outM } = placeAt(spot, floor, START_M);
	const starts = [-150, 0, 150].map((m) => move(at, spot.facingDeg + 90, m)).filter((start) => !isLand(start));
	const reach = PERIODS.map((periodS, p) => {
		const spread = spreadOf(periodS);
		const flow = DIRECTIONS.map(() => 0);
		const straight = DIRECTIONS.map(() => 0);
		for (let off = -88; off <= 88; off += STEP_DEG) {
			const onshore = Math.cos(off * RAD) * STEP_DEG * RAD;
			DIRECTIONS.forEach((deg, i) => (straight[i] += onshore * spread(spot.facingDeg + off - deg)));
			for (const start of starts) {
				const ray = trace(floor, start, spot.facingDeg + off, TABLES[p]);
				if (!ray) continue;
				const slower = speedAt(periodS, 1000).c / speedAt(periodS, depthIn(floor, start)!.m).c;
				const part = (onshore * slower * ray.left) / starts.length;
				DIRECTIONS.forEach((deg, i) => (flow[i] += part * spread(ray.fromDeg - deg)));
			}
		}
		// The depths are too coarse for a place that collects waves. So a beach never
		// gets more than a straight coast, or than half of the height behind land.
		return flow.map((value, i) => Math.round(100 * Math.sqrt(Math.min(value, Math.max(0.25, straight[i])))));
	});
	const front = move(spot, spot.facingDeg, 25_000);
	const far = ([lat, lon]: number[]) => Math.hypot(lat - front.lat, (lon - front.lon) * Math.cos(lat * RAD));
	const nearest = SEAS.reduce((best, place, i) => (far(place) < far(SEAS[best]) ? i : best), 0);
	console.log(spot.name, `${START_M} m deep at ${outM} m`, reach.map((row) => Math.max(...row)).join(' '));
	// A beach of sand has the depth A x distance^(2/3) (Dean, 1991). A is 0.06 to 0.2 for real sand.
	const sand = Math.min(0.2, Math.max(0.06, START_M / outM ** (2 / 3)));
	return [spot.id, { sea: nearest, sand: Number(sand.toFixed(3)), reach }];
});

const lines = spots.map((spot) => `\t\t${JSON.stringify(spot[0])}: ${JSON.stringify(spot[1])}`);
await writeFile(
	OUT,
	`{\n\t"seas": ${JSON.stringify(SEAS)},\n\t"periods": ${JSON.stringify(PERIODS)},\n\t"spots": {\n${lines.join(',\n')}\n\t}\n}\n`
);
