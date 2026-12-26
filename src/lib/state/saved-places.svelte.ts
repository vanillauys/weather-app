import type { Place } from '$lib/entities/weather';

export type SavedPlace = Pick<Place, 'id' | 'slug' | 'name' | 'region' | 'country'>;

const KEY = 'weather.places.v1';

/** The places of the user. They stay in the browser only. */
class SavedPlaces {
	list = $state<SavedPlace[]>([]);

	load() {
		this.list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
	}

	add({ id, slug, name, region, country }: Place) {
		if (this.list.some((place) => place.id === id)) return;
		this.#store([...this.list, { id, slug, name, region, country }]);
	}

	remove(id: Place['id']) {
		this.#store(this.list.filter((place) => place.id !== id));
	}

	#store(list: SavedPlace[]) {
		this.list = list;
		localStorage.setItem(KEY, JSON.stringify(list));
	}
}

export const savedPlaces = new SavedPlaces();
