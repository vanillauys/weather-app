import { goodWind, momentOf } from './answer';
import type { SurfSpot } from './spots';
import { surfLabel, type SurfLabel } from './waves';

type Moment = ReturnType<typeof momentOf>;

export const WAVES: SurfLabel[] = ['Gentle', 'Medium', 'Powerful'];

/** The limits are the same as for the sun in a picture, and for the short wetsuit. */
const CONDITIONS = {
	'Good wind': goodWind,
	Sunny: (_: SurfSpot, { cloudPercent }: Moment) => cloudPercent < 30,
	'Sea 20° or more': (_: SurfSpot, { waterC }: Moment) => waterC >= 20
};
type Condition = keyof typeof CONDITIONS;
export const CONDITION_NAMES = Object.keys(CONDITIONS) as Condition[];

export type Filter = SurfLabel | Condition;

/** A beach needs one of the chosen wave sizes, and all of the chosen conditions. */
export function fits(filters: Filter[], spot: SurfSpot, moment: Moment): boolean {
	const waves = WAVES.filter((label) => filters.includes(label));
	return (
		(!waves.length || waves.includes(surfLabel(moment.heightM, spot.minLabel))) &&
		CONDITION_NAMES.every((name) => !filters.includes(name) || CONDITIONS[name](spot, moment))
	);
}
