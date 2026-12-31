// The map of the coast. `scripts/coast/map.ts` draws its pictures.
import { SPOTS, type SurfSpot } from './spots';

interface Box {
	west: number;
	east: number;
	north: number;
	south: number;
}

export interface MapPicture extends Box {
	file: string;
	/** The zoom level of the web map that has the same size as the picture. */
	zoom: number;
}

/** The first picture is the full coast. The others show more detail when the map is close. */
export const PICTURES: MapPicture[] = [
	{ file: 'coast', west: 14, east: 26.2, north: -29.6, south: -39.5, zoom: 8 },
	{ file: 'west', west: 16.9, east: 19.5, north: -31.5, south: -33.45, zoom: 10 },
	{ file: 'garden', west: 20.2, east: 24.1, north: -32.9, south: -35.3, zoom: 10 },
	{ file: 'cape', west: 17.7, east: 19.75, north: -33.4, south: -34.85, zoom: 11 }
];

const WORLD = 256 * 2 ** PICTURES[0].zoom;
const mapX = (lon: number) => ((lon + 180) / 360) * WORLD;
const mapY = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * WORLD;

/** The position on the first picture, in its pixels. */
export const onMap = ({ lat, lon }: { lat: number; lon: number }) => ({
	x: mapX(lon) - mapX(PICTURES[0].west),
	y: mapY(lat) - mapY(PICTURES[0].north)
});

export const REGIONS = ['Whole coast', 'West Coast', 'Cape Town', 'Overberg', 'Garden Route'] as const;
export type Region = (typeof REGIONS)[number];

/** The first beach of each region. The beaches are in the order of the coast. */
const FIRST: [Region, SurfSpot['id']][] = [
	['West Coast', 'lamberts-bay'],
	['Cape Town', 'melkbosstrand'],
	['Overberg', 'pringle-bay'],
	['Garden Route', 'witsand-breede-river']
];

export function regionOf(spot: SurfSpot): Region {
	const at = SPOTS.indexOf(spot);
	return FIRST.findLast(([, id]) => SPOTS.findIndex((first) => first.id === id) <= at)![0];
}

export const spotsIn = (region: Region) =>
	region === 'Whole coast' ? SPOTS : SPOTS.filter((spot) => regionOf(spot) === region);

export interface MapName {
	text: string;
	lat: number;
	lon: number;
	/** The name shows between these two scales of the map. */
	from: number;
	to: number;
	sea?: boolean;
}

export const NAMES: MapName[] = [
	{ text: 'Atlantic Ocean', lat: -35.4, lon: 18.3, from: 0, to: 1.6, sea: true },
	{ text: 'Indian Ocean', lat: -35.3, lon: 22.2, from: 0, to: 2, sea: true },
	{ text: 'False Bay', lat: -34.24, lon: 18.64, from: 2, to: 20, sea: true },
	{ text: 'Walker Bay', lat: -34.52, lon: 19.27, from: 3, to: 20, sea: true },
	{ text: 'St Helena Bay', lat: -32.62, lon: 18.08, from: 1.5, to: 20, sea: true },
	{ text: 'Cape Town', lat: -33.95, lon: 18.56, from: 0, to: 20 },
	{ text: 'George', lat: -33.93, lon: 22.46, from: 0.45, to: 20 },
	{ text: 'Saldanha', lat: -33.0, lon: 18.06, from: 0.9, to: 20 },
	{ text: 'Cape Agulhas', lat: -34.76, lon: 20, from: 0.7, to: 20 },
	{ text: 'Swellendam', lat: -34.02, lon: 20.44, from: 0.9, to: 20 },
	{ text: 'Knysna', lat: -34, lon: 23.05, from: 0.9, to: 20 },
	{ text: 'Riversdale', lat: -34.09, lon: 21.26, from: 1, to: 20 },
	{ text: 'Clanwilliam', lat: -32.18, lon: 18.89, from: 0.9, to: 20 },
	{ text: 'Stellenbosch', lat: -33.93, lon: 18.86, from: 2, to: 20 },
	{ text: 'Paarl', lat: -33.73, lon: 18.97, from: 1.4, to: 20 },
	{ text: 'Malmesbury', lat: -33.46, lon: 18.73, from: 1.4, to: 20 },
	{ text: 'Somerset West', lat: -34.07, lon: 18.85, from: 3, to: 20 },
	{ text: 'Caledon', lat: -34.23, lon: 19.43, from: 2, to: 20 },
	{ text: 'Cape Point', lat: -34.32, lon: 18.46, from: 3.4, to: 20 }
];
