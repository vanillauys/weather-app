import * as SunCalc from 'suncalc';
import type { Place } from '$lib/entities/weather';

export interface SkyPosition {
	/** Degrees above the horizon. */
	altitude: number;
	/** Degrees clockwise from north. */
	azimuth: number;
}

export function sunAt(place: Place, epochMs: number): SkyPosition {
	return SunCalc.getPosition(new Date(epochMs), place.lat, place.lon);
}

export function moonAt(place: Place, epochMs: number): SkyPosition {
	return SunCalc.getMoonPosition(new Date(epochMs), place.lat, place.lon);
}

/** Null when the sun does not rise or set on that local day. */
export function sunTimes(
	place: Place,
	epochMs: number,
	offsetSeconds: number
): { sunriseMs: number | null; sunsetMs: number | null } {
	const times = SunCalc.getTimes(new Date(epochMs), place.lat, place.lon, 0, offsetSeconds / 60);
	return {
		sunriseMs: times.sunrise?.getTime() ?? null,
		sunsetMs: times.sunset?.getTime() ?? null
	};
}

/** Null when the moon does not rise or set on that local day. */
export function moonTimes(
	place: Place,
	epochMs: number,
	offsetSeconds: number
): { moonriseMs: number | null; moonsetMs: number | null } {
	const times = SunCalc.getMoonTimes(new Date(epochMs), place.lat, place.lon, offsetSeconds / 60);
	return { moonriseMs: times.rise?.getTime() ?? null, moonsetMs: times.set?.getTime() ?? null };
}

const PHASES = [
	'New moon',
	'Waxing crescent',
	'First quarter',
	'Waxing gibbous',
	'Full moon',
	'Waning gibbous',
	'Last quarter',
	'Waning crescent'
];

export function moonPhase(epochMs: number): { name: string; litPercent: number } {
	const { phase, fraction } = SunCalc.getMoonIllumination(new Date(epochMs));
	return { name: PHASES[Math.round(phase * 8) % 8], litPercent: Math.round(fraction * 100) };
}
