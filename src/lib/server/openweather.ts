import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import type {
	CurrentWeather,
	ForecastStep,
	StationLocation,
	WeatherKind,
	WeatherReport
} from '$lib/entities/weather';

const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const CACHE_TTL_MS = 5 * 60_000;

interface CacheEntry {
	at: number;
	report: WeatherReport;
}

// One process serves the site, so a module-level cache is enough.
const cache = new Map<string, CacheEntry>();

/** Get a report for a location. Serve a cached report when it is fresh enough. */
export async function getWeatherReport(location: StationLocation): Promise<WeatherReport> {
	const cached = cache.get(location.slug);
	const now = Date.now();
	if (cached && now - cached.at < CACHE_TTL_MS) return cached.report;

	const apiKey = env.OPENWEATHER_API_KEY;
	if (!apiKey) error(500, 'OPENWEATHER_API_KEY is not set.');

	try {
		const report = await fetchReport(location, apiKey);
		cache.set(location.slug, { at: now, report });
		return report;
	} catch (cause) {
		// A stale report beats an error page while OpenWeather has a bad moment.
		if (cached) return cached.report;
		throw cause;
	}
}

// A query is either a place name ("Cape Town,ZA") or a coordinate pair
// ("-34.05,22.32"). Small places are often absent from the OpenWeather
// city database, so coordinates are the reliable form for them.
const COORDINATE_QUERY = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;

function placeParams(query: string): Record<string, string> {
	const match = COORDINATE_QUERY.exec(query);
	if (match) return { lat: match[1], lon: match[2] };
	return { q: query };
}

async function fetchReport(location: StationLocation, apiKey: string): Promise<WeatherReport> {
	const query = new URLSearchParams({
		...placeParams(location.query),
		units: 'metric',
		appid: apiKey
	});
	const [current, forecast] = await Promise.all([
		request<OwCurrentResponse>(`${BASE_URL}/weather?${query}`, location),
		request<OwForecastResponse>(`${BASE_URL}/forecast?${query}&cnt=9`, location)
	]);

	return {
		location: { slug: location.slug, label: location.label, query: location.query },
		fetchedAtEpochMs: Date.now(),
		timezoneOffsetSeconds: current.timezone ?? 0,
		current: toCurrent(current),
		forecast: (forecast.list ?? []).map(toStep)
	};
}

async function request<T>(url: string, location: StationLocation): Promise<T> {
	const response = await fetch(url);
	if (response.status === 404) {
		error(404, `OpenWeather does not know "${location.query}".`);
	}
	if (!response.ok) {
		error(502, `The weather service answered ${response.status}.`);
	}
	return (await response.json()) as T;
}

function toCurrent(body: OwCurrentResponse): CurrentWeather {
	const condition = body.weather?.[0];
	return {
		kind: kindOf(condition?.id ?? 800),
		isDay: (condition?.icon ?? 'd').endsWith('d'),
		description: condition?.description ?? '',
		tempC: body.main.temp,
		feelsLikeC: body.main.feels_like,
		minC: body.main.temp_min,
		maxC: body.main.temp_max,
		humidityPercent: body.main.humidity,
		cloudPercent: body.clouds?.all ?? 0,
		windKmh: (body.wind?.speed ?? 0) * 3.6,
		windGustKmh: body.wind?.gust != null ? body.wind.gust * 3.6 : null,
		windDeg: body.wind?.deg ?? 0,
		rainMmPerHour: body.rain?.['1h'] ?? 0,
		snowMmPerHour: body.snow?.['1h'] ?? 0,
		sunriseEpochMs: (body.sys?.sunrise ?? 0) * 1000,
		sunsetEpochMs: (body.sys?.sunset ?? 0) * 1000
	};
}

function toStep(item: OwForecastItem): ForecastStep {
	const condition = item.weather?.[0];
	return {
		epochMs: item.dt * 1000,
		kind: kindOf(condition?.id ?? 800),
		isDay: (condition?.icon ?? 'd').endsWith('d'),
		tempC: item.main.temp,
		precipitationPercent: Math.round((item.pop ?? 0) * 100)
	};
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

interface OwCondition {
	id: number;
	description: string;
	icon: string;
}

interface OwCurrentResponse {
	weather?: OwCondition[];
	main: {
		temp: number;
		feels_like: number;
		temp_min: number;
		temp_max: number;
		humidity: number;
	};
	wind?: { speed?: number; deg?: number; gust?: number };
	clouds?: { all?: number };
	rain?: { '1h'?: number };
	snow?: { '1h'?: number };
	sys?: { sunrise?: number; sunset?: number };
	timezone?: number;
}

interface OwForecastItem {
	dt: number;
	main: { temp: number };
	weather?: OwCondition[];
	pop?: number;
}

interface OwForecastResponse {
	list?: OwForecastItem[];
}
