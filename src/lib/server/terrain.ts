import { gzipSync } from 'node:zlib';
import { PNG } from 'pngjs';
import type { Place } from '$lib/entities/weather';
import { GRID, HEADER, RADIUS_M } from '$lib/places/terrain-format';

// The open Mapzen elevation tiles on AWS. They need no key.
const TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const TILE_SIZE = 256;
const EQUATOR_M_PER_PX = 156543.03;
const MAX_CACHED = 200;

const cache = new Map<Place['id'], Promise<Uint8Array<ArrayBuffer>>>();

/** The gzipped relief of a place. See terrain-format.ts for the layout. */
export function getTerrain(place: Place): Promise<Uint8Array<ArrayBuffer>> {
	const cached = cache.get(place.id);
	if (cached) return cached;
	if (cache.size >= MAX_CACHED) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	const pending = buildTerrain(place);
	cache.set(place.id, pending);
	pending.catch(() => cache.delete(place.id));
	return pending;
}

async function buildTerrain(place: Place): Promise<Uint8Array<ArrayBuffer>> {
	const raw = repairSpikes(await sampleHeights(place));
	const water = findWater(raw, place.elevationM);
	const heights = smoothLand(raw, water);
	const depth = shoreDistance(water);

	let min = Infinity;
	let max = -Infinity;
	for (const height of heights) {
		if (height < min) min = height;
		if (height > max) max = height;
	}
	const cells = GRID * GRID;
	const buffer = new ArrayBuffer(HEADER + cells * 2 + cells);
	new Float32Array(buffer, 0, 3).set([min, max, raw[heights.indexOf(max)]]);
	const packed = new Uint16Array(buffer, HEADER, cells);
	const span = Math.max(1e-3, max - min);
	for (let i = 0; i < cells; i++) packed[i] = Math.round(((heights[i] - min) / span) * 65535);
	new Uint8Array(buffer, HEADER + cells * 2, cells).set(depth);
	return gzipSync(new Uint8Array(buffer));
}

/** Read a square of elevations, in metres, with the place at the centre. */
async function sampleHeights(place: Place): Promise<Float32Array> {
	// The web map has no tiles near the poles.
	const lat = Math.min(84.9, Math.max(-84.9, place.lat));
	const cos = Math.cos((lat * Math.PI) / 180);
	const zoom = Math.max(0, Math.min(13, Math.round(Math.log2((EQUATOR_M_PER_PX * cos) / 65))));
	const world = 2 ** zoom * TILE_SIZE;
	const sin = Math.sin((lat * Math.PI) / 180);
	const centreX = ((place.lon + 180) / 360) * world;
	const centreY = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world;
	const radiusPx = RADIUS_M / ((EQUATOR_M_PER_PX * cos) / 2 ** zoom);

	const tileCount = 2 ** zoom;
	const tiles = new Map<string, Uint8Array>();
	const jobs: Promise<void>[] = [];
	const first = (centre: number) => Math.floor((centre - radiusPx) / TILE_SIZE);
	const last = (centre: number) => Math.floor((centre + radiusPx + 1) / TILE_SIZE);
	for (let ty = first(centreY); ty <= last(centreY); ty++) {
		if (ty < 0 || ty >= tileCount) continue;
		for (let tx = first(centreX); tx <= last(centreX); tx++) {
			const wrapped = ((tx % tileCount) + tileCount) % tileCount;
			jobs.push(
				fetchTile(zoom, wrapped, ty).then((pixels) => {
					tiles.set(`${tx},${ty}`, pixels);
				})
			);
		}
	}
	await Promise.all(jobs);

	const heightAt = (x: number, y: number): number => {
		const pixels = tiles.get(`${Math.floor(x / TILE_SIZE)},${Math.floor(y / TILE_SIZE)}`);
		if (!pixels) return 0;
		const column = ((x % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
		const k = ((y % TILE_SIZE) * TILE_SIZE + column) * 4;
		return pixels[k] * 256 + pixels[k + 1] + pixels[k + 2] / 256 - 32768;
	};

	const heights = new Float32Array(GRID * GRID);
	for (let j = 0; j < GRID; j++) {
		const y = centreY + ((j / (GRID - 1)) * 2 - 1) * radiusPx;
		const y0 = Math.floor(y);
		for (let i = 0; i < GRID; i++) {
			const x = centreX + ((i / (GRID - 1)) * 2 - 1) * radiusPx;
			const x0 = Math.floor(x);
			const fx = x - x0;
			const top = heightAt(x0, y0) * (1 - fx) + heightAt(x0 + 1, y0) * fx;
			const bottom = heightAt(x0, y0 + 1) * (1 - fx) + heightAt(x0 + 1, y0 + 1) * fx;
			heights[j * GRID + i] = top * (1 - (y - y0)) + bottom * (y - y0);
		}
	}
	return heights;
}

async function fetchTile(zoom: number, x: number, y: number): Promise<Uint8Array> {
	const response = await fetch(`${TILE_URL}/${zoom}/${x}/${y}.png`);
	if (!response.ok) throw new Error(`Elevation tile ${zoom}/${x}/${y}: ${response.status}`);
	return PNG.sync.read(Buffer.from(await response.arrayBuffer())).data;
}

/**
 * Some coasts have false points of up to 4 km next to the sea. A step of
 * more than 250 m between two cells is steeper than any real wall of rock,
 * so give each such area the median of the good cells around it.
 */
function repairSpikes(heights: Float32Array): Float32Array {
	const bad = new Set<number>();
	const around = (cell: number, reach: number, visit: (cell: number) => void) => {
		const x = cell % GRID;
		const y = Math.floor(cell / GRID);
		for (let j = Math.max(0, y - reach); j <= Math.min(GRID - 1, y + reach); j++) {
			for (let i = Math.max(0, x - reach); i <= Math.min(GRID - 1, x + reach); i++) {
				visit(j * GRID + i);
			}
		}
	};
	for (let cell = 0; cell < heights.length; cell++) {
		if (neighbours(cell).some((next) => Math.abs(heights[next] - heights[cell]) > 250)) {
			around(cell, 3, (near) => bad.add(near));
		}
	}
	const repaired = Float32Array.from(heights);
	for (const cell of bad) {
		const good: number[] = [];
		around(cell, 6, (near) => {
			if (!bad.has(near)) good.push(heights[near]);
		});
		good.sort((a, b) => a - b);
		repaired[cell] = good[good.length >> 1] ?? 0;
	}
	return repaired;
}

/**
 * Find the sea and the lakes. The elevation data has no water layer, but
 * its water surfaces are exactly flat, so a large flat area is water.
 * Some coasts have sea floor data instead. There, a depth below 8 m marks
 * the sea, and the sea then grows a short distance to its shore.
 */
function findWater(heights: Float32Array, placeElevationM: number): Uint8Array {
	const cells = heights.length;
	const water = new Uint8Array(cells);
	const seen = new Uint8Array(cells);
	for (let start = 0; start < cells; start++) {
		if (seen[start]) continue;
		seen[start] = 1;
		const area = [start];
		for (let head = 0; head < area.length; head++) {
			for (const next of neighbours(area[head])) {
				if (!seen[next] && Math.abs(heights[next] - heights[area[head]]) < 0.004) {
					seen[next] = 1;
					area.push(next);
				}
			}
		}
		const level = heights[start];
		const minimumArea = Math.abs(level) < 0.6 ? 60 : level < 0 && level > -3 ? 300 : 1600;
		if (area.length >= minimumArea) for (const cell of area) water[cell] = 1;
	}

	if (placeElevationM > -20) {
		let edge: number[] = [];
		for (let i = 0; i < cells; i++) {
			if (!water[i] && heights[i] < -8) {
				water[i] = 1;
				edge.push(i);
			}
		}
		for (let step = 0; step < 8; step++) {
			const grown: number[] = [];
			for (const cell of edge) {
				for (const next of neighbours(cell)) {
					if (!water[next] && heights[next] < 0) {
						water[next] = 1;
						grown.push(next);
					}
				}
			}
			edge = grown;
		}
		for (let i = 0; i < cells; i++) if (water[i] && heights[i] < 0) heights[i] = 0;
	}
	return water;
}

function neighbours(cell: number): number[] {
	const x = cell % GRID;
	const found: number[] = [];
	if (x > 0) found.push(cell - 1);
	if (x < GRID - 1) found.push(cell + 1);
	if (cell >= GRID) found.push(cell - GRID);
	if (cell < GRID * (GRID - 1)) found.push(cell + GRID);
	return found;
}

/** Remove the sensor noise from the land with one 3 x 3 binomial pass. */
function smoothLand(heights: Float32Array, water: Uint8Array): Float32Array {
	const smooth = Float32Array.from(heights);
	for (let y = 1; y < GRID - 1; y++) {
		for (let x = 1; x < GRID - 1; x++) {
			const i = y * GRID + x;
			if (water[i]) continue;
			let sum = 0;
			for (let dy = -1; dy <= 1; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					sum += heights[i + dy * GRID + dx] * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
				}
			}
			smooth[i] = sum / 16;
		}
	}
	return smooth;
}

/** Distance from the shore in half cells: 0 is land, 255 is open water. */
function shoreDistance(water: Uint8Array): Uint8Array {
	const distance = new Float32Array(water.length);
	for (let i = 0; i < water.length; i++) distance[i] = water[i] ? 1e4 : 0;
	const relax = (i: number, x: number, dx: number, dy: number, cost: number) => {
		const j = i + dx + dy * GRID;
		if (x + dx < 0 || x + dx >= GRID || j < 0 || j >= distance.length) return;
		distance[i] = Math.min(distance[i], distance[j] + cost);
	};
	for (let i = 0; i < distance.length; i++) {
		const x = i % GRID;
		relax(i, x, -1, 0, 1);
		relax(i, x, 0, -1, 1);
		relax(i, x, -1, -1, Math.SQRT2);
		relax(i, x, 1, -1, Math.SQRT2);
	}
	for (let i = distance.length - 1; i >= 0; i--) {
		const x = i % GRID;
		relax(i, x, 1, 0, 1);
		relax(i, x, 0, 1, 1);
		relax(i, x, 1, 1, Math.SQRT2);
		relax(i, x, -1, 1, Math.SQRT2);
	}
	return Uint8Array.from(distance, (value) => Math.min(255, Math.round(value * 2)));
}
