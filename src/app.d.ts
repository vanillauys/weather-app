// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { WeatherReport } from '$lib/entities/weather';

declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		interface PageData {
			report?: WeatherReport;
		}
		interface PageState {
			/** The full-screen map on a phone. The Back button closes it. */
			exploring?: boolean;
		}
		// interface Platform {}
	}
}

export {};
