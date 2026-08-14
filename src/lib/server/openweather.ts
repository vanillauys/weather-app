import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import type {
	CurrentWeather,
	DailyForecast,
	ForecastStep,
	StationLocation,
	WeatherKind,
	WeatherReport
} from '$lib/entities/weather';

const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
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

	// OpenWeather resolved the place, so its coordinates feed Open-Meteo.
	const daily = await fetchDaily(current.coord?.lat, current.coord?.lon);

	return {
		location: { ...location },
		fetchedAtEpochMs: Date.now(),
		timezoneOffsetSeconds: current.timezone ?? 0,
		current: toCurrent(current),
		forecast: (forecast.list ?? []).map(toStep),
		daily
	};
}

/**
 * Seven local days from Open-Meteo. The One Call daily feed needs a paid
 * OpenWeather plan; Open-Meteo is free and needs no key. A failure here
 * must not take the page down, so it degrades to an empty list.
 */
async function fetchDaily(lat: number | undefined, lon: number | undefined): Promise<DailyForecast[]> {
	if (lat == null || lon == null) return [];
	try {
		const params = new URLSearchParams({
			latitude: String(lat),
			longitude: String(lon),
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

interface OwCondition {
	id: number;
	description: string;
	icon: string;
}

interface OwCurrentResponse {
	weather?: OwCondition[];
	coord?: { lat?: number; lon?: number };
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

interface OpenMeteoResponse {
	daily?: {
		time?: string[];
		weather_code?: number[];
		temperature_2m_max?: number[];
		temperature_2m_min?: number[];
		precipitation_probability_max?: number[];
	};
}
