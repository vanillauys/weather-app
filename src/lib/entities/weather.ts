// Domain types for the weather station. Types only - no logic.

export type WeatherKind =
	| 'clear'
	| 'partly'
	| 'clouds'
	| 'fog'
	| 'drizzle'
	| 'rain'
	| 'snow'
	| 'thunder';

export type SceneBackdrop =
	| 'table-mountain'
	| 'farm'
	| 'wine-farm'
	| 'city'
	| 'beachfront'
	| 'forest';

export interface StationLocation {
	slug: string;
	label: string;
	/** The place query the server sends to OpenWeather, e.g. "Cape Town,ZA". */
	query: string;
	/** The scene drawn behind the weather. */
	backdrop: SceneBackdrop;
}

export interface CurrentWeather {
	kind: WeatherKind;
	isDay: boolean;
	/** Human description from OpenWeather, e.g. "light rain". */
	description: string;
	tempC: number;
	feelsLikeC: number;
	minC: number;
	maxC: number;
	humidityPercent: number;
	cloudPercent: number;
	windKmh: number;
	windGustKmh: number | null;
	windDeg: number;
	rainMmPerHour: number;
	snowMmPerHour: number;
	sunriseEpochMs: number;
	sunsetEpochMs: number;
}

export interface ForecastStep {
	epochMs: number;
	kind: WeatherKind;
	isDay: boolean;
	tempC: number;
	precipitationPercent: number;
}

export interface DailyForecast {
	epochMs: number;
	kind: WeatherKind;
	minC: number;
	maxC: number;
	precipitationPercent: number;
}

export interface WeatherReport {
	location: StationLocation;
	fetchedAtEpochMs: number;
	timezoneOffsetSeconds: number;
	current: CurrentWeather;
	forecast: ForecastStep[];
	/** Seven local days from Open-Meteo. Empty when that fetch fails. */
	daily: DailyForecast[];
}
