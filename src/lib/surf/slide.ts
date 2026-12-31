import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';
import type { SurfView } from './view.svelte';

/** A shorter move is a tap, or the start of a scroll. */
const LEAST_PX = 6;

/**
 * A tap or a slide on a chart with one column for each hour changes the time.
 * The slider of an iPhone moves only when the finger starts on its handle.
 */
export function slideHours(view: SurfView): Attachment<HTMLElement> {
	return (chart) => {
		let startX = 0;
		const look = ({ clientX }: MouseEvent) => {
			const { left, width } = chart.getBoundingClientRect();
			const { hours } = view.day;
			const i = Math.floor(((clientX - left) / width) * hours.length);
			view.look(hours[Math.min(hours.length - 1, Math.max(0, i))]);
		};
		const off = [
			on(chart, 'pointerdown', (event) => (startX = event.clientX)),
			on(chart, 'pointermove', (event) => {
				if (!event.buttons || Math.abs(event.clientX - startX) < LEAST_PX) return;
				startX = -Infinity;
				chart.setPointerCapture(event.pointerId);
				look(event);
			}),
			on(chart, 'lostpointercapture', () => view.settle()),
			on(chart, 'click', (event) => {
				look(event);
				view.settle();
				// The arrow keys go on from here.
				chart.querySelector('input')?.focus({ preventScroll: true });
			})
		];
		return () => off.forEach((stop) => stop());
	};
}
