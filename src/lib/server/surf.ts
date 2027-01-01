import { error } from '@sveltejs/kit';
import { SPOTS, type SurfSpot } from '$lib/surf/spots';
import type { SurfHour } from '$lib/surf/waves';
import { DAY_MS, HOUR_MS } from '$lib/weather/timeline';
import rays from './rays.json';

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const WIND_URL = 'https://api.open-meteo.com/v1/forecast';
const SALTR_URL = 'https://saltr.co.za/api/v1/spots';
const FORECAST_TTL_MS = HOUR_MS;
const SALTR_TTL_MS = 15 * 60_000;
/** The time before the next call to a service that failed. */
const RETRY_MS = 30_000;
const DAYS = 5;
/** East of this longitude, Saltr has no tide gauge near the spots. */
const LAST_GAUGE_LON = 19.5;

/** The open sea has three groups of waves. Each group has its own height, period, and direction. */
const GROUPS = ['swell_wave', 'secondary_swell_wave', 'wind_wave'] as const;

/** `scripts/coast/rays.ts` calculates these values. */
interface Rays {
	/** The place in open sea with the waves for this beach. */
	sea: number;
	/** The shape of the sand below the water. */
	sand: number;
	/** The part of the wave height that gets to the beach, in percent. For each period: each direction. */
	reach: number[][];
}
const RAYS: Record<SurfSpot['id'], Rays> = rays.spots;

/** One value for each hour. */
export interface CoastSpot {
	/** The height of the breaking waves. */
	heightM: number[];
	/** The seconds between two waves. */
	periodS: number[];
	windKmh: number[];
	windDeg: number[];
	waterC: number[];
	airC: number[];
	uv: number[];
	cloudPercent: number[];
}

export interface Coast {
	firstMs: number;
	spots: Record<SurfSpot['id'], CoastSpot>;
}

export interface Beach {
	/** The time of the forecast request. */
	updatedMs: number;
	hours: SurfHour[];
	/** The page of Saltr with the tide of this beach. Null when the tide is from Open-Meteo. */
	saltrPage: string | null;
	sand: number;
}

/** Keep the answer of a call. A stale answer beats an error page. */
function remember<T>(ttlMs: number, load: (key: string) => Promise<T>) {
	const kept = new Map<string, { ms: number; value: Promise<T> }>();
	return (key = '') => {
		const last = kept.get(key);
		if (last && Date.now() - last.ms < ttlMs) return last.value;
		const next = {
			ms: Date.now(),
			value: load(key).catch((cause: unknown) => {
				next.ms = Date.now() - ttlMs + RETRY_MS;
				if (last) return last.value;
				throw cause;
			})
		};
		kept.set(key, next);
		return next.value;
	};
}

/** The part of a wave height that gets to a beach, between the values of the table. */
function reachOf(reach: number[][], periodS: number, fromDeg: number): number {
	const [first, second] = rays.periods;
	const row = Math.min(reach.length - 1.001, Math.max(0, (periodS - first) / (second - first)));
	const column = (fromDeg / 360) * reach[0].length;
	const [i, j] = [Math.floor(row), Math.floor(column)];
	const [u, v] = [row - i, column - j];
	const at = (down: number) =>
		reach[i + down][j % reach[0].length] * (1 - v) + reach[i + down][(j + 1) % reach[0].length] * v;
	return (at(0) * (1 - u) + at(1) * u) / 100;
}

/** The breaking waves at a beach. Each group of waves brings its own energy. */
function atBeach({ reach }: Rays, groups: { heightM: number; periodS: number; fromDeg: number }[]) {
	const flows = groups.map(
		({ heightM, periodS, fromDeg }) => periodS * (heightM * reachOf(reach, periodS, fromDeg)) ** 2
	);
	const flow = flows.reduce((sum, value) => sum + value);
	return {
		// Komar and Gaughan, 1972.
		heightM: 0.39 * 9.81 ** 0.2 * flow ** 0.4,
		periodS: flow
			? flows.reduce((sum, value, i) => sum + value * groups[i].periodS, 0) / flow
			: groups[0].periodS
	};
}

/** The hours of all the spots, in the order of SPOTS. */
const forecast = remember(FORECAST_TTL_MS, async (): Promise<{ updatedMs: number; spots: SurfHour[][] }> => {
	const at = (places: number[][], hourly: string) => ({
		latitude: places.map(([lat]) => lat).join(),
		longitude: places.map(([, lon]) => lon).join(),
		hourly,
		forecast_days: '7',
		timeformat: 'unixtime',
		timezone: 'Africa/Johannesburg'
	});
	const beaches = SPOTS.map(({ lat, lon }) => [lat, lon]);
	const groupNames = GROUPS.map((name) => `${name}_height,${name}_period,${name}_direction`);
	const [open, marine, wind] = await Promise.all([
		request<{ hourly: OpenHours }[]>(
			`${MARINE_URL}?${new URLSearchParams(at(rays.seas, `wave_height,wave_direction,${groupNames}`))}`
		),
		request<{ hourly: MarineHours }[]>(
			`${MARINE_URL}?${new URLSearchParams(at(beaches, 'sea_level_height_msl,sea_surface_temperature'))}`
		),
		request<{ hourly: WindHours }[]>(
			`${WIND_URL}?${new URLSearchParams({
				...at(
					beaches,
					'wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m,uv_index,cloud_cover'
				),
				wind_speed_unit: 'kmh'
			})}`
		)
	]);
	const spots = SPOTS.map((spot, i) => {
		const beach = RAYS[spot.id];
		const [waves, sea, air] = [open[beach.sea].hourly, marine[i].hourly, wind[i].hourly];
		const lists = [waves, sea, air].flatMap((hourly) => Object.values(hourly));
		// The last hours of the feed are empty.
		const end = sea.time.findIndex((_, hour) => lists.some((list) => list[hour] == null));
		return sea.time.slice(0, end === -1 ? undefined : end).map((seconds, hour) => ({
			ms: seconds * 1000,
			...atBeach(
				beach,
				GROUPS.map((name) => ({
					heightM: waves[`${name}_height`][hour]!,
					periodS: waves[`${name}_period`][hour]!,
					fromDeg: waves[`${name}_direction`][hour]!
				}))
			),
			openM: waves.wave_height[hour]!,
			fromDeg: waves.wave_direction[hour]!,
			windKmh: air.wind_speed_10m[hour]!,
			gustKmh: air.wind_gusts_10m[hour]!,
			windDeg: air.wind_direction_10m[hour]!,
			tideM: sea.sea_level_height_msl[hour]!,
			waterC: sea.sea_surface_temperature[hour]!,
			airC: air.temperature_2m[hour]!,
			uv: air.uv_index[hour]!,
			cloudPercent: air.cloud_cover[hour]!
		}));
	});
	// The timeline can start tomorrow, so it needs one more day.
	if (spots.some((hours) => hours.length < (DAYS + 1) * 24)) error(502, 'The forecast is not complete.');
	return { updatedMs: Date.now(), spots };
});

const saltrTides = remember(SALTR_TTL_MS, async (id) => {
	const { links, forecast } = await request<SaltrSpot>(`${SALTR_URL}/${id}`, 3000);
	return {
		page: links.page,
		tides: forecast
			.map(({ time, tideHeightMetres }) => ({ ms: Date.parse(time), tideM: tideHeightMetres }))
			.filter(({ tideM }) => Number.isFinite(tideM))
	};
});

/** From the present hour to the end of the fifth day. */
const upcoming = (hours: SurfHour[], nowMs: number) =>
	hours.filter((hour) => hour.ms > nowMs - HOUR_MS && hour.ms <= nowMs + DAYS * DAY_MS + HOUR_MS);

export async function getCoast(): Promise<Coast> {
	const nowMs = Date.now();
	const spots = (await forecast()).spots.map((hours) => upcoming(hours, nowMs));
	const count = Math.min(...spots.map((hours) => hours.length));
	return {
		firstMs: spots[0][0].ms,
		spots: Object.fromEntries(
			SPOTS.map((spot, i) => {
				const hours = spots[i].slice(0, count);
				const list = (value: (hour: SurfHour) => number, digits = 0) =>
					hours.map((hour) => Number(value(hour).toFixed(digits)));
				return [
					spot.id,
					{
						heightM: list((hour) => hour.heightM, 2),
						periodS: list((hour) => hour.periodS),
						windKmh: list((hour) => hour.windKmh, 1),
						windDeg: list((hour) => hour.windDeg),
						waterC: list((hour) => hour.waterC),
						airC: list((hour) => hour.airC),
						uv: list((hour) => hour.uv),
						cloudPercent: list((hour) => hour.cloudPercent)
					}
				];
			})
		)
	};
}

export async function getBeach(spot: SurfSpot): Promise<Beach> {
	const nowMs = Date.now();
	const [{ updatedMs, spots }, saltr] = await Promise.all([
		forecast(),
		// The page works without the tide gauge.
		spot.lon < LAST_GAUGE_LON ? saltrTides(spot.id).catch(() => null) : null
	]);
	const hours = spots[SPOTS.indexOf(spot)];
	const gauged = saltr && fitTide(hours, saltr.tides);
	return {
		updatedMs,
		hours: upcoming(gauged ?? hours, nowMs),
		saltrPage: gauged && saltr!.page,
		sand: RAYS[spot.id].sand
	};
}

/**
 * Saltr has a good tide for each third hour of three days. The model has each
 * hour of a week, with the wrong level and a small delay. Fit the model to
 * Saltr: level + size x tide + delay x change of the tide.
 */
function fitTide(hours: SurfHour[], samples: { ms: number; tideM: number }[]): SurfHour[] | null {
	const change = (i: number) =>
		(hours[Math.min(hours.length - 1, i + 1)].tideM - hours[Math.max(0, i - 1)].tideM) / 2;
	const sums = [0, 1, 2].map(() => [0, 0, 0, 0]);
	let count = 0;
	for (const sample of samples) {
		const i = hours.findIndex((hour) => hour.ms === sample.ms);
		if (i === -1) continue;
		const row = [1, hours[i].tideM, change(i), sample.tideM];
		for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) sums[y][x] += row[y] * row[x];
		count++;
	}
	if (count < 8) return null;
	// Gauss-Jordan elimination of the three normal equations.
	for (let i = 0; i < 3; i++) {
		sums[i] = sums[i].map((value) => value / sums[i][i]);
		for (let y = 0; y < 3; y++) {
			if (y !== i) sums[y] = sums[y].map((value, x) => value - sums[y][i] * sums[i][x]);
		}
	}
	const [level, size, delay] = sums.map((row) => row[3]);
	return hours.map((hour, i) => ({ ...hour, tideM: level + size * hour.tideM + delay * change(i) }));
}

async function request<T>(url: string, limitMs = 10_000): Promise<T> {
	const response = await fetch(url, { signal: AbortSignal.timeout(limitMs) });
	if (!response.ok) error(502, `${new URL(url).hostname} answered ${response.status}.`);
	return (await response.json()) as T;
}

// ---- minimal wire types ----

type Hours<K extends string> = { time: number[] } & Record<K, (number | null)[]>;
type OpenHours = Hours<
	| 'wave_height'
	| 'wave_direction'
	| `${(typeof GROUPS)[number]}_${'height' | 'period' | 'direction'}`
>;
type MarineHours = Hours<'sea_level_height_msl' | 'sea_surface_temperature'>;
type WindHours = Hours<
	| 'wind_speed_10m'
	| 'wind_direction_10m'
	| 'wind_gusts_10m'
	| 'temperature_2m'
	| 'uv_index'
	| 'cloud_cover'
>;

interface SaltrSpot {
	links: { page: string };
	forecast: { time: string; tideHeightMetres: number }[];
}
