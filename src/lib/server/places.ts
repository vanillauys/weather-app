import { error } from '@sveltejs/kit';
import type { Place } from '$lib/entities/weather';
import { FEATURED } from '$lib/places/featured';
import { distanceKm, placeSlug } from '$lib/places/geo';

// Open-Meteo serves the GeoNames database. It needs no key, and it matches
// a partly typed name, which the OpenWeather geocoder does not.
const GEOCODER_URL = 'https://geocoding-api.open-meteo.com/v1';
const MAX_CACHED = 2000;

const cache = new Map<number, Place>(FEATURED.map((place) => [place.id, place]));

/**
 * Resolve a path segment to a place. The id at the end of the segment
 * decides. A bare name works for the featured places, e.g. "cape-town".
 */
export async function resolvePlace(segment: string): Promise<Place> {
	const id = Number(/(?:^|-)(\d{1,10})$/.exec(segment)?.[1] ?? NaN);
	if (Number.isNaN(id)) {
		const featured = FEATURED.find((place) => place.slug === `${segment}-${place.id}`);
		if (featured) return featured;
		error(404, `No place matches "${segment}".`);
	}
	const cached = cache.get(id);
	if (cached) return cached;

	const response = await fetch(`${GEOCODER_URL}/get?id=${id}`);
	if (response.status === 400 || response.status === 404) {
		error(404, `No place has the id ${id}.`);
	}
	if (!response.ok) error(502, `The place search answered ${response.status}.`);
	return remember(toPlace((await response.json()) as GeocoderPlace));
}

export async function searchPlaces(query: string): Promise<Place[]> {
	const params = new URLSearchParams({ name: query, count: '20', language: 'en' });
	const response = await fetch(`${GEOCODER_URL}/search?${params}`);
	if (!response.ok) error(502, `The place search answered ${response.status}.`);
	const body = (await response.json()) as { results?: GeocoderPlace[] };
	return (body.results ?? [])
		.filter((result) => result.feature_code.startsWith('PPL'))
		.map((result) => remember(toPlace(result)))
		.slice(0, 8);
}

/** The search result with this name that is nearest to the coordinates. */
export async function nearestNamed(name: string, lat: number, lon: number): Promise<Place> {
	const params = new URLSearchParams({ name, count: '50', language: 'en' });
	const response = await fetch(`${GEOCODER_URL}/search?${params}`);
	if (!response.ok) error(502, `The place search answered ${response.status}.`);
	const body = (await response.json()) as { results?: GeocoderPlace[] };
	const [nearest] = (body.results ?? [])
		.map((result) => ({ place: toPlace(result), km: distanceKm(lat, lon, result.latitude, result.longitude) }))
		.sort((a, b) => a.km - b.km);
	if (!nearest || nearest.km > 60) error(404, 'No known town is near your position.');
	return remember(nearest.place);
}

function remember(place: Place): Place {
	if (cache.size >= MAX_CACHED) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(place.id, place);
	return place;
}

function toPlace(result: GeocoderPlace): Place {
	const elevation = result.elevation ?? 0;
	return {
		id: result.id,
		slug: placeSlug(result.name, result.id),
		name: result.name,
		region: result.admin1 ?? '',
		country: result.country ?? '',
		countryCode: result.country_code ?? '',
		lat: result.latitude,
		lon: result.longitude,
		// GeoNames uses -9999 for an unknown elevation.
		elevationM: elevation < -500 ? 0 : elevation,
		population: result.population ?? 0
	};
}

interface GeocoderPlace {
	id: number;
	name: string;
	admin1?: string;
	country?: string;
	country_code?: string;
	latitude: number;
	longitude: number;
	elevation?: number | null;
	population?: number | null;
	feature_code: string;
}
