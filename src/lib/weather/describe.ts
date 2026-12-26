import type { AirQuality, Conditions, Place, WeatherReport } from '$lib/entities/weather';
import { compass, fmtDay, fmtOffset, fmtTime, fmtWeekday } from './format';
import { moonPhase, moonTimes, sunTimes } from './sun';
import { localDays } from './timeline';

// Plain sentences about the weather. The page, the metadata, the Markdown
// version, and the screen reader text all use these.

export function placeLabel(place: Place): string {
	return [...new Set([place.name, place.country])].filter(Boolean).join(', ');
}

/** "Western Cape, South Africa", without a repeat of the name. */
export function placeContext(place: Pick<Place, 'name' | 'region' | 'country'>): string {
	return [place.region, place.country]
		.filter((part, i, all) => part && part !== place.name && all.indexOf(part) === i)
		.join(', ');
}

export function sentenceCase(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

const WIND_NAMES: [number, string][] = [
	[2, 'Calm air'],
	[12, 'A light breeze'],
	[29, 'A breeze'],
	[50, 'A strong wind'],
	[75, 'A gale'],
	[Infinity, 'A violent storm wind']
];

export function windSentence(conditions: Conditions): string {
	const speed = Math.round(conditions.windKmh);
	const name = WIND_NAMES.find(([limit]) => speed < limit)?.[1] ?? '';
	if (speed < 2) return `${name}.`;
	const gust = Math.round(conditions.windGustKmh);
	const gusts = gust > speed + 8 ? `, with gusts of ${gust} km/h` : '';
	return `${name} from the ${compass(conditions.windDeg)} at ${speed} km/h${gusts}.`;
}

/** "24 degrees, clear sky". */
export function shortSummary(conditions: Conditions): string {
	return `${Math.round(conditions.tempC)} degrees, ${conditions.description}`;
}

export function metaDescription(report: WeatherReport): string {
	const { current, place } = report;
	const [today] = report.daily;
	const range = today ? ` Today: ${Math.round(today.minC)}° to ${Math.round(today.maxC)}°C.` : '';
	return `${placeLabel(place)} now: ${Math.round(current.tempC)}°C, ${current.description}. ${windSentence(current)}${range} See the live 3D relief and the 7-day forecast.`;
}

const AIR_NAMES = ['Good', 'Fair', 'Moderate', 'Poor', 'Very poor'];

export function airName(air: AirQuality): string {
	return AIR_NAMES[air.index - 1];
}

/** The complete report as Markdown, for agents and for text browsers. */
export function reportMarkdown(report: WeatherReport, pageUrl: string): string {
	const { place, current, timezoneOffsetSeconds: tz } = report;
	const { sunriseMs, sunsetMs } = sunTimes(place, report.fetchedAtEpochMs, tz);
	const { moonriseMs, moonsetMs } = moonTimes(place, report.fetchedAtEpochMs, tz);
	const moon = moonPhase(report.fetchedAtEpochMs);
	const deg = (value: number) => `${Math.round(value)}°C`;
	const time = (ms: number | null) => (ms === null ? 'none today' : fmtTime(ms, tz));

	const lines = [
		`# Weather for ${placeLabel(place)}`,
		'',
		`> ${sentenceCase(current.description)}, ${deg(current.tempC)}, feels like ${deg(current.feelsLikeC)}. ${windSentence(current)}`,
		'',
		`- Page: ${pageUrl}`,
		`- Position: ${place.lat}, ${place.lon}`,
		`- Updated: ${new Date(report.fetchedAtEpochMs).toISOString()} (local time ${fmtDay(report.fetchedAtEpochMs, tz)} ${fmtTime(report.fetchedAtEpochMs, tz)}, ${fmtOffset(tz)})`,
		'',
		'## Now',
		'',
		`- Temperature: ${current.tempC.toFixed(1)}°C`,
		`- Wind: ${Math.round(current.windKmh)} km/h from ${compass(current.windDeg)} (${Math.round(current.windDeg)}°)`,
		`- Humidity: ${current.humidityPercent}%`,
		`- Pressure: ${current.pressureHpa} hPa`,
		`- Cloud cover: ${current.cloudPercent}%`,
		...(current.visibilityKm === null ? [] : [`- Visibility: ${visibility(current.visibilityKm)}`]),
		`- Rain: ${current.rainMmPerHour} mm/h`,
		...(report.air ? [`- Air quality: ${airName(report.air)} (PM2.5 ${report.air.pm25} µg/m³)`] : []),
		`- Sunrise: ${time(sunriseMs)}`,
		`- Sunset: ${time(sunsetMs)}`,
		`- Moon: ${moon.name}, ${moon.litPercent}% lit`,
		`- Moonrise: ${time(moonriseMs)}`,
		`- Moonset: ${time(moonsetMs)}`,
		''
	];

	if (report.daily.length > 0) {
		lines.push(
			'## Next 7 days',
			'',
			'| Day | Conditions | Low | High | Chance of rain |',
			'|---|---|---|---|---|',
			...report.daily.map(
				(day) =>
					`| ${fmtWeekday(day.epochMs)} ${new Date(day.epochMs).toISOString().slice(0, 10)} | ${day.kind} | ${deg(day.minC)} | ${deg(day.maxC)} | ${day.precipitationPercent}% |`
			),
			''
		);
	}

	lines.push(
		`## Every 3 hours (local time, ${fmtOffset(tz)})`,
		'',
		'| Time | Conditions | Temperature | Wind | Chance of rain |',
		'|---|---|---|---|---|'
	);
	for (const day of localDays(report)) {
		for (const step of report.forecast) {
			if (step.epochMs < day.startMs || step.epochMs >= day.endMs) continue;
			lines.push(
				`| ${fmtDay(step.epochMs, tz)} ${fmtTime(step.epochMs, tz)} | ${step.description} | ${deg(step.tempC)} | ${Math.round(step.windKmh)} km/h ${compass(step.windDeg)} | ${step.precipitationPercent}% |`
			);
		}
	}
	lines.push('', 'Sources: OpenWeather, Open-Meteo, GeoNames.', '');
	return lines.join('\n');
}

/** The OpenWeather visibility stops at 10 km. */
export function visibility(km: number): string {
	return km >= 10 ? '10 km or more' : `${km.toFixed(1)} km`;
}
