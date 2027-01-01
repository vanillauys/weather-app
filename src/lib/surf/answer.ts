import type { Coast } from '$lib/server/surf';
import { fmtTime } from '$lib/weather/format';
import { HOUR_MS } from '$lib/weather/timeline';
import type { SurfSpot } from './spots';
import { SAST_SECONDS } from './view.svelte';
import { longestRun, surfLabel, windState, type Span } from './waves';

/** Below this height, a wave does not carry a beginner. */
const LEAST_M = 0.4;

type Moment = Record<'heightM' | 'windKmh' | 'windDeg', number>;
type At = (ms: number) => Moment;

const labelAt = (spot: SurfSpot, { heightM }: Moment) => surfLabel(heightM, spot.minLabel);
const windAt = (spot: SurfSpot, { windDeg, windKmh }: Moment) =>
	windState(windDeg, windKmh, spot.facingDeg);
export const goodWind = (spot: SurfSpot, moment: Moment) =>
	['clean', 'fairly clean'].includes(windAt(spot, moment));

/** The hours with gentle waves and good wind on one day. */
export const beginnerHours = (spot: SurfSpot, dayHours: number[], at: At) =>
	longestRun(
		dayHours,
		(ms) =>
			labelAt(spot, at(ms)) === 'Gentle' && at(ms).heightM >= LEAST_M && goodWind(spot, at(ms))
	);

export interface Advice {
	title: string;
	text: string;
	/** Null when the day has no good hours. */
	span: Span | null;
}

/** What a beginner must know about one beach on one day. `day` is "today" or "on Friday". */
export function advise(spot: SurfSpot, dayHours: number[], at: At, day: string): Advice {
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);
	const gentle = beginnerHours(spot, dayHours, at);
	const span = gentle ?? longestRun(dayHours, (ms) => goodWind(spot, at(ms)));
	if (!span) {
		const messy = dayHours.some((ms) => windAt(spot, at(ms)) === 'messy');
		return {
			title: `No good hours ${day === 'today' ? 'left today' : day}`,
			text: messy ? 'The wind makes the waves messy.' : 'A strong wind blows out to sea.',
			span
		};
	}
	const [fromStart, toEnd] = [span.startMs === dayHours[0], span.endMs === dayHours.at(-1)];
	const when =
		fromStart && toEnd
			? dayHours.length < 6
				? 'before sunset'
				: `at any time ${day}`
			: toEnd
				? `after ${time(span.startMs)}`
				: fromStart
					? `before ${time(span.endMs)}`
					: `between ${time(span.startMs)} and ${time(span.endMs)}`;
	if (!gentle) {
		const labels = dayHours
			.filter((ms) => ms >= span.startMs && ms <= span.endMs)
			.map((ms) => labelAt(spot, at(ms)));
		return {
			title: `The wind is best ${when}`,
			text: labels.includes('Powerful')
				? 'But the waves are for experienced surfers only.'
				: labels.includes('Medium')
					? 'But you need some practice for these waves.'
					: 'But the waves are too small to surf.',
			span
		};
	}
	if (toEnd) return { title: `Go ${when}`, text: 'The waves stay small, and the wind stays good.', span };
	const next = at(span.endMs + HOUR_MS);
	const wind = windAt(spot, next);
	return {
		title: `Go ${when}`,
		text:
			labelAt(spot, next) !== 'Gentle'
				? 'Then the waves get too big.'
				: wind === 'messy'
					? 'Then the wind makes the waves messy.'
					: wind === 'strong, out to sea'
						? 'Then a strong wind blows out to sea.'
						: 'Then the waves get too small.',
		span
	};
}

export interface Choice {
	spot: SurfSpot;
	span: Span;
}

/** The forecast of one beach at an hour. */
export function momentOf({ firstMs, spots }: Coast, id: SurfSpot['id'], ms: number) {
	// A new hour can start between the load of the time and the load of the forecast.
	const hour = Math.max(0, Math.round((ms - firstMs) / HOUR_MS));
	return Object.fromEntries(
		Object.entries(spots[id]).map(([name, values]) => [name, values[hour]])
	) as Record<keyof Coast['spots'][string], number>;
}

/** The beaches for a beginner on one day. The longest time comes first. */
export function beginnerChoices(coast: Coast, spots: SurfSpot[], dayHours: number[]): Choice[] {
	const length = ({ span }: Choice) => span.endMs - span.startMs;
	return spots.flatMap((spot) => {
		const span = beginnerHours(spot, dayHours, (ms) => momentOf(coast, spot.id, ms));
		return span ? [{ spot, span }] : [];
	}).sort((a, b) => length(b) - length(a) || a.spot.hollow - b.spot.hollow);
}
