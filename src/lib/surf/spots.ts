import type { Place } from '$lib/entities/weather';
import type { SurfLabel } from './waves';

export interface SurfCamera {
	owner: string;
	/** The YouTube channel with the live video. */
	channel: string;
}

export interface SurfSpot {
	/** The Saltr id, and the last part of the address. */
	id: string;
	name: string;
	area: string;
	lat: number;
	lon: number;
	/** The compass direction from the beach to the sea. */
	facingDeg: number;
	/** 0 crumbles softly, and 1 throws a lip. */
	hollow: number;
	kind: 'beach' | 'reef' | 'point';
	/** Small waves over rock are not gentle for a beginner. */
	minLabel: SurfLabel;
	/** The side to which the camera looks along the beach: -1 is left, and 1 is right. */
	look: -1 | 1;
	advice: string;
	cameras: SurfCamera[];
	/** The page of this beach on Surfline. */
	surfline?: string;
}

type Row = [
	id: string,
	name: string,
	area: string,
	lat: number,
	lon: number,
	facingDeg: number,
	hollow: number,
	kind: SurfSpot['kind'],
	minLabel: SurfLabel,
	look: SurfSpot['look'],
	advice: string
];

// From north to south, then east along the coast. The positions come from the
// Saltr open data. The directions come from the satellite map.
const ROWS: Row[] = [
	['lamberts-bay', 'Lamberts Bay', 'West Coast', -32.084, 18.31265, 280, 0.25, 'beach', 'Gentle', -1, 'An easy wave on the sand north of the harbour, best in light wind.'],
	['elands-bay', 'Elands Bay', 'West Coast', -32.31405, 18.32897, 346, 0.65, 'point', 'Medium', -1, 'A long left wave over rock and kelp. It is for experienced surfers.'],
	['swartriet', 'Swartriet', 'West Coast', -32.9494, 17.8857, 283, 0.4, 'beach', 'Gentle', 1, 'A sand beach on a farm. Go early, and stay away from the rocks in the north.'],
	['yzerfontein', 'Yzerfontein', 'West Coast', -33.3395, 18.1605, 275, 0.4, 'beach', 'Gentle', -1, 'A long sand beach for most surfers. Stay away from the slab of rock at the harbour.'],
	['melkbosstrand', 'Melkbosstrand', 'Blouberg', -33.7086, 18.4427, 261, 0.35, 'beach', 'Gentle', -1, 'A long and quiet sand beach. The morning has the least wind.'],
	['haakgat', 'Haakgat', 'Blouberg', -33.7508, 18.4421, 262, 0.7, 'beach', 'Medium', -1, 'It has strong currents and a shelf of rock. It is for experienced surfers.'],
	['big-bay', 'Big Bay', 'Blouberg', -33.7845, 18.451549, 246, 0.6, 'beach', 'Gentle', -1, 'A popular sand beach. Go in the morning, before the wind and the kites arrive.'],
	['dolphin-beach', 'Dolphin Beach', 'Blouberg', -33.82921, 18.48057, 247, 0.35, 'beach', 'Gentle', -1, 'An open sand beach with many kites. Surf it early, in light wind.'],
	['llandudno-beach', 'Llandudno', 'Atlantic Seaboard', -34.00788, 18.34123, 285, 1, 'beach', 'Medium', 1, 'Heavy waves break close to the sand here. Watch them from the beach first.'],
	['kommetjie-long-beach', 'Long Beach', 'Kommetjie', -34.1356, 18.3322, 316, 0.7, 'beach', 'Gentle', 1, 'Strong waves over sand, in cold water. Choose a small day.'],
	['scarborough', 'Scarborough', 'South Peninsula', -34.1994, 18.372, 259, 0.8, 'beach', 'Medium', 1, 'It has strong currents, and rocks at the north end. It is for experienced surfers.'],
	['platboom-beach', 'Platboom', 'Cape Point', -34.3346, 18.4489, 201, 0.7, 'beach', 'Medium', -1, 'A remote beach with nobody near to help. It is for experienced surfers.'],
	['muizenberg-beach', 'Muizenberg', 'False Bay', -34.10349, 18.48223, 160, 0.08, 'beach', 'Gentle', 1, 'The learner beach of Cape Town. Look for the shark flag before you go in.'],
	['pringle-bay', 'Pringle Bay', 'Overberg', -34.3426, 18.8287, 284, 0.4, 'beach', 'Gentle', -1, 'A sheltered bay with sand and a rocky point. Stay on the sand side.'],
	['bettys-bay-main-beach', "Betty's Bay", 'Overberg', -34.36, 18.90632, 143, 0.35, 'beach', 'Gentle', -1, 'A sand beach that is often smaller than its neighbours.'],
	['onrus', 'Onrus', 'Overberg', -34.42, 19.1784, 195, 0.5, 'beach', 'Medium', -1, 'A small beach between rocks. Stay in the middle, over the sand.'],
	['voelklip', 'Voëlklip', 'Overberg', -34.4119, 19.2797, 207, 0.5, 'beach', 'Medium', -1, 'A short beach with rocks on both sides. Stay over the sand.'],
	['hermanus-lagoon', 'Grotto Beach', 'Overberg', -34.4159, 19.2912, 212, 0.45, 'beach', 'Gentle', -1, 'A long beach, open to the full swell. Look at the size before you drive.'],
	['witsand-breede-river', 'Witsand', 'Hessequa', -34.39911, 20.84715, 140, 0.15, 'beach', 'Gentle', 1, 'Soft waves outside the mouth of the river. A falling tide pulls out to sea.'],
	['stilbaai-point', 'Stilbaai Point', 'Hessequa', -34.3883, 21.429, 80, 0.6, 'point', 'Medium', -1, 'A long right wave along a rocky point. It is for experienced surfers.'],
	['mossel-bay-outer-pool', 'Outer Pool', 'Mossel Bay', -34.1832, 22.1584, 80, 0.8, 'reef', 'Medium', -1, 'A fast right wave over a reef. It is for experienced surfers.'],
	['herolds-bay', 'Herolds Bay', 'Garden Route', -34.0554, 22.3924, 180, 0.6, 'beach', 'Medium', 1, 'A small bay between rocks. Stay in the middle, over the sand.'],
	['victoria-bay', 'Victoria Bay', 'Garden Route', -34.00735, 22.54935, 155, 0.6, 'point', 'Medium', 1, 'A right wave along a rocky point. Beginners stay near the small beach.'],
	['buffalo-bay', 'Buffalo Bay', 'Garden Route', -34.0885, 22.9775, 110, 0.4, 'point', 'Medium', -1, 'A beach and a rocky point in one bay. Beginners stay on the beach side.'],
	['the-wedge-plett', 'The Wedge', 'Plettenberg Bay', -34.0547, 23.3795, 95, 0.9, 'beach', 'Medium', -1, 'Quick and steep waves next to the rocks. It is for experienced surfers.'],
	['lookout-beach', 'Lookout Beach', 'Plettenberg Bay', -34.05, 23.3795, 118, 0.45, 'beach', 'Gentle', -1, 'A sand beach near the mouth of the lagoon. Look for currents first.']
];

const CAMERAS: Record<string, SurfCamera[]> = {
	'muizenberg-beach': [
		{ owner: 'Muizenberg Wave Watchers', channel: 'UCf6fbt2V_PXTFtdg1fruTDA' },
		{ owner: 'REEF South Africa', channel: 'UCef_Yfk6baScsTCcDxzXE5Q' }
	]
};

const SURFLINE: Record<string, string> = {
	'elands-bay': 'elands-bay/5842041f4e65fad6a7708d10',
	yzerfontein: 'yzerfontein/584204204e65fad6a77094b4',
	melkbosstrand: 'melkbosstrand/584204204e65fad6a77094ba',
	'big-bay': 'big-bay/640a1bdd4eb37561948b7f01',
	'llandudno-beach': 'llandudno/604f9d394046841199fe5d9b',
	'kommetjie-long-beach': 'long-beach/640a1bec606c4511d8a7c7c2',
	scarborough: 'scarborough/640a1bf699dd44605dfa57a7',
	'muizenberg-beach': 'muizenberg/584204204e65fad6a77094b7'
};

/** All the spots, in the order of the coast. */
export const SPOTS: SurfSpot[] = ROWS.map(
	([id, name, area, lat, lon, facingDeg, hollow, kind, minLabel, look, advice]) => ({
		id,
		name,
		area,
		lat,
		lon,
		facingDeg,
		hollow,
		kind,
		minLabel,
		look,
		advice,
		cameras: CAMERAS[id] ?? [],
		surfline: SURFLINE[id] && `https://www.surfline.com/surf-report/${SURFLINE[id]}`
	})
);

export const findSpot = (id: string) => SPOTS.find((spot) => spot.id === id);

/** The spot as a place, for the weather report and the position of the sun. */
export const placeOf = (spot: SurfSpot): Place => ({
	id: `surf-${spot.id}`,
	slug: `surf-${spot.id}`,
	kind: 'beach',
	name: spot.name,
	region: spot.area,
	country: 'South Africa',
	countryCode: 'ZA',
	lat: spot.lat,
	lon: spot.lon,
	elevationM: 0,
	population: 0
});
