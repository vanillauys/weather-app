// The model that turns the open-water forecast into waves at the beach.

export interface SurfHour {
	ms: number;
	/** The wave height in open water, before the beach changes it. */
	openM: number;
	periodS: number;
	/** The directions are where the waves and the wind come from. */
	fromDeg: number;
	windKmh: number;
	gustKmh: number;
	windDeg: number;
	/** The level of the sea against the mean level. */
	tideM: number;
	waterC: number;
	airC: number;
	uv: number;
	cloudPercent: number;
}

/** Degrees between two directions, 0 to 180. */
export const angleBetween = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The height of a breaking wave in metres (Komar and Gaughan, 1972). */
export function breakerHeight(openM: number, periodS: number, fromDeg: number, facingDeg: number) {
	const off = (angleBetween(fromDeg, facingDeg) * Math.PI) / 180;
	// Swell bends around land, so a sheltered beach still gets half of it.
	const shelter = Math.max(0.5, Math.sqrt(Math.max(0, Math.cos(off))));
	return 0.39 * 9.81 ** 0.2 * (periodS * (openM * shelter) ** 2) ** 0.4;
}

export type SurfLabel = 'Gentle' | 'Medium' | 'Powerful';
const LABELS: SurfLabel[] = ['Gentle', 'Medium', 'Powerful'];

/** A reef or a rocky point has a label that small waves do not lower. */
export function surfLabel(heightM: number, minLabel: SurfLabel = 'Gentle'): SurfLabel {
	const label = heightM < 1.3 ? 0 : heightM <= 2 ? 1 : 2;
	return LABELS[Math.max(label, LABELS.indexOf(minLabel))];
}

const BODY_HEIGHTS: [number, string][] = [
	[0.6, 'Knee-high'],
	[1, 'Waist-high'],
	[1.35, 'Chest-high'],
	[1.8, 'Head-high'],
	[3.2, 'Over your head'],
	[Infinity, 'Twice your height']
];

/** The height of a wave next to a person of 1.7 m. */
export const bodyHeight = (heightM: number) =>
	BODY_HEIGHTS.find(([upToM]) => heightM <= upToM)?.[1] ?? '';

/** "Chest-high waves", or "Waves over your head". */
export function waveWords(heightM: number): string {
	const words = bodyHeight(heightM);
	return words.endsWith('-high') ? `${words} waves` : `Waves ${words.toLowerCase()}`;
}

export type WindState = 'clean' | 'fairly clean' | 'messy' | 'strong, out to sea';

export function windState(fromDeg: number, kmh: number, facingDeg: number): WindState {
	// Offshore wind comes from the land, opposite the direction of the beach.
	const off = angleBetween(fromDeg, facingDeg + 180);
	if (kmh < 10) return 'clean';
	if (off < 60) return kmh <= 30 ? 'clean' : 'strong, out to sea';
	if (off <= 120) return kmh <= 20 ? 'fairly clean' : 'messy';
	return 'messy';
}

/** The forecast at a moment, between two hours. */
export function surfAt(hours: SurfHour[], ms: number): SurfHour {
	const next = hours.findIndex((hour) => hour.ms > ms);
	if (next === 0) return hours[0];
	if (next === -1) return hours[hours.length - 1];
	const [a, b] = [hours[next - 1], hours[next]];
	const t = (ms - a.ms) / (b.ms - a.ms);
	const mix = (x: number, y: number) => x + (y - x) * t;
	const turn = (x: number, y: number) => (x + (((y - x + 540) % 360) - 180) * t + 360) % 360;
	return {
		ms,
		openM: mix(a.openM, b.openM),
		periodS: mix(a.periodS, b.periodS),
		fromDeg: turn(a.fromDeg, b.fromDeg),
		windKmh: mix(a.windKmh, b.windKmh),
		gustKmh: mix(a.gustKmh, b.gustKmh),
		windDeg: turn(a.windDeg, b.windDeg),
		tideM: mix(a.tideM, b.tideM),
		waterC: mix(a.waterC, b.waterC),
		airC: mix(a.airC, b.airC),
		uv: mix(a.uv, b.uv),
		cloudPercent: mix(a.cloudPercent, b.cloudPercent)
	};
}

export interface TideTurn {
	kind: 'High' | 'Low';
	ms: number;
	tideM: number;
}

/** The high and low tides after a moment. */
export function tideTurns(hours: SurfHour[], afterMs: number): TideTurn[] {
	const turns: TideTurn[] = [];
	for (let i = 1; i < hours.length - 1; i++) {
		const [a, b, c] = [hours[i - 1].tideM, hours[i].tideM, hours[i + 1].tideM];
		if ((b - a) * (c - b) > 0 || a === b) continue;
		// The top of the parabola through the three hours.
		const t = (a - c) / (2 * (a - 2 * b + c));
		const ms = hours[i].ms + t * 3_600_000;
		const tideM = b + ((c - a) * t) / 4;
		if (ms > afterMs) turns.push({ kind: b > a ? 'High' : 'Low', ms, tideM });
	}
	return turns;
}

/** The first and the last hour of a time that is good for surfing. */
export interface Span {
	startMs: number;
	endMs: number;
}

/** The longest run of hours that pass the test. A run has at least two hours. */
export function longestRun(hours: number[], good: (ms: number) => boolean): Span | null {
	let best: Span | null = null;
	let startMs: number | null = null;
	for (const ms of hours) {
		if (!good(ms)) {
			startMs = null;
			continue;
		}
		startMs ??= ms;
		if (ms - startMs > (best ? best.endMs - best.startMs : 0)) best = { startMs, endMs: ms };
	}
	return best;
}
