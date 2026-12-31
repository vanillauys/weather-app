// bun scripts/coast/skylines.ts
// Calculates the real skyline of each surf spot and writes src/lib/surf/skylines.json.
import { writeFile } from 'node:fs/promises';
import { SPOTS } from '../../src/lib/surf/spots';
import { heightAt, heightsOf } from './terrain';

const EARTH_M = 6_371_000;
/** Air bends the light, so a person sees a little behind the horizon. */
const BEND = 0.13;
const EYE_M = 3;
/** The width of the picture, and the step between two points, in degrees. */
const VIEW_DEG = 72;
const STEP_DEG = 0.5;
/**
 * From the near hills to the far mountains: the distance from the water in metres, and the
 * width of a spike to remove, in steps to each side. Each layer hides a part of the next one.
 */
const LAYERS = [
	{ from: 400, to: 1300, reach: 4 },
	{ from: 1300, to: 2400, reach: 4 },
	{ from: 2400, to: 4200, reach: 3 },
	{ from: 4200, to: 8000, reach: 2 },
	{ from: 8000, to: 18_000, reach: 1 },
	{ from: 18_000, to: 90_000, reach: 0 }
];
/** A layer that shows less than this above the nearer ones is not in the picture, in degrees. */
const LEAST_DEG = 0.12;

/**
 * The direction of the picture at each beach. It shows the mountains that people know,
 * with low land on the left side, where the text is.
 */
const VIEWS: Record<string, number> = {
	'lamberts-bay': 108,
	'elands-bay': 142,
	swartriet: 30,
	yzerfontein: 134,
	melkbosstrand: 166,
	haakgat: 180,
	'big-bay': 186,
	'dolphin-beach': 188,
	'llandudno-beach': 16,
	'kommetjie-long-beach': 12,
	scarborough: 332,
	'platboom-beach': 310,
	'muizenberg-beach': 244,
	'pringle-bay': 6,
	'bettys-bay-main-beach': 298,
	onrus: 314,
	voelklip: 292,
	'hermanus-lagoon': 302,
	'witsand-breede-river': 318,
	'stilbaai-point': 354,
	'mossel-bay-outer-pool': 4,
	'herolds-bay': 264,
	'victoria-bay': 230,
	'buffalo-bay': 354,
	'the-wedge-plett': 24,
	'lookout-beach': 352
};

const rad = Math.PI / 180;

function move(lat: number, lon: number, deg: number, metres: number): [number, number] {
	const d = metres / EARTH_M;
	const a = Math.asin(Math.sin(lat * rad) * Math.cos(d) + Math.cos(lat * rad) * Math.sin(d) * Math.cos(deg * rad));
	const b = Math.atan2(
		Math.sin(deg * rad) * Math.sin(d) * Math.cos(lat * rad),
		Math.cos(d) - Math.sin(lat * rad) * Math.sin(a)
	);
	return [a / rad, lon + b / rad];
}

/** Tall buildings and errors in the data are thin. A hill is wider than `reach` steps to each side. */
function withoutSpikes(ring: number[], reach: number): number[] {
	const over = (values: number[], pick: (...near: number[]) => number) =>
		values.map((_, i) =>
			pick(...Array.from({ length: reach * 2 + 1 }, (_, d) => values.at((i + d - reach) % values.length)!))
		);
	return over(over(ring, Math.min), Math.max);
}

const near = new Map(
	await Promise.all(
		SPOTS.map(async ({ id, lat, lon }) => {
			const box = { west: lon - 0.17, east: lon + 0.17, north: lat + 0.14, south: lat - 0.14 };
			return [id, await heightsOf(box, 12)] as const;
		})
	)
);
const far = await heightsOf({ west: 17.2, east: 24.5, north: -31.2, south: -35 }, 10);

const skylines = SPOTS.map((spot) => {
	// The surfer sits in the water, 250 m from the beach.
	const [lat, lon] = move(spot.lat, spot.lon, spot.facingDeg, 250);
	const count = 360 / STEP_DEG;
	const layers = LAYERS.map(({ from, to, reach }) =>
		withoutSpikes(
			Array.from({ length: count }, (_, i) => {
				let best = 0;
				for (let d = from; d < to; d += Math.max(40, d * 0.008)) {
					const [y, x] = move(lat, lon, i * STEP_DEG, d);
					const metres = heightAt(d < 12_000 ? near.get(spot.id)! : far, y, x);
					const seen = metres - EYE_M - (d * d * (1 - BEND)) / (2 * EARTH_M);
					best = Math.max(best, Math.atan2(seen, d) / rad);
				}
				return best;
			}),
			reach
		)
	);
	const start = Math.round((VIEWS[spot.id] - VIEW_DEG / 2) / STEP_DEG) + count;
	const cut = layers.map((layer) =>
		Array.from({ length: VIEW_DEG / STEP_DEG + 1 }, (_, i) => layer[(start + i) % count])
	);
	const hidden = cut.map((layer, k) =>
		layer.every((deg, i) => deg < LEAST_DEG + Math.max(0, ...cut.slice(0, k).map((nearer) => nearer[i])))
	);
	// Hundredths of a degree. A hidden layer is empty.
	const small = cut.map((layer, k) => (hidden[k] ? [] : layer.map((deg) => Math.round(deg * 100))));
	return [spot.id, { lookDeg: VIEWS[spot.id], layers: small }];
});

await writeFile('src/lib/surf/skylines.json', JSON.stringify(Object.fromEntries(skylines)));
