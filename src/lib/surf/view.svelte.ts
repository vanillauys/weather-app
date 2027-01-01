import { createContext } from 'svelte';
import { fmtDayLong, fmtTime, fmtWeekdayAt } from '$lib/weather/format';
import { skyCss, skyFor } from '$lib/weather/sky';
import { sunAt, sunTimes } from '$lib/weather/sun';
import { DAY_MS, HOUR_MS } from '$lib/weather/timeline';
import type { Region } from './coast-map';
import type { Filter } from './filters';
import { placeOf, SPOTS } from './spots';

/** South Africa has one time zone and no summer time. */
export const SAST_SECONDS = 2 * 3600;
const DAYS = 5;
/** The wind is often light at this hour, so another day opens here. */
const MORNING_HOUR = 9;

// One daylight for the full coast. The sun rises 20 minutes earlier in the east.
const LIGHT = placeOf(SPOTS.find((spot) => spot.id === 'muizenberg-beach')!);

export interface SurfDay {
	label: string;
	longLabel: string;
	/** "today", or "on Friday". */
	inText: string;
	/** All the hours with daylight. */
	hours: number[];
	/** The hours that are not over yet. */
	ahead: number[];
}

function surfDays(nowMs: number): SurfDay[] {
	const offsetMs = SAST_SECONDS * 1000;
	const midnight = Math.floor((nowMs + offsetMs) / DAY_MS) * DAY_MS - offsetMs;
	const days: SurfDay[] = [];
	for (let i = 0; days.length < DAYS; i++) {
		const startMs = midnight + i * DAY_MS;
		const { sunriseMs, sunsetMs } = sunTimes(LIGHT, startMs + DAY_MS / 2, SAST_SECONDS);
		const hours: number[] = [];
		for (let ms = startMs; ms < startMs + DAY_MS; ms += HOUR_MS) {
			if (ms >= sunriseMs! && ms <= sunsetMs!) hours.push(ms);
		}
		const ahead = hours.filter((ms) => ms > nowMs - HOUR_MS);
		if (ahead.length < 2) continue;
		days.push({
			label: i === 0 ? 'Today' : fmtWeekdayAt(startMs, SAST_SECONDS),
			longLabel: fmtDayLong(startMs, SAST_SECONDS),
			inText: i === 0 ? 'today' : `on ${fmtDayLong(startMs, SAST_SECONDS).split(' ')[0]}`,
			hours,
			ahead
		});
	}
	return days;
}

const clock = (ms: number) => (ms + SAST_SECONDS * 1000) % DAY_MS;

/** What the user looks at. The list and the beach pages share it. */
export class SurfView {
	readonly #now: () => number;
	#chosenMs = $state<number | null>(null);
	#settledMs = $state<number | null>(null);
	order = $state<'size' | 'coast'>('size');
	/** A phone shows the list or the map. A wide screen shows both. */
	mode = $state<'list' | 'map'>('list');
	activeId = $state<string | null>(null);
	region = $state<Region>('Whole coast');
	filters = $state.raw<Filter[]>([]);

	constructor(now: () => number) {
		this.#now = now;
	}

	readonly days = $derived.by(() => surfDays(this.#now()));
	readonly ms = $derived(this.#nearest(this.#chosenMs));
	/** The time after the user lets the slider go. The list gets its order from it. */
	readonly settledMs = $derived(this.#nearest(this.#settledMs));
	readonly day = $derived(this.days.find((day) => this.ms <= day.hours.at(-1)!) ?? this.days[0]);
	readonly live = $derived.by(() => this.ms <= this.#now() && !this.isOver(this.ms));
	readonly timeText = $derived(this.live ? 'Now' : fmtTime(this.ms, SAST_SECONDS));

	/** The colour of a clear sky at each hour of the day, near the horizon. */
	readonly ribbon = $derived(
		this.day.hours
			.map((ms) => skyCss(skyFor(sunAt(LIGHT, ms).altitude, { kind: 'clear', cloudPercent: 0 })).horizon)
			.join()
	);

	isOver(ms: number): boolean {
		return ms <= this.#now() - HOUR_MS;
	}

	/** The nearest hour that the timeline has. */
	#nearest(ms: number | null): number {
		const [first] = this.days;
		if (ms === null) {
			if (first.ahead[0] <= this.#now()) return first.ahead[0];
			return this.#sameClock(first, MORNING_HOUR * HOUR_MS);
		}
		const hours = this.days.flatMap((day) => day.hours);
		return hours.reduce((best, hour) => (Math.abs(hour - ms) < Math.abs(best - ms) ? hour : best));
	}

	#sameClock(day: SurfDay, time: number): number {
		return day.ahead.reduce((best, hour) =>
			Math.abs(clock(hour) - time) < Math.abs(clock(best) - time) ? hour : best
		);
	}

	look(ms: number) {
		this.#chosenMs = ms;
	}

	settle() {
		this.#settledMs = this.#chosenMs;
	}

	openRegion(region: Region) {
		this.region = region;
		this.activeId = null;
	}

	/** Open another day at the same time of the day. */
	openDay(day: SurfDay) {
		this.look(this.#sameClock(day, this.live ? MORNING_HOUR * HOUR_MS : clock(this.ms)));
		this.settle();
	}
}

export const [getSurfView, setSurfView] = createContext<SurfView>();
