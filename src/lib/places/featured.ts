import type { Place } from '$lib/entities/weather';
import { placeSlug } from './geo';

// The places the picker suggests. The records are static, so the home page
// needs no geocoder call.
const RECORDS: [number, string, string, string, string, number, number, number, number][] = [
	[3369157, 'Cape Town', 'Western Cape', 'South Africa', 'ZA', -33.92584, 18.42322, 25, 4772846],
	[3362349, 'Robertson', 'Western Cape', 'South Africa', 'ZA', -33.80342, 19.88537, 187, 33204],
	[1001519, 'Glentana', 'Western Cape', 'South Africa', 'ZA', -34.04858, 22.31575, 32, 0],
	[993800, 'Johannesburg', 'Gauteng', 'South Africa', 'ZA', -26.20227, 28.04363, 1767, 9418183],
	[1007311, 'Durban', 'KwaZulu-Natal', 'South Africa', 'ZA', -29.8579, 31.0292, 21, 3338026],
	[3451190, 'Rio de Janeiro', 'Rio de Janeiro', 'Brazil', 'BR', -22.90642, -43.18223, 12, 6747815],
	[1819730, 'Hong Kong', '', 'Hong Kong', 'HK', 22.27832, 114.17469, 46, 7498900],
	[2657928, 'Zermatt', 'Valais', 'Switzerland', 'CH', 46.01998, 7.74863, 1608, 6629],
	[6204696, 'Queenstown', 'Otago', 'New Zealand', 'NZ', -45.03023, 168.6627, 328, 10442],
	[3413829, 'Reykjavik', 'Capital Region', 'Iceland', 'IS', 64.13548, -21.89541, 37, 118918],
	[5856195, 'Honolulu', 'Hawaii', 'United States', 'US', 21.30694, -157.85834, 5, 350964],
	[2643743, 'London', 'England', 'United Kingdom', 'GB', 51.50853, -0.12574, 25, 8961989]
];

export const FEATURED: Place[] = RECORDS.map(
	([id, name, region, country, countryCode, lat, lon, elevationM, population]) => ({
		id,
		slug: placeSlug(name, id),
		kind: 'town',
		name,
		region,
		country,
		countryCode,
		lat,
		lon,
		elevationM,
		population
	})
);

/** The home page shows Cape Town. */
export const HOME: Place = FEATURED[0];

export function placePath(place: Pick<Place, 'id' | 'slug'>): string {
	return place.id === HOME.id ? '/' : `/${place.slug}`;
}
