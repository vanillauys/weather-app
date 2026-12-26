import { json } from '@sveltejs/kit';
import { HOME } from '$lib/places/featured';
import type { RequestHandler } from './$types';

const number = { type: 'number' };
const string = { type: 'string' };
const KINDS = ['clear', 'partly', 'clouds', 'fog', 'drizzle', 'rain', 'snow', 'thunder'];

const conditions = {
	kind: { type: 'string', enum: KINDS },
	description: { ...string, description: 'The text of OpenWeather, for example "light rain".' },
	tempC: number,
	feelsLikeC: number,
	humidityPercent: number,
	pressureHpa: number,
	cloudPercent: number,
	windKmh: number,
	windGustKmh: number,
	windDeg: { ...number, description: 'The direction the wind comes from, clockwise from north.' },
	visibilityKm: { type: ['number', 'null'], description: 'The feed stops at 10 km.' },
	rainMmPerHour: number,
	snowMmPerHour: number,
	precipitationPercent: { ...number, description: 'The chance of rain or snow.' }
};
const epochMs = { type: 'integer', description: 'Unix epoch in milliseconds, UTC.' };

const slugParameter = {
	name: 'place',
	in: 'path',
	required: true,
	description:
		'The slug of a place, or its GeoNames id. For any other position: a name, "@", the latitude, a comma, and the longitude, for example "eiffel-tower@48.858,2.294".',
	schema: { type: 'string' },
	example: HOME.slug
};
const reply = (description: string, schema: object) => ({
	'200': { description, content: { 'application/json': { schema } } }
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

export const GET: RequestHandler = ({ url, setHeaders }) => {
	setHeaders({ 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' });
	return json({
		openapi: '3.1.0',
		info: {
			title: 'vanillauys weather',
			version: '1.0.0',
			description: 'Live weather and forecasts for any place. No key is necessary.'
		},
		servers: [{ url: url.origin }],
		paths: {
			'/api/places': {
				get: {
					operationId: 'searchPlaces',
					summary: 'Search for a town, a park, or a mountain. A region or a country can follow the name.',
					parameters: [
						{ name: 'q', in: 'query', required: true, schema: { type: 'string', minLength: 2 } }
					],
					responses: reply('Up to 8 places, best match first.', {
						type: 'object',
						properties: { places: { type: 'array', items: ref('Place') } }
					})
				}
			},
			'/api/places/nearest': {
				get: {
					operationId: 'nearestPlace',
					summary: 'Find the town at a position',
					parameters: ['lat', 'lon'].map((name) => ({
						name,
						in: 'query',
						required: true,
						schema: number
					})),
					responses: {
						...reply('The nearest town.', { type: 'object', properties: { place: ref('Place') } }),
						'404': { description: 'No known town is near the position.' }
					}
				}
			},
			'/api/weather/{place}': {
				get: {
					operationId: 'getWeather',
					summary: 'Get the current weather and the forecast of a place',
					parameters: [slugParameter],
					responses: {
						...reply('The weather report.', ref('WeatherReport')),
						'404': { description: 'No place has this id.' }
					}
				}
			},
			'/{place}.md': {
				get: {
					operationId: 'getWeatherMarkdown',
					summary: 'Get the same report as Markdown',
					parameters: [slugParameter],
					responses: {
						'200': {
							description: 'The weather report.',
							content: { 'text/markdown': { schema: { type: 'string' } } }
						}
					}
				}
			}
		},
		components: {
			schemas: {
				Place: {
					type: 'object',
					properties: {
						id: {
							type: ['integer', 'string'],
							description: 'The GeoNames id, or the slug if GeoNames does not have the place.'
						},
						slug: string,
						kind: { ...string, description: 'For example "town", "park", or "mountain".' },
						name: string,
						region: string,
						country: string,
						countryCode: string,
						lat: number,
						lon: number,
						elevationM: number,
						population: { type: 'integer' }
					}
				},
				Conditions: { type: 'object', properties: conditions },
				WeatherReport: {
					type: 'object',
					properties: {
						place: ref('Place'),
						fetchedAtEpochMs: epochMs,
						timezoneOffsetSeconds: { type: 'integer' },
						current: ref('Conditions'),
						forecast: {
							type: 'array',
							description: 'Five days in steps of three hours.',
							items: { type: 'object', properties: { epochMs, ...conditions } }
						},
						daily: {
							type: 'array',
							description: 'Seven local days. Each time is noon UTC on that date.',
							items: {
								type: 'object',
								properties: {
									epochMs,
									kind: conditions.kind,
									minC: number,
									maxC: number,
									precipitationPercent: number
								}
							}
						},
						air: {
							type: ['object', 'null'],
							properties: {
								index: { type: 'integer', minimum: 1, maximum: 5, description: '1 is good, 5 is very poor.' },
								pm25: number,
								pm10: number,
								ozone: number
							}
						}
					}
				}
			}
		}
	});
};
