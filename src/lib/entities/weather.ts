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

/** A place on the map. */
export interface Place {
	/** The GeoNames id. A place that GeoNames does not have uses its slug. */
	id: number | string;
	/** The path segment of the place page, e.g. "robertson-3362349". */
	slug: string;
	/** What the place is: "town", "park", "mountain", and more. */
	kind: string;
	name: string;
	region: string;
	country: string;
	countryCode: string;
	lat: number;
	lon: number;
	elevationM: number;
	population: number;
}

export interface Conditions {
	kind: WeatherKind;
	/** Human description from OpenWeather, e.g. "light rain". */
	description: string;
	tempC: number;
	feelsLikeC: number;
	humidityPercent: number;
	pressureHpa: number;
	cloudPercent: number;
	windKmh: number;
	windGustKmh: number;
	/** The direction the wind comes from, in degrees clockwise from north. */
	windDeg: number;
	/** Null when OpenWeather sends no visibility. The feed stops at 10 km. */
	visibilityKm: number | null;
	rainMmPerHour: number;
	snowMmPerHour: number;
	/** The chance of rain or snow. Current conditions have no chance: 0. */
	precipitationPercent: number;
}

export interface ForecastStep extends Conditions {
	epochMs: number;
}

export interface DailyForecast {
	epochMs: number;
	kind: WeatherKind;
	minC: number;
	maxC: number;
	precipitationPercent: number;
}

export interface AirQuality {
	/** The OpenWeather index: 1 is good, 5 is very poor. */
	index: 1 | 2 | 3 | 4 | 5;
	pm25: number;
	pm10: number;
	ozone: number;
}

export interface WeatherReport {
	place: Place;
	fetchedAtEpochMs: number;
	timezoneOffsetSeconds: number;
	current: Conditions;
	/** Five days in steps of three hours, from OpenWeather. */
	forecast: ForecastStep[];
	/** Seven local days from Open-Meteo. Empty when that fetch fails. */
	daily: DailyForecast[];
	air: AirQuality | null;
}
