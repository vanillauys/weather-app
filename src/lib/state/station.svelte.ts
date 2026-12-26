import { createContext } from 'svelte';
import type { WeatherReport } from '$lib/entities/weather';
import { skyCss, skyFor } from '$lib/weather/sky';
import { moonAt, sunAt } from '$lib/weather/sun';
import { conditionsAt, HOUR_MS, localDays, series } from '$lib/weather/timeline';

/** The report on the page and the moment that the user looks at. */
export class Station {
	readonly #source: () => WeatherReport;
	/** The moment that the user chose. Null follows the present. */
	#chosenMs = $state<number | null>(null);
	/** False stops all motion in the scene. */
	moving = $state(true);
	playing = $state(false);

	constructor(source: () => WeatherReport) {
		this.#source = source;
	}

	readonly report = $derived.by(() => this.#source());
	readonly startMs = $derived(this.report.fetchedAtEpochMs);
	readonly endMs = $derived(series(this.report).at(-1)?.epochMs ?? this.startMs);
	readonly days = $derived(localDays(this.report));
	readonly ms = $derived(
		this.#chosenMs === null
			? this.startMs
			: Math.min(this.endMs, Math.max(this.startMs, this.#chosenMs))
	);
	readonly live = $derived(this.ms === this.startMs);
	/** The moment for the text, in steps of 15 minutes. */
	readonly clockMs = $derived(
		this.live ? this.ms : Math.round(this.ms / (HOUR_MS / 4)) * (HOUR_MS / 4)
	);
	readonly dayIndex = $derived(
		Math.max(
			0,
			this.days.findIndex((day) => this.ms < day.endMs)
		)
	);
	readonly conditions = $derived(conditionsAt(this.report, this.ms));
	readonly sun = $derived(sunAt(this.report.place, this.ms));
	readonly moon = $derived(moonAt(this.report.place, this.ms));
	readonly sky = $derived(skyFor(this.sun.altitude, this.conditions));
	readonly css = $derived(skyCss(this.sky));

	/** Look at another moment. A moment near the start is the present. */
	look(ms: number) {
		this.#chosenMs = ms < this.startMs + HOUR_MS / 4 ? null : ms;
	}

	backToNow() {
		this.#chosenMs = null;
	}
}

export const [getStation, setStation] = createContext<Station>();
