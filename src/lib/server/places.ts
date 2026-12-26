import { error } from '@sveltejs/kit';
import type { Place } from '$lib/entities/weather';
import { FEATURED } from '$lib/places/featured';
import { distanceKm, pinSlug, placeSlug, plainName } from '$lib/places/geo';
import { areaAt } from './openweather';

// Open-Meteo serves the GeoNames database. It needs no key, and it matches
// a partly typed name, which the OpenWeather geocoder does not.
const GEOCODER_URL = 'https://geocoding-api.open-meteo.com/v1';
const ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
const MAX_CACHED = 2000;

/** "eiffel-tower@48.858,2.294": a name and a position. */
const PIN = /^([a-z0-9-]{1,80})@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;

// The GeoNames feature codes that the search shows.
const KINDS: [RegExp, string][] = [
	[/^PPL/, 'town'],
	[/^(PRK|RES)/, 'park'],
	[/^(MTS?|PKS?|HLLS?|VLC|RDGE|MESA)$/, 'mountain'],
	[/^(ISLS?|ATOL)$/, 'island'],
	[/^(LKS?|RSV|LGN)$/, 'lake'],
	[/^FLLS$/, 'waterfall'],
	[/^BCH/, 'beach'],
	[/^(CAPE|PEN|HDLD)$/, 'cape'],
	[/^(CNYN|GRGE|VAL)$/, 'valley'],
	[/^(BAY|GULF|RF)/, 'bay'],
	[/^DSRT$/, 'desert'],
	[/^(ADM1|PCL|RGN)/, 'region']
];

// Short names that people type for a country.
const COUNTRY_CODES: Record<string, string> = { usa: 'us', uk: 'gb', uae: 'ae' };

const cache = new Map<Place['id'], Place>(FEATURED.map((place) => [place.id, place]));

/**
 * Resolve a path segment to a place. The id at the end of the segment
 * decides. A bare name works for the featured places, e.g. "cape-town".
 */
export async function resolvePlace(segment: string): Promise<Place> {
	const pin = PIN.exec(segment);
	if (pin) return resolvePin(pin[1], Number(pin[2]), Number(pin[3]));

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

/** The GeoNames place with this name at the position, or else the position itself. */
async function resolvePin(name: string, lat: number, lon: number): Promise<Place> {
	if (Math.abs(lat) > 90 || Math.abs(lon) > 180) error(404, 'No place has this position.');
	const slug = pinSlug(name, lat, lon);
	const cached = cache.get(slug);
	if (cached) return cached;

	const words = name.replaceAll('-', ' ');
	const [near] = (await geocode(words))
		.filter((result) => plainName(result.name) === name)
		.map((result) => ({ result, km: distanceKm(lat, lon, result.latitude, result.longitude) }))
		.filter(({ km }) => km < 60)
		.sort((a, b) => a.km - b.km);
	if (near) {
		const place = remember(toPlace(near.result));
		cache.set(slug, place);
		return place;
	}

	const [elevationM, area] = await Promise.all([elevationAt(lat, lon), areaAt(lat, lon)]);
	const place: Place = {
		id: slug,
		slug,
		kind: 'place',
		name: words.replace(/\b(?!(?:of|the|and|de|du|la)\b)[a-z]|^./g, (letter) => letter.toUpperCase()),
		...area,
		lat,
		lon,
		elevationM,
		population: 0
	};
	return remember(place);
}

/** Places for a text such as "kruger", "cape town", or "worcester western cape". */
export async function searchPlaces(query: string): Promise<Place[]> {
	const words = query.split(/[\s,]+/).filter(Boolean).slice(0, 7);
	const found = await searchNamed(words, []);
	if (found.length > 0) return found;
	// The last words can be the region or the country. The longest name wins.
	const splits = await Promise.all(
		words.slice(1).map((_, i) => searchNamed(words.slice(0, -1 - i), words.slice(-1 - i)))
	);
	return splits.find((places) => places.length > 0) ?? [];
}

async function searchNamed(name: string[], area: string[]): Promise<Place[]> {
	const wanted = area.map((word) => plainName(word)).map((word) => COUNTRY_CODES[word] ?? word);
	return (await geocode(name.join(' ')))
		.filter((result) => {
			const { admin1 = '', admin2 = '', country = '', country_code = '' } = result;
			const parts = plainName(`${admin1} ${admin2} ${country} ${country_code}`).split('-');
			return wanted.every((word) => parts.some((part) => part.startsWith(word)));
		})
		.map((result) => ({ place: toPlace(result), weight: weightOf(result) }))
		.filter(({ place }) => place.kind !== 'place')
		.sort((a, b) => b.weight - a.weight)
		.slice(0, 8)
		.map(({ place }) => remember(place));
}

/** GeoNames has no population for a park. A national park ranks as a city does. */
function weightOf({ name, population, feature_code }: GeocoderPlace): number {
	if (population) return population;
	if (/national park|transfrontier/i.test(name) && feature_code.startsWith('PRK')) return 200_000;
	return 0;
}

async function geocode(name: string): Promise<GeocoderPlace[]> {
	const params = new URLSearchParams({ name, count: '100', language: 'en' });
	const response = await fetch(`${GEOCODER_URL}/search?${params}`);
	if (!response.ok) error(502, `The place search answered ${response.status}.`);
	return ((await response.json()) as { results?: GeocoderPlace[] }).results ?? [];
}

async function elevationAt(lat: number, lon: number): Promise<number> {
	const response = await fetch(`${ELEVATION_URL}?latitude=${lat}&longitude=${lon}`);
	if (!response.ok) error(502, `The elevation service answered ${response.status}.`);
	return ((await response.json()) as { elevation: number[] }).elevation[0];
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
		kind: KINDS.find(([codes]) => codes.test(result.feature_code))?.[1] ?? 'place',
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
	admin2?: string;
	country?: string;
	country_code?: string;
	latitude: number;
	longitude: number;
	elevation?: number | null;
	population?: number | null;
	feature_code: string;
}
