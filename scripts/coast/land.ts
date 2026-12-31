// Calculates the land that a surfer sees, from the real heights. `src/lib/surf/land.ts` lights it.
import { heightAt, type Heights } from './terrain';

const EARTH_M = 6_371_000;
/** Air bends the light, so a person sees a little behind the horizon. */
const BEND = 0.13;
const EYE_M = 3;
export const WIDTH = 1280;
/** The picture makes the land higher than it is. The light on the slopes does the same. */
const RISE = 1.9;
/** The points for each pixel, in each direction. They make the edges soft. */
const FINE = 2;
/** The nearest land decides the height of a hill. Nearer than this, only the colour of the ground changes. */
const NEAREST_M = 400;
const FARTHEST_M = 90_000;
/** The heights near the beach come from the fine tiles. */
const NEAR_M = 12_000;
const rad = Math.PI / 180;

/** The least or the biggest height around each point. */
function around(heights: Heights, reach: number, pick: (a: number, b: number) => number): Heights {
	const { width, height } = heights;
	const pass = (from: Float32Array, dx: number, dy: number) =>
		from.map((start, i) => {
			const [x, y] = [i % width, Math.floor(i / width)];
			let value = start;
			for (let k = -reach; k <= reach; k++) {
				const [u, v] = [x + k * dx, y + k * dy];
				if (u >= 0 && v >= 0 && u < width && v < height) value = pick(value, from[v * width + u]);
			}
			return value;
		});
	return { ...heights, metres: pass(pass(heights.metres, 1, 0), 0, 1) };
}

function soft(heights: Heights): Heights {
	const { width, height } = heights;
	const pass = (from: Float32Array, step: number, last: (i: number) => boolean) =>
		from.map((value, i) => (last(i) ? value : (from[i - step] + 2 * value + from[i + step]) / 4));
	const { metres } = heights;
	const across = pass(metres, 1, (i) => i % width === 0 || i % width === width - 1);
	return { ...heights, metres: pass(across, width, (i) => i < width || i >= width * (height - 1)) };
}

/** A tall and thin thing on low ground is a building, or an error in the data. */
export function withoutBuildings(heights: Heights): Heights {
	const ground = around(around(heights, 4, Math.min), 4, Math.max).metres;
	const low = around(around(heights, 1, Math.min), 1, Math.max).metres;
	return soft({
		...heights,
		metres: heights.metres.map((metres, i) =>
			ground[i] < 40 && metres - ground[i] > 25 ? ground[i] : low[i]
		)
	});
}

/** Soft noise from 0 to 1. */
function noise(x: number, y: number): number {
	const at = (i: number, j: number) => {
		let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
		h = Math.imul(h ^ (h >>> 13), 1274126177);
		return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
	};
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
	return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
const rough = (x: number, y: number) =>
	noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;

export interface LandPicture {
	rows: number;
	/** The angle of the top of the picture. */
	topDeg: number;
	/** Four pictures below each other: the slope to the east and to the north, the distance, and the cover. */
	grey: Uint8Array;
}

export function landOf(
	from: { lat: number; lon: number },
	lookDeg: number,
	viewDeg: number,
	near: Heights,
	far: Heights
): LandPicture {
	const latOfM = 1 / (EARTH_M * rad);
	const lonOfM = latOfM / Math.cos(from.lat * rad);
	const height = (east: number, north: number) =>
		heightAt(
			Math.hypot(east, north) < NEAR_M ? near : far,
			from.lat + north * latOfM,
			from.lon + east * lonOfM
		);
	const columns = Array.from({ length: WIDTH * FINE }, (_, x) => {
		const deg = lookDeg - viewDeg / 2 + ((x + 0.5) / (WIDTH * FINE)) * viewDeg;
		const [sin, cos] = [Math.sin(deg * rad), Math.cos(deg * rad)];
		const angle = (d: number) => {
			const seen = height(d * sin, d * cos) - EYE_M - (d * d * (1 - BEND)) / (2 * EARTH_M);
			return Math.atan2(seen, d) / rad;
		};
		/** The steps that the nearer land does not hide: the angle and the distance at both ends. */
		const steps: { low: number; lowM: number; high: number; highM: number }[] = [];
		const most = angle(NEAREST_M);
		let best = 0;
		let [last, lastM] = [-9, 120];
		for (let d = 120; d < FARTHEST_M; d += Math.max(12, d * 0.004)) {
			const deg = d < NEAREST_M ? Math.min(most, angle(d)) : angle(d);
			if (deg > best) {
				steps.push({ low: last, lowM: lastM, high: deg, highM: d });
				best = deg;
			}
			[last, lastM] = [deg, d];
		}
		return { sin, cos, best, steps };
	});

	const topDeg = Math.max(...columns.map(({ best }) => best)) * 1.01;
	const rows = Math.min(256, Math.max(64, Math.round(((topDeg * RISE) / viewDeg) * WIDTH)));
	const size = WIDTH * rows;
	const sums = new Float32Array(size * 4);
	columns.forEach(({ sin, cos, best, steps }, x) => {
		let k = 0;
		let ground = [0, 0, 0];
		for (let row = 0; row < rows * FINE; row++) {
			const deg = ((row + 0.5) / (rows * FINE)) * topDeg;
			const covered = deg < best;
			// The pixels above the land keep its last value, so the edge gets no wrong light.
			if (covered) {
				while (steps[k].high < deg) k++;
				const { low, lowM, high, highM } = steps[k];
				const d = lowM + (highM - lowM) * Math.min(1, Math.max(0, (deg - low) / (high - low)));
				ground = groundAt(d * sin, d * cos, d, height);
			}
			const i = (rows - 1 - Math.floor(row / FINE)) * WIDTH + Math.floor(x / FINE);
			ground.forEach((value, plane) => (sums[i + plane * size] += value));
			sums[i + 3 * size] += covered ? 255 : 0;
		}
	});
	return { rows, topDeg, grey: Uint8Array.from(sums, (sum) => Math.round(sum / FINE ** 2)) };
}

/** The slope and the distance at a point, from 0 to 255. */
function groundAt(x: number, y: number, d: number, height: (x: number, y: number) => number) {
	const e = Math.max(24, d * 0.0015);
	let east = (height(x + e, y) - height(x - e, y)) / (2 * e);
	let north = (height(x, y + e) - height(x, y - e)) / (2 * e);
	// Water cuts small valleys down a slope, and bushes grow there. The heights have one point
	// each 30 m, so they do not show them.
	const close = Math.exp(-d / 3500);
	const slope = Math.hypot(east, north) || 1;
	const [cx, cy] = [-north / slope, east / slope];
	const [wx, wy] = [x + 60 * noise(x / 210, y / 210), y + 60 * noise(x / 210 + 9, y / 210)];
	const valley = (o: number) => rough((wx + cx * o) / 62, (wy + cy * o) / 62);
	const cut = (valley(9) - valley(-9)) * 2.1 * close * Math.min(1, slope * 2.6);
	const bush = (dx: number, dy: number) => rough((x + dx) / 19, (y + dy) / 19);
	east += cx * cut + (bush(5, 0) - bush(-5, 0)) * 0.5 * close;
	north += cy * cut + (bush(0, 5) - bush(0, -5)) * 0.5 * close;
	const size = Math.hypot(east * RISE, north * RISE, 1);
	return [
		127.5 - (127.5 * east * RISE) / size,
		127.5 - (127.5 * north * RISE) / size,
		255 * Math.max(0, Math.log(d / NEAREST_M) / Math.log(FARTHEST_M / NEAREST_M))
	];
}
