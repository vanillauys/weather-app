import type { Conditions, WeatherReport } from '$lib/entities/weather';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/** The current conditions, then each forecast step after them. */
export function series(report: WeatherReport): (Conditions & { epochMs: number })[] {
	const now = report.fetchedAtEpochMs;
	return [
		{ epochMs: now, ...report.current },
		...report.forecast.filter((step) => step.epochMs > now + HOUR_MS / 2)
	];
}

/** The conditions at a moment: numbers interpolate, the kind is the nearest. */
export function conditionsAt(report: WeatherReport, epochMs: number): Conditions {
	const steps = series(report);
	const after = steps.findIndex((step) => step.epochMs > epochMs);
	if (after === 0) return steps[0];
	if (after === -1) return steps[steps.length - 1];
	const a = steps[after - 1];
	const b = steps[after];
	const t = (epochMs - a.epochMs) / (b.epochMs - a.epochMs);
	const mix = (x: number, y: number) => x + (y - x) * t;
	const nearest = t < 0.5 ? a : b;
	const turn = ((b.windDeg - a.windDeg + 540) % 360) - 180;
	return {
		kind: nearest.kind,
		description: nearest.description,
		tempC: mix(a.tempC, b.tempC),
		feelsLikeC: mix(a.feelsLikeC, b.feelsLikeC),
		humidityPercent: mix(a.humidityPercent, b.humidityPercent),
		pressureHpa: mix(a.pressureHpa, b.pressureHpa),
		cloudPercent: mix(a.cloudPercent, b.cloudPercent),
		windKmh: mix(a.windKmh, b.windKmh),
		windGustKmh: mix(a.windGustKmh, b.windGustKmh),
		windDeg: (a.windDeg + turn * t + 360) % 360,
		visibilityKm: nearest.visibilityKm,
		rainMmPerHour: mix(a.rainMmPerHour, b.rainMmPerHour),
		snowMmPerHour: mix(a.snowMmPerHour, b.snowMmPerHour),
		precipitationPercent: nearest.precipitationPercent
	};
}

export interface LocalDay {
	/** Local midnight at the start and at the end of the day. */
	startMs: number;
	endMs: number;
}

/** The local days that the timeline covers. */
export function localDays(report: WeatherReport): LocalDay[] {
	const steps = series(report);
	const offsetMs = report.timezoneOffsetSeconds * 1000;
	const end = steps[steps.length - 1].epochMs;
	const days: LocalDay[] = [];
	let start = Math.floor((steps[0].epochMs + offsetMs) / DAY_MS) * DAY_MS - offsetMs;
	while (start < end) {
		days.push({ startMs: start, endMs: start + DAY_MS });
		start += DAY_MS;
	}
	return days;
}
