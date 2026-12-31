import { toLinear, type Sky } from '$lib/weather/sky';
import type { SkyPosition } from '$lib/weather/sun';

const PLANES = 4;

/**
 * The land that a surfer sees. `scripts/coast/skylines.ts` calculates it from the real heights:
 * four grey pictures below each other, with the slope to the east, the slope to the north,
 * the distance, and the part of each pixel that the land covers.
 */
export interface Land {
	width: number;
	height: number;
	grey: Uint8Array;
}

const rad = Math.PI / 180;
/** From linear light to the values of a screen. */
const SCREEN = Uint8Array.from({ length: 1025 }, (_, i) => 255 * (i / 1024) ** (1 / 2.2));

/** Linear colours of the ground: fynbos on a soft slope, and sandstone on a steep one. */
const PLANTS = [0.115, 0.165, 0.075];
const ROCK = [0.31, 0.25, 0.185];

/** Lights the land from the real direction of the sun, into the pixels of a canvas. */
export function lightLand(
	{ width, height, grey }: Land,
	sky: Sky,
	sun: SkyPosition,
	out: Uint8ClampedArray
) {
	// The sun of midday lights all slopes the same. A lower light keeps the valleys in view.
	const altitude = Math.min(38, Math.max(7, sun.altitude)) * rad;
	const x = Math.cos(altitude) * Math.sin(sun.azimuth * rad);
	const y = Math.cos(altitude) * Math.cos(sun.azimuth * rad);
	const z = Math.sin(altitude);
	const air = toLinear(sky.low);
	const { light, ambient } = sky;
	const size = width * height;
	for (let i = 0; i < size; i++) {
		const p = i * 4;
		const cover = grey[i + 3 * size];
		out[p + 3] = cover;
		if (!cover) continue;
		const east = grey[i] / 127.5 - 1;
		const north = grey[i + size] / 127.5 - 1;
		const up = Math.sqrt(Math.max(0.02, 1 - east * east - north * north));
		const far = grey[i + 2 * size] / 255;
		const direct = Math.max(0, east * x + north * y + up * z) * 0.72;
		const open = 0.75 + 0.6 * up;
		const steep = Math.min(1, Math.max(0, (0.84 - up) * 3));
		const haze = 0.14 + 0.52 * far * far;
		for (let c = 0; c < 3; c++) {
			const ground = PLANTS[c] + (ROCK[c] - PLANTS[c]) * steep;
			const lit = ground * (ambient[c] * open + light[c] * direct);
			out[p + c] = SCREEN[(1024 * Math.min(1, lit + (air[c] - lit) * haze)) | 0];
		}
	}
}

const loads = new Map<string, Promise<Land>>();

/** Gets the land of a beach. A small picture needs only a half of the pixels in each direction. */
export function loadLand(id: string, small: boolean): Promise<Land> {
	const key = `${id} ${small}`;
	let load = loads.get(key);
	if (!load) {
		load = read(id, small ? 2 : 1);
		loads.set(key, load);
		// The next view of this beach tries again.
		load.catch(() => loads.delete(key));
	}
	return load;
}

async function read(id: string, part: number): Promise<Land> {
	const response = await fetch(`/surf/land/${id}.webp`);
	if (!response.ok) throw new Error(`The land of ${id} answered ${response.status}.`);
	const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
	const rows = image.height / PLANES;
	const [width, height] = [image.width / part, Math.floor(rows / part)];
	const canvas = new OffscreenCanvas(width, height * PLANES);
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	for (let k = 0; k < PLANES; k++) {
		ctx.drawImage(image, 0, k * rows, image.width, rows, 0, k * height, width, height);
	}
	const { data } = ctx.getImageData(0, 0, width, height * PLANES);
	const grey = new Uint8Array(data.length / 4);
	for (let i = 0; i < grey.length; i++) grey[i] = data[i * 4];
	return { width, height, grey };
}
