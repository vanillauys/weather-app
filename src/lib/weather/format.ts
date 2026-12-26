// Time and unit formatters. OpenWeather gives a UTC offset per location,
// so every formatter shifts the epoch and reads UTC fields.

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const POINTS = [
	'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
	'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'
];

function shifted(epochMs: number, offsetSeconds: number): Date {
	return new Date(epochMs + offsetSeconds * 1000);
}

function pad(value: number): string {
	return String(value).padStart(2, '0');
}

/** "21:42" in the location's local time. */
export function fmtTime(epochMs: number, offsetSeconds: number): string {
	const date = shifted(epochMs, offsetSeconds);
	return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Thursday 14 Aug" in the location's local time. */
export function fmtDayLong(epochMs: number, offsetSeconds: number): string {
	const date = shifted(epochMs, offsetSeconds);
	return `${LONG_DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "Thu 14 Aug" in the location's local time. */
export function fmtDay(epochMs: number, offsetSeconds: number): string {
	const date = shifted(epochMs, offsetSeconds);
	return `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "Thu" in the location's local time. */
export function fmtWeekdayAt(epochMs: number, offsetSeconds: number): string {
	return DAYS[shifted(epochMs, offsetSeconds).getUTCDay()];
}

/** "Thu" for a daily forecast entry anchored at noon UTC. */
export function fmtWeekday(epochMs: number): string {
	return DAYS[new Date(epochMs).getUTCDay()];
}

/** "UTC+2" or "UTC+5:30". */
export function fmtOffset(offsetSeconds: number): string {
	const sign = offsetSeconds < 0 ? '-' : '+';
	const total = Math.abs(Math.round(offsetSeconds / 60));
	const hours = Math.floor(total / 60);
	const minutes = total % 60;
	return minutes === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${pad(minutes)}`;
}

/** Compass point the wind comes from, e.g. "SW". */
export function compass(deg: number): string {
	const index = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
	return POINTS[index];
}
