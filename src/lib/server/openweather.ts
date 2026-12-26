import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import type {
	AirQuality,
	Conditions,
	DailyForecast,
	Place,
	WeatherKind,
	WeatherReport
} from '$lib/entities/weather';
import { conditionsAt, HOUR_MS, localDays, series } from '$lib/weather/timeline';

const BASE_URL = 'https://api.openweathermap.org';
const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
const CACHE_TTL_MS = 10 * 60_000;
const MAX_CACHED = 500;

// One process serves the site, so a module-level cache is enough.
const cache = new Map<Place['id'], WeatherReport>();

/** Get a report for a place. Serve a cached report when it is fresh enough. */
export async function getWeatherReport(place: Place): Promise<WeatherReport> {
	const cached = cache.get(place.id);
	if (cached && Date.now() - cached.fetchedAtEpochMs < CACHE_TTL_MS) return cached;

	try {
		const report = await fetchReport(place);
		cache.delete(place.id);
		cache.set(place.id, report);
		if (cache.size > MAX_CACHED) {
			const oldest = cache.keys().next().value;
			if (oldest !== undefined) cache.delete(oldest);
		}
		return report;
	} catch (cause) {
		// A stale report beats an error page while OpenWeather has a bad moment.
		if (cached) return cached;
		throw cause;
	}
}

/** The GeoNames id of the town at the coordinates. */
export async function townIdAt(lat: number, lon: number): Promise<number> {
	const { id } = await request<{ id: number }>('/data/2.5/weather', { lat, lon });
	if (!id) error(404, 'No known town is near your position.');
	return id;
}

/** The region and the country at the coordinates. Both are empty at sea. */
export async function areaAt(
	lat: number,
	lon: number
): Promise<Pick<Place, 'region' | 'country' | 'countryCode'>> {
	const [area] = await request<{ state?: string; country: string }[]>('/geo/1.0/reverse', {
		lat,
		lon,
		limit: 1
	});
	const countryCode = area?.country ?? '';
	const names = new Intl.DisplayNames('en', { type: 'region' });
	return {
		region: area?.state ?? '',
		country: countryCode && (names.of(countryCode) ?? ''),
		countryCode
	};
}

async function fetchReport(place: Place): Promise<WeatherReport> {
	const query = { lat: place.lat, lon: place.lon, units: 'metric' };
	const [current, forecast, air, daily] = await Promise.all([
		request<OwCurrentResponse>('/data/2.5/weather', query),
		request<OwForecastResponse>('/data/2.5/forecast', query),
		request<OwAirResponse>('/data/2.5/air_pollution', query),
		fetchDaily(place)
	]);

	const report: WeatherReport = {
		place,
		fetchedAtEpochMs: Date.now(),
		timezoneOffsetSeconds: current.timezone,
		current: toConditions(current),
		forecast: forecast.list.map((item) => ({ epochMs: item.dt * 1000, ...toConditions(item) })),
		daily,
		air: toAirQuality(air)
	};

	// The two services do not agree fully. Widen the range of each day, so a
	// temperature on the page is never outside the range of its day.
	const days = localDays(report);
	report.daily = daily.map((day, i) => {
		const temps = series(report)
			.filter((step) => days[i] && step.epochMs >= days[i].startMs && step.epochMs < days[i].endMs)
			.map((step) => step.tempC);
		return {
			...day,
			// The daily code names the worst hour. Fog at dawn is not a day of fog.
			kind:
				day.kind === 'fog' && days[i]
					? conditionsAt(report, days[i].startMs + 13 * HOUR_MS).kind
					: day.kind,
			minC: Math.min(day.minC, ...temps),
			maxC: Math.max(day.maxC, ...temps)
		};
	});
	return report;
}

/**
 * Seven local days from Open-Meteo. The One Call daily feed needs a paid
 * OpenWeather plan; Open-Meteo is free and needs no key. A failure here
 * must not take the page down, so it degrades to an empty list.
 */
async function fetchDaily(place: Place): Promise<DailyForecast[]> {
	try {
		const params = new URLSearchParams({
			latitude: String(place.lat),
			longitude: String(place.lon),
			daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
			forecast_days: '7',
			timezone: 'auto'
		});
		const response = await fetch(`${OPEN_METEO_URL}?${params}`);
		if (!response.ok) return [];
		const body = (await response.json()) as OpenMeteoResponse;
		const days = body.daily?.time ?? [];
		return days.map((iso, i) => ({
			// Noon UTC keeps the weekday stable across every UTC offset.
			epochMs: Date.parse(`${iso}T12:00:00Z`),
			kind: kindOfWmo(body.daily?.weather_code?.[i] ?? 0),
			minC: body.daily?.temperature_2m_min?.[i] ?? 0,
			maxC: body.daily?.temperature_2m_max?.[i] ?? 0,
			precipitationPercent: body.daily?.precipitation_probability_max?.[i] ?? 0
		}));
	} catch {
		return [];
	}
}

async function request<T>(path: string, query: Record<string, string | number>): Promise<T> {
	const apiKey = env.OPENWEATHER_API_KEY;
	if (!apiKey) error(500, 'OPENWEATHER_API_KEY is not set.');
	const params = new URLSearchParams({ appid: apiKey });
	for (const [name, value] of Object.entries(query)) params.set(name, String(value));
	const response = await fetch(`${BASE_URL}${path}?${params}`);
	if (!response.ok) error(502, `OpenWeather answered ${response.status}.`);
	return (await response.json()) as T;
}

function toConditions(item: OwConditions): Conditions {
	const condition = item.weather[0];
	const windKmh = (item.wind?.speed ?? 0) * 3.6;
	return {
		kind: kindOf(condition?.id ?? 800),
		description: condition?.description ?? '',
		tempC: item.main.temp,
		feelsLikeC: item.main.feels_like,
		humidityPercent: item.main.humidity,
		pressureHpa: item.main.pressure,
		cloudPercent: item.clouds?.all ?? 0,
		windKmh,
		windGustKmh: Math.max(windKmh, (item.wind?.gust ?? 0) * 3.6),
		windDeg: item.wind?.deg ?? 0,
		visibilityKm: item.visibility == null ? null : item.visibility / 1000,
		rainMmPerHour: item.rain?.['1h'] ?? (item.rain?.['3h'] ?? 0) / 3,
		snowMmPerHour: item.snow?.['1h'] ?? (item.snow?.['3h'] ?? 0) / 3,
		precipitationPercent: Math.round((item.pop ?? 0) * 100)
	};
}

function toAirQuality(body: OwAirResponse): AirQuality | null {
	const [reading] = body.list;
	if (!reading) return null;
	return {
		index: reading.main.aqi,
		pm25: reading.components.pm2_5,
		pm10: reading.components.pm10,
		ozone: reading.components.o3
	};
}

/** Map a WMO weather code (Open-Meteo) to a scene kind. */
function kindOfWmo(code: number): WeatherKind {
	if (code === 0) return 'clear';
	if (code <= 2) return 'partly';
	if (code === 3) return 'clouds';
	if (code === 45 || code === 48) return 'fog';
	if (code >= 51 && code <= 57) return 'drizzle';
	if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
	if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
	if (code >= 95) return 'thunder';
	return 'clouds';
}

/** Map an OpenWeather condition id to a scene kind. */
function kindOf(id: number): WeatherKind {
	if (id >= 200 && id < 300) return 'thunder';
	if (id >= 300 && id < 400) return 'drizzle';
	if (id >= 500 && id < 600) return 'rain';
	if (id >= 600 && id < 700) return 'snow';
	if (id >= 700 && id < 800) return 'fog';
	if (id === 800) return 'clear';
	if (id <= 802) return 'partly';
	return 'clouds';
}

// ---- minimal OpenWeather wire types ----

interface OwConditions {
	weather: { id: number; description: string }[];
	main: { temp: number; feels_like: number; humidity: number; pressure: number };
	wind?: { speed?: number; deg?: number; gust?: number };
	clouds?: { all?: number };
	visibility?: number;
	rain?: { '1h'?: number; '3h'?: number };
	snow?: { '1h'?: number; '3h'?: number };
	pop?: number;
}

interface OwCurrentResponse extends OwConditions {
	timezone: number;
}

interface OwForecastResponse {
	list: (OwConditions & { dt: number })[];
}

interface OwAirResponse {
	list: {
		main: { aqi: AirQuality['index'] };
		components: { pm2_5: number; pm10: number; o3: number };
	}[];
}

interface OpenMeteoResponse {
	daily?: {
		time?: string[];
		weather_code?: number[];
		temperature_2m_max?: number[];
		temperature_2m_min?: number[];
		precipitation_probability_max?: number[];
	};
}
