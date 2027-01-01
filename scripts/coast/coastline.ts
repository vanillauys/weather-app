// The coastline from OpenStreetMap.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CACHE } from './terrain';

export type Point = { lat: number; lon: number };

/** The coastline as closed shapes: the land, and each island. */
export async function coastline(): Promise<Point[][]> {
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
