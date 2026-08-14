import { browser } from '$app/environment';
import { gsap } from 'gsap';

// The one motion system. Every consumer imports gsap from this module,
// never from "gsap" directly. GSAP touches window, so nothing may run
// during SSR - animations live in $effect blocks, which are browser-only.

export { gsap };

/** Media query that gates every non-essential animation. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)';

/** True when the browser allows non-essential motion. */
export function motionOk(): boolean {
	return browser && window.matchMedia(MOTION_OK).matches;
}

/** House easings: things assemble and settle. No bounce, no elastic. */
export const EASE_SETTLE = 'power2.out';
export const EASE_ARRIVE = 'expo.out';
export const EASE_EXIT = 'power1.in';
