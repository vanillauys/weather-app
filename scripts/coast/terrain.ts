// Heights of the land and depths of the sea, from the open Terrain Tiles on AWS.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';

const TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const TILE = 256;
export const CACHE = join(tmpdir(), 'surf-coast');

/** The position on the web map, in pixels of a zoom level. */
export const mapX = (lon: number, zoom: number) => ((lon + 180) / 360) * TILE * 2 ** zoom;
export const mapY = (lat: number, zoom: number) => {
	const sin = Math.sin((lat * Math.PI) / 180);
	return (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * TILE * 2 ** zoom;
};

const tiles = new Map<string, Promise<Float32Array>>();

function tile(zoom: number, x: number, y: number): Promise<Float32Array> {
	const name = `${zoom}-${x}-${y}.png`;
	let ready = tiles.get(name);
	if (!ready) tiles.set(name, (ready = load(name, `${TILE_URL}/${zoom}/${x}/${y}.png`)));
	return ready;
}

let busy = 0;
const waiting: (() => void)[] = [];

/** At most 16 downloads at the same time. */
async function download(url: string): Promise<Buffer> {
	if (busy >= 16) await new Promise<void>((go) => waiting.push(go));
	busy++;
	try {
		const response = await fetch(url);
		if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
		return Buffer.from(await response.arrayBuffer());
	} finally {
		busy--;
		waiting.shift()?.();
	}
}

async function load(name: string, url: string): Promise<Float32Array> {
	const path = join(CACHE, name);
	if (!existsSync(path)) {
		const png = await download(url);
		await mkdir(CACHE, { recursive: true });
		await writeFile(path, png);
	}
	const { data } = PNG.sync.read(await readFile(path));
	return Float32Array.from(
		{ length: TILE * TILE },
		(_, i) => data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768
	);
}

export interface Box {
	west: number;
	east: number;
	north: number;
	south: number;
}

export interface Heights {
	zoom: number;
	/** The first pixel on the web map. */
	left: number;
	top: number;
	width: number;
	height: number;
	metres: Float32Array;
}

/** All the heights inside a box. One value for each pixel of the zoom level. */
export async function heightsOf(box: Box, zoom: number): Promise<Heights> {
	const [left, top] = [Math.floor(mapX(box.west, zoom)), Math.floor(mapY(box.north, zoom))];
	const width = Math.ceil(mapX(box.east, zoom)) - left;
	const height = Math.ceil(mapY(box.south, zoom)) - top;
	const metres = new Float32Array(width * height);
	const jobs: Promise<void>[] = [];
	for (let ty = Math.floor(top / TILE); ty * TILE < top + height; ty++) {
		for (let tx = Math.floor(left / TILE); tx * TILE < left + width; tx++) {
			const copy = (data: Float32Array) => {
				for (let y = Math.max(top, ty * TILE); y < Math.min(top + height, (ty + 1) * TILE); y++) {
					for (let x = Math.max(left, tx * TILE); x < Math.min(left + width, (tx + 1) * TILE); x++) {
						metres[(y - top) * width + x - left] = data[(y - ty * TILE) * TILE + x - tx * TILE];
					}
				}
			};
			jobs.push(tile(zoom, tx, ty).then(copy));
		}
	}
	await Promise.all(jobs);
	return { zoom, left, top, width, height, metres };
}

/** The height at a position, between four pixels. */
export function heightAt(heights: Heights, lat: number, lon: number): number {
	const x = Math.min(heights.width - 1.001, Math.max(0, mapX(lon, heights.zoom) - heights.left - 0.5));
	const y = Math.min(heights.height - 1.001, Math.max(0, mapY(lat, heights.zoom) - heights.top - 0.5));
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [x - i, y - j];
	const at = (dx: number, dy: number) => heights.metres[(j + dy) * heights.width + i + dx];
	return (
		(at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
	);
}
