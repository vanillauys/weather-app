import type { Sky } from '$lib/weather/sky';

export const CLOUD = { width: 320, height: 128 };
const SHAPES = 4;

function hash(x: number, y: number): number {
	let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** This runs a million times at the start of a page, so it makes no arrays. */
function noise(x: number, y: number): number {
	const i = Math.floor(x);
	const j = Math.floor(y);
	const u = (x - i) * (x - i) * (3 - 2 * (x - i));
	const v = (y - j) * (y - j) * (3 - 2 * (y - j));
	return (
		(hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) +
		(hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
	);
}

const step = (from: number, to: number, value: number) => {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
};

/** How thick each cloud is: a flat base, with round heaps above it. */
let kept: Float32Array[] | null = null;
function shapes(): Float32Array[] {
	const { width, height } = CLOUD;
	return (kept ??= Array.from({ length: SHAPES }, (_, k) => {
		const thick = new Float32Array(width * height);
		const from = k * 31;
		for (let column = 0; column < width; column++) {
			const x = (column / width - 0.5) * 2;
			const heap = (1 - Math.abs(x) ** 2.4) * (0.2 + 0.62 * noise(x * 2.4 + k * 9, 4 + k));
			for (let row = 0; row < height; row++) {
				const y = row / height;
				const inside = Math.min((y - (0.8 - heap)) * 2.6, (0.78 - y + 0.08) * 5);
				// The puffs add less than 1, so no cloud is here.
				if (inside < -1) continue;
				let puffs = 0;
				for (let octave = 0, size = 3.2, power = 0.5; octave < 6; octave++, size *= 2.05, power *= 0.52) {
					puffs += power * Math.abs(2 * noise(x * size + from, y * size * 0.9 + octave * 7) - 1);
				}
				thick[row * width + column] =
					step(0.02, 0.42, inside + (puffs - 0.36) * 1.5) * step(1, 0.82, Math.abs(x));
			}
		}
		return thick;
	}));
}

const pictures = new Map<string, HTMLCanvasElement[]>();

/**
 * The clouds with their light. `toSun` is the direction of the sun on the screen: x to the right, y up.
 * Beaches with the same light share the same pictures.
 */
export function litClouds(
	sky: Sky,
	toSun: { x: number; y: number },
	cloudPercent: number
): HTMLCanvasElement[] {
	// Below a full cover, no cloud gets much light from the sun.
	const sunlight = 0.75 * (1 - 0.7 * step(40, 95, cloudPercent));
	const key = [...sky.cloudLit, ...sky.cloudShade, toSun.x, toSun.y, sunlight]
		.map((value) => value.toFixed(1))
		.join();
	const ready = pictures.get(key);
	if (ready) return ready;
	if (pictures.size > 40) pictures.clear();
	const { width, height } = CLOUD;
	/** The colour of the cloud for each amount of shade, from 0 to 4. */
	const colours = Array.from({ length: 257 }, (_, i) => {
		const light = Math.exp((-i / 64) * 0.5) * sunlight;
		return sky.cloudShade.map(
			(shade, c) => 255 * Math.min(1, shade * 0.95 + sky.cloudLit[c] * light) ** (1 / 2.2)
		);
	});
	const lit = shapes().map((thick) => {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d')!;
		const picture = ctx.createImageData(width, height);
		for (let i = 0; i < thick.length; i++) {
			if (thick[i] < 0.004) continue;
			// The cloud between this point and the sun takes the light away.
			let shade = 0;
			for (let k = 1; k <= 4; k++) {
				const x = Math.round((i % width) + toSun.x * k * 5);
				const y = Math.round(Math.floor(i / width) - toSun.y * k * 5);
				if (x >= 0 && x < width && y >= 0 && y < height) shade += thick[y * width + x];
			}
			picture.data.set(colours[(shade * 64) | 0], i * 4);
			picture.data[i * 4 + 3] = 255 * thick[i] * 0.94;
		}
		ctx.putImageData(picture, 0, 0);
		return canvas;
	});
	pictures.set(key, lit);
	return lit;
}
