import type { Sky } from '$lib/weather/sky';

export const CLOUD = { width: 320, height: 128 };
const SHAPES = 4;

function hash(x: number, y: number): number {
	let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

function noise(x: number, y: number): number {
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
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
	return (kept ??= Array.from({ length: SHAPES }, (_, k) =>
		Float32Array.from({ length: width * height }, (_, i) => {
			const x = ((i % width) / width - 0.5) * 2;
			const y = Math.floor(i / width) / height;
			const heap = (1 - Math.abs(x) ** 2.4) * (0.2 + 0.62 * noise(x * 2.4 + k * 9, 4 + k));
			const from = k * 31;
			let puffs = 0;
			for (let octave = 0, size = 3.2, power = 0.5; octave < 6; octave++, size *= 2.05, power *= 0.52) {
				puffs += power * Math.abs(2 * noise(x * size + from, y * size * 0.9 + octave * 7) - 1);
			}
			const below = 0.78 - y;
			const inside = Math.min((y - (0.8 - heap)) * 2.6, (below + 0.08) * 5);
			return step(0.02, 0.42, inside + (puffs - 0.36) * 1.5) * step(1, 0.82, Math.abs(x));
		})
	));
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
